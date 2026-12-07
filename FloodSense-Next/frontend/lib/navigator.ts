// Flood-aware navigation: candidate routes from OSRM, scored by estimated
// water on the road, re-checked as weather and reports change.
//
// Water depth along a route comes from, in order of trust:
//   1. a moderator-confirmed community report within 150 m (reported depth);
//   2. an estimate from rainfall (Open-Meteo, past 3 h and current rate) times
//      how flood-prone the spot is (BBMP flood-prone / low-lying / vulnerable
//      reference points nearby). Estimates are illustrative, not measurements.
import { distanceKm } from "./live";
import { OSRM_BASE } from "./roads";

export type LatLng = { lat: number; lng: number };
export type Step = {
  instruction: string;
  name: string;
  distanceM: number;
  location: LatLng;
};
export type RouteCandidate = {
  id: string;
  coords: [number, number][]; // [lat, lng]
  km: number;
  minutes: number;
  steps: Step[];
  via?: LatLng;
};
export type HazardPoint = LatLng & {
  kind: "flood-prone" | "low-lying" | "flood-vulnerable";
  name: string;
};
export type ReportPoint = LatLng & {
  depthCm: number;
  streetName: string;
  observedAt: string;
  /** Demo-only flooded spot added by "Simulate heavy rain". */
  simulated?: boolean;
};
export type RainCell = { rateMmHr: number; past3hMm: number };
export type Hotspot = LatLng & {
  depthCm: number;
  source: "report" | "estimate" | "simulated";
  label: string;
  rainMmHr: number;
};
export type Assessment = {
  routeId: string;
  maxDepthCm: number;
  hotspots: Hotspot[];
  wetKm: number;
  /** Travel minutes plus flood penalties; lower is better. */
  cost: number;
  impassable: boolean;
  /** Length with no weather data and no confirmed report: water unknown. */
  unknownKm: number;
  /** Every stretch has weather data or a confirmed report. */
  fullyCovered: boolean;
};

const SUSCEPTIBILITY: Record<HazardPoint["kind"], number> = {
  "flood-prone": 1,
  "low-lying": 0.8,
  "flood-vulnerable": 0.6,
};
const GENERIC_ROAD = 0.12;
export const WET_CM = 10;
export const DEEP_CM = 30;

// ---------- Geometry ----------
const toM = (a: LatLng, b: LatLng) => distanceKm(a, b) * 1000;

/** Points every `spacingM` metres along a polyline (plus the end). */
export function sampleRoute(coords: [number, number][], spacingM = 250): LatLng[] {
  if (!coords.length) return [];
  const out: LatLng[] = [{ lat: coords[0][0], lng: coords[0][1] }];
  let carry = 0;
  for (let i = 1; i < coords.length; i++) {
    const a = { lat: coords[i - 1][0], lng: coords[i - 1][1] };
    const b = { lat: coords[i][0], lng: coords[i][1] };
    const seg = toM(a, b);
    let d = spacingM - carry;
    while (d <= seg) {
      const t = d / seg;
      out.push({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t });
      d += spacingM;
    }
    carry = seg - (d - spacingM);
  }
  const last = coords[coords.length - 1];
  out.push({ lat: last[0], lng: last[1] });
  return out;
}

/** Distance from a point to the route polyline (metres) and the nearest vertex index. */
export function distanceToRoute(p: LatLng, coords: [number, number][]) {
  let best = Infinity,
    index = 0;
  const kx = 111320 * Math.cos((p.lat * Math.PI) / 180),
    ky = 110540;
  for (let i = 1; i < coords.length; i++) {
    const ax = (coords[i - 1][1] - p.lng) * kx,
      ay = (coords[i - 1][0] - p.lat) * ky;
    const bx = (coords[i][1] - p.lng) * kx,
      by = (coords[i][0] - p.lat) * ky;
    const dx = bx - ax,
      dy = by - ay;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < best) {
      best = d;
      index = t > 0.5 ? i : i - 1;
    }
  }
  return { meters: best, index };
}

/** Remaining part of a route from the vertex nearest to `p`. */
export function remainingRoute(coords: [number, number][], p: LatLng): [number, number][] {
  const { index } = distanceToRoute(p, coords);
  return [[p.lat, p.lng], ...coords.slice(index + 1)];
}

export function routeLengthKm(coords: [number, number][]) {
  let m = 0;
  for (let i = 1; i < coords.length; i++)
    m += toM({ lat: coords[i - 1][0], lng: coords[i - 1][1] }, { lat: coords[i][0], lng: coords[i][1] });
  return m / 1000;
}

// ---------- Weather grid ----------
export const CELL_DEG = 0.03; // about 3 km
export const cellKey = (p: LatLng) =>
  `${(Math.round(p.lat / CELL_DEG) * CELL_DEG).toFixed(3)},${(Math.round(p.lng / CELL_DEG) * CELL_DEG).toFixed(3)}`;
export const cellCentre = (key: string): LatLng => {
  const [lat, lng] = key.split(",").map(Number);
  return { lat, lng };
};

// ---------- Depth model ----------
/** Estimated standing water (cm) at a spot from rain and how flood-prone it is. */
export function estimateDepthCm(rain: RainCell | undefined, susceptibility: number) {
  if (!rain) return 0;
  const raw = susceptibility * (rain.past3hMm * 0.6 + rain.rateMmHr * 0.8);
  return Math.min(60, Math.round(raw));
}

/**
 * Scores one route. `rainAt` returns the rain cell for a point; `extraRain`
 * lets the demo add a simulated downpour.
 */
export function assessRoute(
  route: RouteCandidate,
  ctx: {
    rainAt: (p: LatLng) => RainCell | undefined;
    hazards: HazardPoint[];
    reports: ReportPoint[];
  },
): Assessment {
  const samples = sampleRoute(route.coords, 250);
  const hotspots: Hotspot[] = [];
  let wetSamples = 0;
  let unknownSamples = 0;
  for (const p of samples) {
    const rain = ctx.rainAt(p);
    const report = ctx.reports.find((r) => toM(p, r) <= 150);
    let spot: Hotspot | null = null;
    // Missing weather is not dry weather: without rain data or a confirmed
    // report this stretch is unknown, never an estimate of zero.
    if (!report && !rain) {
      unknownSamples++;
      continue;
    }
    if (report) {
      spot = { lat: report.lat, lng: report.lng, depthCm: report.depthCm, source: report.simulated ? "simulated" : "report", label: report.streetName, rainMmHr: rain?.rateMmHr ?? 0 };
    } else {
      let best: HazardPoint | null = null;
      for (const h of ctx.hazards)
        if (toM(p, h) <= 120 && (!best || SUSCEPTIBILITY[h.kind] > SUSCEPTIBILITY[best.kind])) best = h;
      const depth = estimateDepthCm(rain, best ? SUSCEPTIBILITY[best.kind] : GENERIC_ROAD);
      if (depth > 0)
        spot = { lat: best?.lat ?? p.lat, lng: best?.lng ?? p.lng, depthCm: depth, source: "estimate", label: best?.name ?? "", rainMmHr: rain?.rateMmHr ?? 0 };
    }
    if (!spot) continue;
    if (spot.depthCm >= WET_CM) wetSamples++;
    // One hotspot per location (the deepest).
    const same = hotspots.find((h) => toM(h, spot!) < 200);
    if (same) {
      if (spot.depthCm > same.depthCm) Object.assign(same, spot);
    } else if (spot.depthCm >= WET_CM || (spot.label && spot.depthCm >= 5)) hotspots.push(spot);
  }
  hotspots.sort((a, b) => b.depthCm - a.depthCm);
  const maxDepthCm = hotspots[0]?.depthCm ?? 0;
  const penalty = hotspots.reduce(
    (sum, h) => sum + (h.depthCm >= DEEP_CM ? 60 : h.depthCm >= 15 ? 15 : h.depthCm >= WET_CM ? 5 : 1),
    0,
  );
  return {
    routeId: route.id,
    maxDepthCm,
    hotspots: hotspots.slice(0, 12),
    wetKm: Math.round(wetSamples * 0.25 * 10) / 10,
    cost: Math.round((route.minutes + penalty) * 10) / 10,
    impassable: maxDepthCm >= DEEP_CM,
    unknownKm: Math.round(unknownSamples * 0.25 * 10) / 10,
    fullyCovered: unknownSamples === 0,
  };
}

/**
 * Index of the recommended route. Routes whose water is known everywhere
 * come first; a route with unknown stretches is never preferred over one
 * with known conditions just because its unknown parts count as dry.
 */
export function bestRoute(assessments: Assessment[]) {
  let best = 0;
  const better = (a: Assessment, b: Assessment) =>
    a.fullyCovered !== b.fullyCovered ? a.fullyCovered : a.cost < b.cost;
  assessments.forEach((a, i) => {
    if (better(a, assessments[best])) best = i;
  });
  return best;
}

/**
 * Should the driver be offered another route? Yes when the current route has
 * become wet and an alternative is clearly better.
 */
export function shouldReroute(current: Assessment, alternative: Assessment) {
  if (alternative.routeId === current.routeId) return false;
  // Unknown coverage is not evidence that a route is drier.
  if (!alternative.fullyCovered) return false;
  const saves = current.cost - alternative.cost;
  return (
    (current.impassable && !alternative.impassable) ||
    (current.maxDepthCm >= 15 && alternative.maxDepthCm < current.maxDepthCm - 5 && saves >= 3) ||
    saves >= 10
  );
}

/** Two points on either side of a hotspot, perpendicular to the route direction. */
export function detourPoints(spot: LatLng, coords: [number, number][], offsetKm = 1.2): LatLng[] {
  const { index } = distanceToRoute(spot, coords);
  const a = coords[Math.max(0, index - 3)],
    b = coords[Math.min(coords.length - 1, index + 3)];
  const kx = Math.cos((spot.lat * Math.PI) / 180);
  let dx = (b[1] - a[1]) * kx,
    dy = b[0] - a[0];
  const len = Math.hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;
  const deg = offsetKm / 111;
  return [
    { lat: spot.lat + dx * deg, lng: spot.lng - (dy * deg) / kx },
    { lat: spot.lat - dx * deg, lng: spot.lng + (dy * deg) / kx },
  ];
}

/** Drops routes that are near-copies of an earlier one. */
export function dedupeRoutes(routes: RouteCandidate[]) {
  const out: RouteCandidate[] = [];
  for (const r of routes)
    if (!out.some((o) => Math.abs(o.km - r.km) / Math.max(o.km, 0.1) < 0.02 && Math.abs(o.minutes - r.minutes) < 1)) out.push(r);
  return out;
}

// ---------- OSRM ----------
const turnWords: Record<string, string> = {
  left: "Turn left",
  right: "Turn right",
  "slight left": "Keep left",
  "slight right": "Keep right",
  "sharp left": "Turn sharp left",
  "sharp right": "Turn sharp right",
  straight: "Continue straight",
  uturn: "Make a U-turn",
};

/** Short English instruction for an OSRM step (translated with tx() in the UI). */
export function stepInstruction(type: string, modifier?: string) {
  if (type === "depart") return "Start";
  if (type === "arrive") return "Arrive at destination";
  if (type === "roundabout" || type === "rotary") return "Take the roundabout";
  if (type === "merge") return "Merge";
  if (type === "fork") return modifier?.includes("left") ? "Keep left" : "Keep right";
  return turnWords[modifier ?? "straight"] ?? "Continue";
}

export function parseOsrmRoutes(body: unknown, idPrefix = "r", via?: LatLng): RouteCandidate[] {
  const b = body as { code?: string; routes?: unknown[] } | null;
  if (!b || b.code !== "Ok" || !Array.isArray(b.routes)) return [];
  const out: RouteCandidate[] = [];
  b.routes.forEach((raw, i) => {
    const r = raw as {
      distance?: number;
      duration?: number;
      geometry?: { coordinates?: unknown };
      legs?: { steps?: { distance?: number; name?: string; maneuver?: { type?: string; modifier?: string; location?: [number, number] } }[] }[];
    };
    const coordsRaw = r.geometry?.coordinates;
    if (!Array.isArray(coordsRaw) || coordsRaw.length < 2 || typeof r.distance !== "number" || typeof r.duration !== "number") return;
    const coords: [number, number][] = [];
    for (const c of coordsRaw) {
      if (!Array.isArray(c) || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) return;
      coords.push([c[1], c[0]]);
    }
    const steps: Step[] = [];
    for (const leg of r.legs ?? [])
      for (const s of leg.steps ?? []) {
        const loc = s.maneuver?.location;
        if (!Array.isArray(loc)) continue;
        const type = s.maneuver?.type ?? "";
        if (type === "arrive" && leg !== r.legs![r.legs!.length - 1]) continue; // via point
        steps.push({
          instruction: stepInstruction(type, s.maneuver?.modifier),
          name: typeof s.name === "string" ? s.name.slice(0, 80) : "",
          distanceM: Math.round(s.distance ?? 0),
          location: { lat: loc[1], lng: loc[0] },
        });
      }
    out.push({ id: `${idPrefix}${i}`, coords, km: r.distance / 1000, minutes: r.duration / 60, steps, via });
  });
  return out;
}

export async function fetchRoutes(points: LatLng[], { alternatives = false, idPrefix = "r", signal }: { alternatives?: boolean; idPrefix?: string; signal?: AbortSignal } = {}) {
  const path = points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(";");
  const url = `${OSRM_BASE}/route/v1/driving/${path}?overview=full&geometries=geojson&steps=true${alternatives && points.length === 2 ? "&alternatives=3" : ""}`;
  const res = await fetch(url, { signal: signal ?? AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Routing unavailable (${res.status})`);
  return parseOsrmRoutes(await res.json(), idPrefix, points.length === 3 ? points[1] : undefined);
}

// ---------- Places ----------
export type Place = LatLng & { name: string; detail?: string };
// Bengaluru bounding box for search.
export const BLR_VIEWBOX = "77.35,13.20,77.90,12.75";

export function parseNominatim(body: unknown): Place[] {
  if (!Array.isArray(body)) return [];
  return body
    .map((x): Place | null => {
      const v = x as { lat?: string; lon?: string; name?: string; display_name?: string };
      const lat = Number(v.lat),
        lng = Number(v.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      const display = typeof v.display_name === "string" ? v.display_name : "";
      return { lat, lng, name: (v.name || display.split(",")[0] || "").slice(0, 80), detail: display.split(",").slice(1, 3).join(",").trim().slice(0, 100) };
    })
    .filter((p): p is Place => !!p && !!p.name);
}

/** OpenStreetMap place search within Bengaluru (Nominatim; max ~1 request/second). */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({ q: query, format: "jsonv2", limit: "6", viewbox: BLR_VIEWBOX, bounded: "1", countrycodes: "in" });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("Place search unavailable");
  return parseNominatim(await res.json());
}
