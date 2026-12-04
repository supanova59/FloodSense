import test from "node:test";
import assert from "node:assert/strict";
import { AREAS, LIVE_AREAS, LIVE_RAINFALL_AREA, getArea } from "../lib/areas";
import { ZONES } from "../lib/demo";

test("the shared area list covers both data sources without duplicates", () => {
  assert.equal(new Set(AREAS.map((a) => a.id)).size, AREAS.length);
  for (const z of ZONES) assert.equal(getArea(z.id)?.simulation, true);
  for (const a of LIVE_AREAS) assert.equal(getArea(a.id)?.live, true);
  assert.ok(AREAS.every((a) => a.simulation || a.live));
  assert.equal(getArea(LIVE_RAINFALL_AREA)?.live, true);
  assert.equal(getArea("bellandur")?.simulation, true);
});
