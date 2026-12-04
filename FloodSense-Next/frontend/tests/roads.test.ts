import test from "node:test";
import assert from "node:assert/strict";
import { parseOsrm } from "../lib/roads";

test("OSRM responses become [lat, lng] road paths or null", () => {
  const ok = parseOsrm({
    code: "Ok",
    routes: [{ distance: 2500, duration: 300, geometry: { coordinates: [[77.6, 12.9], [77.7, 13.0]] } }],
  });
  assert.deepEqual(ok, { coords: [[12.9, 77.6], [13.0, 77.7]], km: 2.5, minutes: 5 });
  assert.equal(parseOsrm({ code: "NoRoute", routes: [] }), null);
  assert.equal(parseOsrm({ code: "Ok", routes: [{ distance: 1, duration: 1, geometry: { coordinates: [["x", 1], [1, 2]] } }] }), null);
  assert.equal(parseOsrm(null), null);
});
