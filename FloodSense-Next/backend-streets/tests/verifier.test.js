const { test } = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");
const gemini = require("../src/services/gemini");
const {
  verifyReport,
  ruleChecks,
  scoreChecks,
  parsePhoto,
  fetchRainHistory,
} = require("../src/services/reportVerifier");

// 1x1 JPEG header bytes are enough for the magic-number check.
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46]).toString("base64");
const wet = { past6hMm: 22, past24hMm: 40, source: "test" };
const dry = { past6hMm: 0, past24hMm: 0, source: "test" };
const base = { reportType: "FLOODING", depthCm: 30, description: "Knee-deep water near the bus stop, drain overflowing onto road" };

function geminiReply(t, body) {
  return t.mock.method(axios, "post", async () => ({
    data: { candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(body) }] } }] },
  }));
}

test("rule checks reward rain, corroboration and history; flag dry floods and spam", () => {
  const good = ruleChecks({ ...base, rain: wet, nearby: [{ reportType: "FLOODING", reportedWaterDepthCm: 25, status: "pending" }], history: { confirmed: 4, rejected: 0 } });
  assert.equal(good.find((c) => c.id === "weather").result, "pass");
  assert.equal(good.find((c) => c.id === "corroboration").result, "pass");
  assert.equal(good.find((c) => c.id === "history").result, "pass");
  assert.equal(scoreChecks(good).verdict, "likely_genuine");

  const bad = ruleChecks({ ...base, depthCm: 150, description: "call 98765 43210 www.spam.example", rain: dry, nearby: [], history: { confirmed: 0, rejected: 5 } });
  assert.equal(bad.find((c) => c.id === "weather").result, "warn");
  assert.equal(bad.find((c) => c.id === "text").result, "fail");
  assert.equal(scoreChecks(bad).verdict, "suspicious");
});

test("works without AI configuration and never sets a moderation status", async (t) => {
  const original = { ...process.env };
  t.after(() => { process.env = original; gemini._reset(); });
  gemini._reset();
  delete process.env.GEMINI_API_KEY;
  const r = await verifyReport(base, { rain: wet });
  assert.equal(r.ai.status, "not_configured");
  assert.ok(r.score >= 0 && r.score <= 100);
  assert.equal(r.status, undefined);
  assert.ok(["likely_genuine", "needs_review", "suspicious"].includes(r.verdict));
});

test("Gemini photo review sends the image and shapes the result", async (t) => {
  const original = { ...process.env };
  t.after(() => { process.env = original; gemini._reset(); });
  gemini._reset();
  process.env.GEMINI_API_KEY = "test-secret";
  process.env.GEMINI_MODEL = "test-model";
  const mock = geminiReply(t, { textMatchesCategory: "yes", photoShowsCondition: "yes", photoWaterLevel: "knee", photoLooksAuthentic: "yes", concerns: [], summary: "Street with knee-deep water." });
  const r = await verifyReport({ ...base, photo: { mime: "image/jpeg", data: JPEG } }, { rain: wet });
  const sent = mock.mock.calls[0].arguments[1];
  assert.equal(sent.contents[0].parts[1].inlineData.mimeType, "image/jpeg");
  assert.equal(mock.mock.calls[0].arguments[2].headers["x-goog-api-key"], "test-secret");
  assert.equal(r.ai.status, "ok");
  assert.equal(r.verdict, "likely_genuine");
  assert.ok(r.checks.some((c) => c.id === "ai-depth" && c.result === "pass"));
  assert.ok(!JSON.stringify(r).includes(JPEG), "photo data is not echoed back");
});

test("fake or mismatched photos are flagged", async (t) => {
  const original = { ...process.env };
  t.after(() => { process.env = original; gemini._reset(); });
  gemini._reset();
  process.env.GEMINI_API_KEY = "k";
  process.env.GEMINI_MODEL = "m";
  geminiReply(t, { textMatchesCategory: "yes", photoShowsCondition: "no", photoWaterLevel: "none", photoLooksAuthentic: "no", concerns: ["Screenshot of a news article"], summary: "Not a street photo." });
  const r = await verifyReport({ ...base, photo: { mime: "image/jpeg", data: JPEG } }, { rain: wet });
  assert.notEqual(r.verdict, "likely_genuine");
  assert.ok(r.checks.some((c) => c.id === "ai-authentic" && c.result === "fail"));
  assert.deepEqual(r.ai.concerns, ["Screenshot of a news article"]);
});

test("AI failures degrade to rule checks without leaking secrets", async (t) => {
  const original = { ...process.env };
  t.after(() => { process.env = original; gemini._reset(); });
  gemini._reset();
  process.env.GEMINI_API_KEY = "test-secret";
  process.env.GEMINI_MODEL = "m";
  const warn = t.mock.method(console, "warn", () => {});
  t.mock.method(axios, "post", async () => { throw Object.assign(new Error("test-secret"), { response: { status: 429 } }); });
  const r = await verifyReport(base, { rain: wet });
  assert.equal(r.ai.status, "unavailable");
  assert.equal(r.ai.reason, "RATE_LIMITED");
  assert.ok(!JSON.stringify(warn.mock.calls).includes("test-secret"));
  gemini._reset();
  // malformed model output
  geminiReply(t, { textMatchesCategory: "maybe", photoShowsCondition: "yes", photoWaterLevel: "ankle", photoLooksAuthentic: "yes", concerns: "x", summary: 5 });
  const r2 = await verifyReport(base, { rain: wet });
  assert.equal(r2.ai.status, "ok");
  assert.deepEqual(r2.ai.concerns, []);
  assert.equal(r2.ai.photoWaterLevel, "no_photo");
});

test("photos are validated by type, size and file signature", () => {
  assert.equal(parsePhoto(null), null);
  assert.throws(() => parsePhoto({ mime: "image/gif", data: JPEG }), { status: 400 });
  assert.throws(() => parsePhoto({ mime: "image/jpeg", data: Buffer.from("hello world").toString("base64") }), { status: 400 });
  assert.throws(() => parsePhoto({ mime: "image/jpeg", data: "not base64!" }), { status: 400 });
  const big = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(950 * 1024)]).toString("base64");
  assert.throws(() => parsePhoto({ mime: "image/jpeg", data: big }), { status: 413 });
  assert.equal(parsePhoto({ mime: "image/jpeg", data: JPEG }).mime, "image/jpeg");
});

test("rain history sums past hours and tolerates provider failure", async (t) => {
  const now = Math.floor(Date.now() / 1000 / 3600) * 3600;
  const time = Array.from({ length: 26 }, (_, i) => now - 24 * 3600 + i * 3600);
  const precipitation = time.map((_, i) => (i >= 20 ? 4 : 0));
  t.mock.method(axios, "get", async () => ({ data: { hourly: { time, precipitation } } }));
  const r = await fetchRainHistory(12.91, 77.62);
  assert.ok(r.past6hMm >= 16 && r.past24hMm >= r.past6hMm);
  t.mock.method(axios, "get", async () => { throw new Error("down"); });
  assert.equal(await fetchRainHistory(12.5, 77.1), null);
  assert.equal(await fetchRainHistory(NaN, 1), null);
});
