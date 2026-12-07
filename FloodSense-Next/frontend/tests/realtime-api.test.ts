import test from "node:test";
import assert from "node:assert/strict";
import { mergeAlerts, parseServerAlert } from "../lib/useRealtimeAlerts";
import { apiJob } from "../lib/streetApi";
import { inferStreetType, streetTypeFor } from "../lib/neighbourhood";

test("pushed alerts are validated and merged with the page's own alerts", () => {
  assert.equal(parseServerAlert({ areaSlug: "../x", level: "warning" }), null);
  assert.equal(parseServerAlert({ areaSlug: "bellandur", level: "apocalypse" }), null);
  const s = parseServerAlert({ areaSlug: "bellandur", areaName: "Bellandur", level: "warning", title: "Flood warning · Bellandur", reasons: ["Heavy rain: 18.0 mm/hr", 5], advice: "Avoid travel", timestamp: "t" })!;
  assert.deepEqual(s.reasons, ["Heavy rain: 18.0 mm/hr"]);
  const merged = mergeAlerts([{ id: "bellandur", level: "watch", title: "Flood watch · Bellandur", reasons: [], advice: "" }], [s, { ...s, areaSlug: "hsr-layout", level: "none" }]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].level, "warning");
});

test("AI jobs are polled until done", async (t) => {
  const replies = [
    { status: 202, body: { status: "pending", jobId: "a".repeat(32) } },
    { status: 202, body: { status: "pending", jobId: "a".repeat(32) } },
    { status: 200, body: { status: "done", category: "POTHOLE" } },
  ];
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    urls.push(url);
    const r = replies.shift()!;
    return new Response(JSON.stringify(r.body), { status: r.status });
  });
  const out = await apiJob<{ category: string }>("ai/categorise", { description: "x" }, { sleep: async () => {} });
  assert.equal(out.category, "POTHOLE");
  assert.match(urls[1], /\/api\/street\/ai\/jobs\/a{32}$/);
});

test("failed jobs surface the diagnostic", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ status: "failed", message: "AI assistance is unavailable (REGION_UNSUPPORTED). Choose a category manually.", aiDiagnostic: "REGION_UNSUPPORTED" }), { status: 503 }));
  await assert.rejects(apiJob("ai/categorise", {}), (e: Error & { data?: { aiDiagnostic?: string } }) => e.data?.aiDiagnostic === "REGION_UNSUPPORTED");
});

test("street road types come from reference data or the name", () => {
  assert.equal(streetTypeFor("whitefield", "Panathur Railway Underpass (RUB)"), "Underpass");
  assert.equal(inferStreetType("Hosur Road loop"), "Junction");
  assert.equal(inferStreetType("5th Cross"), "Road");
});
