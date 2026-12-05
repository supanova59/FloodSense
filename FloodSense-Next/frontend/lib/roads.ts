// Road geometry between route stops from the public OSRM demo server
// (OpenStreetMap data). Only the demo locations' coordinates are sent.
// Flood avoidance still happens at the level of the six demo locations;
// OSRM just draws the drivable roads between the chosen stops.
export type RoadRoute = {
  /** [lat, lng] pairs along the road. */
  coords: [number, number][];
  km: number;
  minutes: number;
};

export const OSRM_BASE = "https://router.project-osrm.org";

export function parseOsrm(body: unknown): RoadRoute | null {
  if (!body || typeof body !== "object") return null;
  const b = body as {
    code?: string;
    routes?: {
      distance?: number;
      duration?: number;
      geometry?: { coordinates?: unknown };
    }[];
  };
  const route = b.code === "Ok" ? b.routes?.[0] : undefined;
  const raw = route?.geometry?.coordinates;
  if (
    !route ||
    !Array.isArray(raw) ||
    raw.length < 2 ||
    typeof route.distance !== "number" ||
    typeof route.duration !== "number"
  )
    return null;
  const coords: [number, number][] = [];
  for (const p of raw) {
    if (
      !Array.isArray(p) ||
      typeof p[0] !== "number" ||
      typeof p[1] !== "number" ||
      !Number.isFinite(p[0]) ||
      !Number.isFinite(p[1])
    )
      return null;
    coords.push([p[1], p[0]]);
  }
  return {
    coords,
    km: route.distance / 1000,
    minutes: route.duration / 60,
  };
}

const cache = new Map<string, Promise<RoadRoute | null>>();

export function roadRoute(
  points: { lat: number; lng: number }[],
): Promise<RoadRoute | null> {
  if (points.length < 2) return Promise.resolve(null);
  const key = points
    .map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`)
    .join(";");
  let pending = cache.get(key);
  if (!pending) {
    pending = fetch(
      `${OSRM_BASE}/route/v1/driving/${key}?overview=full&geometries=geojson`,
      { signal: AbortSignal.timeout(8000) },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then(parseOsrm)
      .catch(() => null);
    pending.then((r) => r || cache.delete(key));
    cache.set(key, pending);
  }
  return pending;
}
