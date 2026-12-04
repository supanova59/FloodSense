import test from "node:test";
import assert from "node:assert/strict";
import {
  confirmedReports,
  isSampleSource,
  zoneRainfall,
  type LiveAreaData,
} from "../lib/live";

const area = (
  slug: string,
  lat: number,
  lng: number,
  rainfall: number | null,
): LiveAreaData => ({
  area: { slug, name: slug, lat, lng },
  rainfall,
  source: "OpenWeatherMap Live",
  observedAt: null,
  reports: [],
});

test("each model location uses its nearest service area with a reading", () => {
  const data = [
    area("bellandur", 12.9259, 77.6762, 4),
    area("whitefield", 12.9698, 77.75, 9),
    area("koramangala", 12.9352, 77.6245, null),
  ];
  const rain = zoneRainfall(data);
  assert.equal(rain.bellandur.rainfall, 4);
  assert.equal(rain.whitefield.rainfall, 9);
  assert.equal(rain.varthur.rainfall, 9);
  assert.ok(rain.bellandur.km < 1);
  assert.equal(zoneRainfall([]).hebbal.rainfall, null);
});

test("approved reports only count for areas the model covers", () => {
  const report = {
    id: "1",
    streetName: "ORR",
    reportType: "DRAIN_BLOCKAGE",
    reportedWaterDepthCm: 30,
    description: "x",
    createdAt: "2026-01-01T00:00:00Z",
  };
  const rows = confirmedReports([
    { ...area("bellandur", 12.9, 77.6, 1), reports: [report] },
    { ...area("koramangala", 12.9, 77.6, 1), reports: [report] },
  ]);
  assert.equal(rows.length, 1);
  assert.deepEqual(
    [rows[0].zone, rows[0].cm, rows[0].blocked, rows[0].source],
    ["bellandur", 30, true, "confirmed"],
  );
  assert.ok(isSampleSource("Synthetic weather scenario"));
  assert.ok(!isSampleSource("OpenWeatherMap Live"));
});
