const { test } = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const rewards = require("../src/services/rewards");
const { createAlertWatcher, classify, parseBlock, shouldNotify } = require("../src/services/alertWatcher");
const { smtpSend, parseFrom, sendEmail } = require("../src/services/mailer");
const { startJob, getJob } = require("../src/services/aiJobs");

test("points: 10 per verified report, +5 with AI photo evidence", () => {
  assert.equal(rewards.pointsFor({}), 10);
  assert.equal(rewards.pointsFor({ verification: { checks: [{ id: "ai-photo", result: "pass" }] } }), 15);
  assert.equal(rewards.pointsFor({ verification: { checks: [{ id: "ai-photo", result: "fail" }] } }), 10);
});

test("tiers start at 3 verified reports and reward value scales up", () => {
  assert.equal(rewards.tierFor(2).id, "starter");
  assert.equal(rewards.tierFor(3).id, "bronze");
  assert.equal(rewards.tierFor(9).id, "silver");
  assert.equal(rewards.tierFor(18).id, "gold");
  assert.equal(rewards.tierFor(40).id, "platinum");
  assert.deepEqual(rewards.nextTier(4), { id: "silver", name: "Silver", reportsNeeded: 5 });
  const values = [3, 9, 18, 30].map((v) => rewards.catalogue(v, 999).find((c) => c.partner === "ncmc").options[0].valueInr);
  assert.deepEqual(values, [50, 75, 100, 150]);
  // Partners unlock progressively.
  const unlocked = (v) => rewards.catalogue(v, 999).filter((c) => c.unlocked).map((c) => c.partner);
  assert.deepEqual(unlocked(2), []);
  assert.deepEqual(unlocked(3), ["ncmc"]);
  assert.deepEqual(unlocked(9), ["ncmc", "zomato"]);
  assert.deepEqual(unlocked(18), ["ncmc", "zomato", "amazon"]);
  // Bundle of three units adds 10%.
  assert.equal(rewards.catalogue(9, 999).find((c) => c.partner === "zomato").options[1].valueInr, Math.round(3 * 75 * 1.1));
});

test("redemption quotes enforce tier and balance; codes are clearly simulated", () => {
  assert.throws(() => rewards.quote(2, 100, "ncmc", 1), { status: 403 });
  assert.throws(() => rewards.quote(3, 20, "ncmc", 1), { status: 409 });
  assert.throws(() => rewards.quote(30, 999, "bitcoin", 1), { status: 400 });
  assert.throws(() => rewards.quote(30, 999, "ncmc", 2), { status: 400 });
  assert.deepEqual(rewards.quote(3, 30, "ncmc", 1), { partner: "ncmc", name: "National Common Mobility Card top-up", units: 1, points: 30, valueInr: 50 });
  assert.match(rewards.simulatedCode(), /^SIM-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const s = rewards.summary({ points: 40, verifiedReports: 4 });
  assert.equal(s.unitsAvailable, 1);
  assert.equal(s.pointsToNextUnit, 20);
  assert.equal(s.simulated, true);
});

const block = (rate, past = 0, code = 61) => {
  const now = Math.floor(Date.now() / 1000 / 3600) * 3600;
  const time = Array.from({ length: 34 }, (_, i) => now - 24 * 3600 + i * 3600);
  return { current: { precipitation: rate / 4, weather_code: code, wind_gusts_10m: 20 }, hourly: { time, precipitation: time.map((_, i) => (i < 24 ? past / 24 : rate)) } };
};

test("server alert rules match the frontend thresholds", () => {
  assert.equal(classify(parseBlock(block(0))).level, "none");
  assert.equal(classify(parseBlock(block(9))).level, "watch");
  assert.equal(classify(parseBlock(block(18))).level, "warning");
  assert.equal(classify(parseBlock(block(40))).level, "severe");
  assert.equal(classify(parseBlock(block(0, 80))).level, "warning");
  assert.equal(classify(parseBlock(block(0, 0, 95))).level, "watch");
  assert.equal(shouldNotify(undefined, "advisory", 0), false);
  assert.equal(shouldNotify({ notifiedLevel: "watch", notifiedAt: 0 }, "warning", 1), true);
  assert.equal(shouldNotify({ notifiedLevel: "warning", notifiedAt: 0 }, "warning", 3600000), false);
  assert.equal(shouldNotify({ notifiedLevel: "warning", notifiedAt: 0 }, "warning", 4 * 3600000), true);
});

test("watcher pushes level changes over sockets and emails subscribers once per escalation", async () => {
  const emitted = [];
  const io = { to: (room) => ({ emit: (ev, payload) => emitted.push({ room, ev, payload }) }) };
  const areas = [{ slug: "bellandur", name: "Bellandur", coordinates: { lat: 12.93, lng: 77.68 } }];
  let rate = 0;
  const sent = [];
  let lastFilter;
  const watcher = createAlertWatcher({
    io,
    Area: { find: () => ({ lean: async () => areas }) },
    User: { find: (f) => { lastFilter = f; return { limit: () => ({ lean: async () => [{ email: "a@example.com", alertPrefs: { unsubscribeToken: "t".repeat(48) } }] }) }; } },
    sendEmail: async (m) => (sent.push(m), { sent: true }),
    fetchWeather: async (list) => list.map((area) => ({ area, weather: parseBlock(block(rate)) })),
  });
  await watcher.runOnce(); // first reading: level none, broadcast for state
  assert.equal(sent.length, 0);
  rate = 20;
  await watcher.runOnce();
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /Flood warning · Bellandur/);
  assert.match(sent[0].text, /not official/);
  assert.deepEqual(lastFilter["alertPrefs.areas"], "bellandur");
  assert.ok(lastFilter["alertPrefs.minLevel"].$in.includes("warning"));
  const warnings = emitted.filter((e) => e.ev === "weatherAlert" && e.payload.level === "warning");
  assert.deepEqual(warnings.map((e) => e.room).sort(), ["area:bellandur", "city"]);
  await watcher.runOnce(); // unchanged: no new email, no new broadcast
  assert.equal(sent.length, 1);
  assert.equal(emitted.filter((e) => e.payload.level === "warning").length, 2);
  assert.equal(watcher.current().areas[0].level, "warning");
  const sim = await watcher.simulate(areas[0], "severe");
  assert.equal(sim.alert.simulated, true);
});

test("SMTP client authenticates and delivers a message", async (t) => {
  const received = [];
  const server = net.createServer((sock) => {
    sock.setEncoding("utf8");
    sock.write("220 test\r\n");
    let inData = false, data = "";
    sock.on("data", (chunk) => {
      for (const line of chunk.split("\r\n").filter((l, i, a) => i < a.length - 1 || l)) {
        if (inData) {
          if (line === ".") { inData = false; received.push(data); sock.write("250 queued\r\n"); } else data += line + "\n";
          continue;
        }
        received.push(line);
        if (line.startsWith("EHLO")) sock.write("250-test\r\n250 AUTH LOGIN\r\n");
        else if (line === "AUTH LOGIN") sock.write("334 VXNlcm5hbWU6\r\n");
        else if (received.length === 3) sock.write("334 UGFzc3dvcmQ6\r\n");
        else if (received.length === 4) sock.write("235 ok\r\n");
        else if (line.startsWith("MAIL") || line.startsWith("RCPT")) sock.write("250 ok\r\n");
        else if (line === "DATA") { inData = true; sock.write("354 go\r\n"); }
        else if (line === "QUIT") sock.end("221 bye\r\n");
      }
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  await smtpSend({ host: "127.0.0.1", port: server.address().port, secure: false, user: "u@example.com", pass: "secret-pass", from: { name: "FloodSense", email: "u@example.com" }, to: "r@example.com", subject: "Flood warning", text: "Hello", html: "<p>Hello</p>" });
  assert.equal(Buffer.from(received[2], "base64").toString(), "u@example.com");
  assert.ok(received.includes("RCPT TO:<r@example.com>"));
  assert.match(received.at(-1), /Content-Type: multipart\/alternative/);
  assert.deepEqual(parseFrom("FloodSense <alerts@example.com>"), { name: "FloodSense", email: "alerts@example.com" });
});

test("email is skipped cleanly when no provider is configured", async (t) => {
  const original = { ...process.env };
  t.after(() => { process.env = original; });
  delete process.env.EMAIL_PROVIDER;
  process.env.EMAIL_FROM = "FloodSense <a@example.com>";
  assert.deepEqual(await sendEmail({ to: "x@example.com", subject: "s", text: "t", html: "h" }), { sent: false, reason: "EMAIL_PROVIDER not set" });
  await assert.rejects(sendEmail({ to: "bad", subject: "s", text: "t", html: "h" }));
});

test("AI jobs answer quickly and finish in the background", async () => {
  let release;
  const slow = new Promise((r) => (release = r));
  const first = await startJob(() => slow.then(() => ({ category: "POTHOLE" })), { owner: "u1", waitMs: 20 });
  assert.equal(first.status, "pending");
  assert.equal(getJob(first.jobId, "someone-else"), null);
  release();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(getJob(first.jobId, "u1"), { status: "done", jobId: first.jobId, category: "POTHOLE" });
  const failed = await startJob(() => Promise.reject(Object.assign(new Error("secret"), { status: 503, aiDiagnostic: "REGION_UNSUPPORTED" })), { waitMs: 50 });
  assert.equal(failed.status, "failed");
  assert.equal(failed.aiDiagnostic, "REGION_UNSUPPORTED");
  assert.ok(!JSON.stringify(failed).includes("secret"));
  assert.equal(getJob("../etc"), null);
});
