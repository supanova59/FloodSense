const { test } = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");
const { suggestCategory } = require("../src/services/reportAssistant");
const { getAreaWeather } = require("../src/services/weatherService");

test("AI validates output, rejects missing configuration and hides provider secrets", async (t) => {
  const original = { ...process.env };
  t.after(() => { process.env = original; });
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(suggestCategory("Blocked drain"), { status: 503 });
  process.env.GEMINI_API_KEY = "test-secret";
  process.env.GEMINI_MODEL = "test-model";
  const mock = t.mock.method(axios, "post", async () => ({ data: { candidates: [{ finishReason: "STOP", content: { parts: [{ text: '{"category":"DRAIN_BLOCKAGE"}' }] } }] } }));
  assert.equal((await suggestCategory("Blocked drain")).category, "DRAIN_BLOCKAGE");
  assert.equal(mock.mock.calls[0].arguments[2].headers["x-goog-api-key"], "test-secret");
  await assert.rejects(suggestCategory(" "), { status: 400 });
  mock.mock.mockImplementation(async () => ({ data: { candidates: [{ finishReason: "STOP", content: { parts: [{ text: '{"category":"SAFE_TO_DRIVE"}' }] } }] } }));
  await assert.rejects(suggestCategory("Street report"), { status: 503 });
  mock.mock.mockImplementation(async () => { throw new Error("test-secret"); });
  await assert.rejects(suggestCategory("Street report"), (e) => e.status === 503 && !e.message.includes("test-secret"));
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
