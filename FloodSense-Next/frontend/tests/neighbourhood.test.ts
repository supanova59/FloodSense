import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseBbmpGeoJson } from "../lib/bbmp";
import { ZONES } from "../lib/demo";
import {
  HELPLINES,
  NEIGHBOURHOODS,
  distanceKm,
  nearbyBbmpPoints,
  streetOutlook,
} from "../lib/neighbourhood";

const layer = (id: string) =>
  parseBbmpGeoJson(
    JSON.parse(
      readFileSync(
        join(__dirname, "..", "public", "data", `${id}.geojson`),
        "utf8",
      ),
    ),
  );

test("every bundled area has a unique slug, Bengaluru coordinates and streets", () => {
  const slugs = new Set(NEIGHBOURHOODS.map((a) => a.slug));
  assert.equal(slugs.size, NEIGHBOURHOODS.length);
  for (const a of NEIGHBOURHOODS) {
    assert.ok(
      a.lat > 12.7 && a.lat < 13.3 && a.lng > 77.3 && a.lng < 77.9,
      a.slug,
    );
    assert.ok(a.streets.length > 0, a.slug);
    assert.match(a.pincode, /^560\d{3}$/);
    if (a.overviewZone)
      assert.ok(
        ZONES.some((z) => z.id === a.overviewZone),
        a.slug,
      );
  }
});

test("helplines are dialable", () => {
  for (const h of HELPLINES) assert.match(h.dial, /^\+?\d{3,13}$/, h.label);
  assert.ok(HELPLINES.some((h) => h.dial === "112"));
  assert.ok(HELPLINES.some((h) => h.dial === "1533"));
});

test("nearby BBMP points are within radius and sorted", () => {
  const layers = {
    "flood-prone": layer("flood-prone"),
    "flood-vulnerable": layer("flood-vulnerable"),
  };
  const silk = NEIGHBOURHOODS.find((a) => a.slug === "silk-board")!;
  const near = nearbyBbmpPoints(silk, layers, 2.5);
  assert.ok(near.length > 0);
  for (let i = 1; i < near.length; i++) assert.ok(near[i].km >= near[i - 1].km);
  assert.ok(near.every((p) => p.km <= 2.5));
  assert.ok(
    Math.abs(
      distanceKm({ lat: 12.9, lng: 77.6 }, { lat: 13.0, lng: 77.6 }) - 11.1,
    ) < 0.1,
  );
});

test("street outlook escalates with alert level and exposed road types", () => {
  assert.match(streetOutlook("Junction", null).text, /unknown/);
  assert.match(streetOutlook("Junction", 0).text, /unverified/);
  assert.equal(streetOutlook("Underpass", 3).tone, "high");
  assert.equal(streetOutlook("Residential Main", 3).tone, "watch");
  assert.equal(streetOutlook("Junction", 2).tone, "watch");
  assert.equal(streetOutlook("Junction", 0).tone, "low");
});
