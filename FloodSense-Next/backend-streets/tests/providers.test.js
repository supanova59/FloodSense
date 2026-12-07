const { test } = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");
const { suggestCategory } = require("../src/services/reportAssistant");
const gemini = require("../src/services/gemini");
const { getAreaWeather } = require("../src/services/weatherService");

test("AI validates output, rejects missing configuration and hides provider secrets", async (t) => {
  const warnings = t.mock.method(console, "warn", () => {});
  const original = { ...process.env };
  t.after(() => { process.env = original; gemini._reset(); });
  gemini._reset();
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(suggestCategory("Blocked drain"), (e) => e.status === 503 && e.aiDiagnostic === "NOT_CONFIGURED");
  process.env.GEMINI_API_KEY = "test-secret";
  process.env.GEMINI_MODEL = "test-model";
  delete process.env.GEMINI_FALLBACK_MODEL;
  const ok = (text) => async () => ({ data: { candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] } });
  const mock = t.mock.method(axios, "post", ok('{"category":"DRAIN_BLOCKAGE"}'));
  assert.equal((await suggestCategory("Blocked drain")).category, "DRAIN_BLOCKAGE");
  assert.equal(mock.mock.calls[0].arguments[2].headers["x-goog-api-key"], "test-secret");
  assert.ok(mock.mock.calls[0].arguments[2].timeout <= 40000);
  assert.deepEqual(gemini.thinkingFor("gemini-2.5-flash"), { thinkingBudget: 0 });
  assert.deepEqual(gemini.thinkingFor("gemini-3.8-flash"), { thinkingLevel: "LOW" });
  assert.equal(gemini.thinkingFor("test-model"), null);
  mock.mock.mockImplementation(async () => { throw Object.assign(new Error("timeout with test-secret"), { code: "ECONNABORTED" }); });
  const callsBeforeTimeout = mock.mock.callCount();
  await assert.rejects(suggestCategory("Street report"), e => e.aiDiagnostic === "ECONNABORTED" && !e.message.includes("test-secret"));
  assert.equal(mock.mock.callCount(), callsBeforeTimeout + 1, "timeouts must not automatically spend quota on a retry");
  await assert.rejects(suggestCategory(" "), { status: 400 });
  mock.mock.mockImplementation(ok('{"category":"SAFE_TO_DRIVE"}'));
  await assert.rejects(suggestCategory("Street report"), { status: 503 });
  mock.mock.mockImplementation(async () => { throw new Error("test-secret"); });
  await assert.rejects(suggestCategory("Street report"), (e) => e.status === 503 && !e.message.includes("test-secret"));
  gemini._reset();
  mock.mock.mockImplementation(async () => { throw Object.assign(new Error("test-secret"), { response: { status: 429, data: "private description" }, config: { headers: { secret: "test-secret" } } }); });
  const before429 = mock.mock.callCount();
  await assert.rejects(suggestCategory("private description"), (e) => e.aiDiagnostic === "RATE_LIMITED");
  assert.equal(mock.mock.callCount(), before429 + 1, "429 is not retried");
  mock.mock.mockImplementation(async () => ({ data: { candidates: [{ finishReason: "MAX_TOKENS" }] } }));
  await assert.rejects(suggestCategory("private description"), (e) => e.aiDiagnostic === "FINISH_MAX_TOKENS");
  const logs = JSON.stringify(warnings.mock.calls.map(call => call.arguments));
  assert.ok(!logs.includes("test-secret") && !logs.includes("private description"));
  for (const [message, diagnostic] of [["API key not valid: test-secret", "KEY_INVALID"], ["private description", "REQUEST_INVALID"]]) {
    gemini._reset();
    mock.mock.mockImplementation(async () => { throw { response: { status: 400, data: { error: { message } } } }; });
    await assert.rejects(suggestCategory("private description"), e => e.aiDiagnostic === diagnostic && !e.message.includes("test-secret"));
  }
});

test("region rejection opens the breaker and later calls fail fast", async (t) => {
  t.mock.method(console, "warn", () => {});
  const original = { ...process.env };
  t.after(() => { process.env = original; gemini._reset(); });
  gemini._reset();
  process.env.GEMINI_API_KEY = "k";
  process.env.GEMINI_MODEL = "m";
  const mock = t.mock.method(axios, "post", async () => { throw { response: { status: 400, data: { error: { message: "User location is not supported for the API use." } } } }; });
  await assert.rejects(suggestCategory("Water on the road"), (e) => e.aiDiagnostic === "REGION_UNSUPPORTED");
  await assert.rejects(suggestCategory("Water on the road"), (e) => e.aiDiagnostic === "REGION_UNSUPPORTED");
  assert.equal(mock.mock.callCount(), 1, "second call does not reach Google");
  const s = gemini.status();
  assert.equal(s.state, "blocked");
  assert.match(s.hint, /Oregon/);
  assert.ok(!JSON.stringify(s).includes("k\""));
});

test("thinking-config rejection retries without it; missing model uses the fallback", async (t) => {
  t.mock.method(console, "warn", () => {});
  const original = { ...process.env };
  t.after(() => { process.env = original; gemini._reset(); });
  gemini._reset();
  process.env.GEMINI_API_KEY = "k";
  process.env.GEMINI_MODEL = "gemini-3.8-flash";
  process.env.GEMINI_FALLBACK_MODEL = "backup-model";
  let n = 0;
  const mock = t.mock.method(axios, "post", async (url, body) => {
    n++;
    if (n === 1) { assert.ok(body.generationConfig.thinkingConfig); throw { response: { status: 400, data: { error: { message: "thinking level not supported" } } } }; }
    if (n === 2) { assert.equal(body.generationConfig.thinkingConfig, undefined); throw { response: { status: 404, data: {} } }; }
    assert.match(url, /backup-model/);
    return { data: { candidates: [{ finishReason: "STOP", content: { parts: [{ text: '{"category":"POTHOLE"}' }] } }] } };
  });
  const r = await suggestCategory("Deep pothole");
  assert.equal(r.category, "POTHOLE");
  assert.equal(r.model, "backup-model");
  assert.equal(mock.mock.callCount(), 3);
});

test("weather preserves zero wind and provider time and coalesces refreshes", async (t) => {
  const original = { ...process.env };
  t.after(() => { process.env = original; });
  process.env.OPENWEATHER_API_KEY = "test-weather";
  process.env.DATA_MODE = "observations";
  const mock = t.mock.method(axios, "get", async () => ({ data: { dt: 1700000000, main: { temp: 24, feels_like: 25, humidity: 80 }, wind: { speed: 0 }, rain: { "1h": 0 } } }));
  const area = { slug: "test-area", name: "Test", coordinates: { lat: 12.9, lng: 77.6 } };
  const [a, b] = await Promise.all([getAreaWeather(area), getAreaWeather(area)]);
  assert.equal(a.windKmph, 0);
  assert.equal(a.rainfallMmPerHr, 0);
  assert.equal(a.observedAt, new Date(1700000000000).toISOString());
  assert.deepEqual(a, b);
  await getAreaWeather(area);
  assert.equal(mock.mock.callCount(), 1);
});
