import test from "node:test";
import assert from "node:assert/strict";
import {
  assessRoute,
  bestRoute,
  cellKey,
  dedupeRoutes,
  detourPoints,
  distanceToRoute,
  estimateDepthCm,
  parseNominatim,
  parseOsrmRoutes,
  remainingRoute,
  routeLengthKm,
  sampleRoute,
  shouldReroute,
  type RouteCandidate,
} from "../lib/navigator";

// A straight 4 km east-west road at Bellandur latitude.
const line = (lat: number, from = 77.64, to = 77.68): [number, number][] =>
  Array.from({ length: 21 }, (_, i) => [lat, from + ((to - from) * i) / 20]);
const route = (id: string, coords: [number, number][], minutes: number): RouteCandidate => ({ id, coords, km: routeLengthKm(coords), minutes, steps: [] });

test("route sampling and distance to route", () => {
  const coords = line(12.93);
  const km = routeLengthKm(coords);
  assert.ok(km > 4.2 && km < 4.5, `${km}`);
  const samples = sampleRoute(coords, 250);
  assert.ok(samples.length >= 17 && samples.length <= 20);
  const d = distanceToRoute({ lat: 12.931, lng: 77.66 }, coords);
  assert.ok(d.meters > 100 && d.meters < 125);
  const rest = remainingRoute(coords, { lat: 12.93, lng: 77.66 });
  assert.ok(routeLengthKm(rest) < km / 2 + 0.3);
});

test("depth estimate grows with rain and flood-prone spots", () => {
  assert.equal(estimateDepthCm(undefined, 1), 0);
  assert.equal(estimateDepthCm({ rateMmHr: 0, past3hMm: 0 }, 1), 0);
  assert.ok(estimateDepthCm({ rateMmHr: 30, past3hMm: 40 }, 1) > estimateDepthCm({ rateMmHr: 30, past3hMm: 40 }, 0.12));
  assert.equal(estimateDepthCm({ rateMmHr: 200, past3hMm: 200 }, 1), 60);
});

test("a confirmed report or a flood-prone spot in heavy rain makes a route costly", () => {
  const north = route("north", line(12.95), 12);
  const south = route("south", line(12.93), 10);
  const dry = { rainAt: () => ({ rateMmHr: 0, past3hMm: 0 }), hazards: [], reports: [] };
  assert.equal(assessRoute(south, dry).maxDepthCm, 0);
  assert.equal(bestRoute([assessRoute(north, dry), assessRoute(south, dry)]), 1);
  const wet = {
    rainAt: () => ({ rateMmHr: 25, past3hMm: 35 }),
    hazards: [{ lat: 12.9301, lng: 77.66, kind: "flood-prone" as const, name: "Agara junction" }],
    reports: [],
  };
  const a = assessRoute(south, wet);
  assert.ok(a.maxDepthCm >= 30, `${a.maxDepthCm}`);
  assert.equal(a.impassable, true);
  assert.equal(a.hotspots[0].label, "Agara junction");
  const b = assessRoute(north, wet);
  assert.ok(b.maxDepthCm < 10);
  assert.equal(bestRoute([b, a]), 0);
  assert.equal(shouldReroute(a, b), true);
  assert.equal(shouldReroute(b, a), false);
  const reported = assessRoute(north, { ...dry, reports: [{ lat: 12.9501, lng: 77.65, depthCm: 40, streetName: "Test Road", observedAt: "" }] });
  assert.equal(reported.hotspots[0].source, "report");
  assert.equal(reported.maxDepthCm, 40);
});

test("detours go to both sides of a hotspot", () => {
  const coords = line(12.93);
  const [left, right] = detourPoints({ lat: 12.93, lng: 77.66 }, coords, 1.2);
  assert.ok(left.lat > 12.935 && right.lat < 12.925, JSON.stringify([left, right]));
  assert.ok(Math.abs(left.lng - 77.66) < 0.001);
});

test("OSRM and Nominatim responses are parsed defensively", () => {
  const osrm = {
    code: "Ok",
    routes: [
      { distance: 5000, duration: 600, geometry: { coordinates: [[77.6, 12.9], [77.61, 12.91]] }, legs: [{ steps: [{ distance: 100, name: "ORR", maneuver: { type: "turn", modifier: "left", location: [77.6, 12.9] } }, { distance: 0, name: "", maneuver: { type: "arrive", location: [77.61, 12.91] } }] }] },
      { distance: 5000, duration: 600, geometry: { coordinates: [[77.6, 12.9], ["x", 12.91]] } },
    ],
  };
  const parsed = parseOsrmRoutes(osrm);
  assert.equal(parsed.length, 1);
  assert.deepEqual(parsed[0].coords[0], [12.9, 77.6]);
  assert.equal(parsed[0].steps[0].instruction, "Turn left");
  assert.equal(parsed[0].steps[1].instruction, "Arrive at destination");
  assert.deepEqual(parseOsrmRoutes({ code: "NoRoute" }), []);
  assert.equal(dedupeRoutes([parsed[0], { ...parsed[0], id: "copy" }]).length, 1);
  const places = parseNominatim([{ lat: "12.93", lon: "77.68", name: "Bellandur", display_name: "Bellandur, Bengaluru, Karnataka" }, { lat: "x" }]);
  assert.deepEqual(places, [{ lat: 12.93, lng: 77.68, name: "Bellandur", detail: "Bengaluru, Karnataka" }]);
  assert.equal(cellKey({ lat: 12.931, lng: 77.659 }), "12.930,77.670");
});

test("weather outage with no confirmed reports is unknown, not dry, and never justifies a reroute", () => {
  const known = route("known", line(12.95), 14);
  const unknown = route("unknown", line(12.93), 10);
  // Weather provider failed everywhere south; north has data showing a wet spot.
  const ctx = {
    rainAt: (p: { lat: number }) => (p.lat > 12.94 ? { rateMmHr: 12, past3hMm: 18 } : undefined),
    hazards: [{ lat: 12.9501, lng: 77.66, kind: "flood-prone" as const, name: "Known dip" }],
    reports: [],
  };
  const u = assessRoute(unknown, ctx);
  assert.equal(u.fullyCovered, false);
  assert.ok(u.unknownKm > 4, `${u.unknownKm}`);
  assert.equal(u.maxDepthCm, 0);
  assert.deepEqual(u.hotspots, []);
  const k = assessRoute(known, ctx);
  assert.equal(k.fullyCovered, true);
  assert.ok(k.maxDepthCm >= 15, `${k.maxDepthCm}`);
  // Faster but unknown route is not recommended over the known one...
  assert.equal(bestRoute([u, k]), 1);
  // ...and is never offered as a "drier" reroute.
  assert.equal(shouldReroute(k, u), false);
  // A confirmed report still counts as known even when weather is missing.
  const reported = assessRoute(unknown, { ...ctx, reports: [{ lat: 12.9301, lng: 77.65, depthCm: 25, streetName: "Reported Road", observedAt: "" }] });
  assert.equal(reported.maxDepthCm, 25);
  assert.equal(reported.fullyCovered, false);
  // When every route is unknown, cost still decides.
  const none = { ...ctx, rainAt: () => undefined };
  assert.equal(bestRoute([assessRoute(known, none), assessRoute(unknown, none)]), 1);
});
