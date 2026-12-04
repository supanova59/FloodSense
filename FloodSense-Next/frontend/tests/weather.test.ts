import test from "node:test";
import assert from "node:assert/strict";
import {
  buildWeatherUrl,
  parseWeatherResponse,
  fetchWeather,
  classifyWeather,
  buildAlert,
  liveRainAt,
  shouldNotify,
  type LocationWeather,
} from "../lib/weather";
import { ZONES, riskBreakdown } from "../lib/demo";

const NOW = Date.UTC(2026, 11, 4, 6, 30, 0); // 12:00 IST
const HOUR = 3600;

// Builds an Open-Meteo style block: 24 past hours, current hour, 8 ahead.
function raw(
  pastHourly: number,
  nowHourly: number,
  ahead: number[],
  extra = {},
) {
  const startSec = Math.floor(NOW / 1000 / HOUR) * HOUR - 24 * HOUR;
  const time: number[] = [],
    precipitation: number[] = [],
    precipitation_probability: number[] = [];
  for (let i = 0; i < 33; i++) {
    time.push(startSec + i * HOUR);
    // index 25 is the first timestamp >= NOW (the hour in progress)
    precipitation.push(
      i < 25 ? pastHourly : i === 25 ? nowHourly : (ahead[i - 26] ?? 0),
    );
    precipitation_probability.push(i > 25 ? 70 : 0);
  }
  return {
    current: {
      time: Math.floor(NOW / 1000),
      temperature_2m: 22.44,
      apparent_temperature: 23.1,
      relative_humidity_2m: 91,
      precipitation: nowHourly / 4,
      weather_code: 63,
      cloud_cover: 100,
      wind_speed_10m: 12.4,
      wind_gusts_10m: 30,
      is_day: 1,
      ...extra,
    },
    hourly: { time, precipitation, precipitation_probability },
  };
}

const points = [
  { id: "a", lat: 12.93, lng: 77.68 },
  { id: "b", lat: 13.03, lng: 77.59 },
];

test("weather URL batches all locations into one keyless request", () => {
  const url = new URL(buildWeatherUrl(points));
  assert.equal(url.host, "api.open-meteo.com");
  assert.equal(url.searchParams.get("latitude"), "12.9300,13.0300");
  assert.equal(url.searchParams.get("longitude"), "77.6800,77.5900");
  assert.equal(url.searchParams.get("timeformat"), "unixtime");
  assert.ok(!url.search.includes("apikey"));
  assert.throws(() => buildWeatherUrl([]));
});

test("parses rates, past totals and forecast windows", () => {
  const out = parseWeatherResponse(
    points,
    [raw(1, 8, [10, 20, 5, 0, 0, 0]), raw(0, 0, [])],
    NOW,
  );
  const a = out.a;
  assert.equal(a.tempC, 22.4);
  assert.equal(a.condition, "Moderate rain");
  assert.equal(a.rateMmHr, 8);
  assert.equal(a.past3hMm, 3);
  assert.equal(a.past24hMm, 24);
  assert.equal(a.next6hMm, 43);
  assert.equal(a.next3hPeakMmHr, 20);
  assert.equal(a.next6hProbability, 70);
  assert.equal(a.hourly.length, 6);
  assert.equal(out.b.rateMmHr, 0);
  assert.equal(out.b.past24hMm, 0);
});

test("rejects malformed and mismatched responses", () => {
  assert.throws(
    () => parseWeatherResponse(points, [raw(0, 0, [])], NOW),
    /match/,
  );
  assert.throws(
    () => parseWeatherResponse(points.slice(0, 1), { hourly: {} }, NOW),
    /missing/,
  );
  assert.throws(
    () => parseWeatherResponse(points, { error: true, reason: "bad" }, NOW),
    /bad/,
  );
});

test("fetchWeather reports HTTP failures clearly", async () => {
  const failing = (async () =>
    new Response("{}", { status: 503 })) as typeof fetch;
  await assert.rejects(fetchWeather(points, undefined, failing), /503/);
});

test("future rain does not become a current reading or historical total", () => {
  const response = raw(0, 40, [0, 0, 0, 0, 0, 0], { precipitation: 0 });
  const result = parseWeatherResponse(points.slice(0, 1), response, NOW).a;
  assert.equal(result.rateMmHr, 0);
  assert.equal(result.past3hMm, 0);
  assert.equal(result.past24hMm, 0);
  assert.equal(result.next6hMm, 40);
});

test("missing rainfall is unavailable rather than zero", () => {
  assert.throws(() => parseWeatherResponse(points.slice(0, 1), raw(0, 0, [], { precipitation: null }), NOW), /missing current rainfall/);
  const response = raw(0, 0, []);
  response.hourly.precipitation[23] = NaN;
  assert.throws(() => parseWeatherResponse(points.slice(0, 1), response, NOW), /missing rainfall/);
});

const base = (over: Partial<LocationWeather>): LocationWeather => ({
  ...parseWeatherResponse(points.slice(0, 1), raw(0, 0, []), NOW).a,
  ...over,
});

test("alert levels follow intensity, 24-hour totals and storms", () => {
  assert.equal(classifyWeather(base({})).level, "none");
  assert.equal(classifyWeather(base({ rateMmHr: 3 })).level, "advisory");
  assert.equal(classifyWeather(base({ rateMmHr: 9 })).level, "watch");
  assert.equal(classifyWeather(base({ next3hPeakMmHr: 18 })).level, "warning");
  assert.equal(classifyWeather(base({ rateMmHr: 45 })).level, "severe");
  assert.equal(classifyWeather(base({ past24hMm: 70 })).level, "warning");
  assert.equal(
    classifyWeather(base({ past24hMm: 100, next6hMm: 20 })).level,
    "warning",
  );
  assert.equal(classifyWeather(base({ weatherCode: 95 })).level, "watch");
  const alert = buildAlert(base({ rateMmHr: 20 }), "Bellandur", true);
  assert.match(alert.title, /Flood warning · Bellandur/);
  assert.ok(alert.reasons.includes("Low-lying, flood-prone location"));
  assert.match(alert.advice, /1533/);
});

test("live rain feeds the risk model and raises scores with rain", () => {
  const dry = base({});
  const wet = base({
    rateMmHr: 30,
    past3hMm: 40,
    hourly: [{ time: 0, mm: 35, probability: 90 }],
  });
  assert.deepEqual(liveRainAt(dry, 30), { rateMmHr: 0, accumulatedMm: 0 });
  const at30 = liveRainAt(wet, 30);
  assert.equal(at30.rateMmHr, 32.5);
  assert.ok(at30.accumulatedMm > 40);
  const z = ZONES.find((x) => x.id === "bellandur")!;
  const s = { rainfall: 0, minute: 0 };
  const low = riskBreakdown(z, s, [], liveRainAt(dry, 0));
  const high = riskBreakdown(z, s, [], liveRainAt(wet, 0));
  assert.ok(high.total > low.total);
  assert.ok(high.total <= 100);
  assert.equal(high.factors[1].label, "Live rainfall exposure");
});

test("notifications fire on escalation and repeat only for warnings", () => {
  const t = NOW;
  assert.equal(shouldNotify(undefined, "advisory", t), false);
  assert.equal(shouldNotify(undefined, "watch", t), true);
  assert.equal(
    shouldNotify({ level: "watch", at: t }, "watch", t + 5 * 3600_000),
    false,
  );
  assert.equal(
    shouldNotify({ level: "watch", at: t }, "warning", t + 1000),
    true,
  );
  assert.equal(
    shouldNotify({ level: "warning", at: t }, "warning", t + 1000),
    false,
  );
  assert.equal(
    shouldNotify({ level: "warning", at: t }, "warning", t + 4 * 3600_000),
    true,
  );
});
