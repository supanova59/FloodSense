// Turns neighbourhood-service data into Live inputs for the risk model:
// each model location takes the rainfall reading of its nearest service
// area, and approved reports count as observations where the service area
// is also a model location.
import { ZONES, type Report, type Zone } from "./demo";

export type LiveArea = { slug: string; name: string; lat: number; lng: number };
export type LiveAreaData = {
  area: LiveArea;
  rainfall: number | null;
  source: string;
  observedAt: string | null;
  reports: {
    id: string;
    streetName: string;
    reportType?: string;
    reportedWaterDepthCm: number;
    description: string;
    createdAt: string;
  }[];
};
export type ZoneRain = {
  rainfall: number | null;
  from: string;
  km: number;
  source: string;
  observedAt: string | null;
};

export function distanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad,
    dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Nearest service area with a usable rainfall reading for every model location. */
export function zoneRainfall(
  data: LiveAreaData[],
  zones: Zone[] = ZONES,
): Record<string, ZoneRain> {
  const usable = data.filter((d) => d.rainfall !== null);
  return Object.fromEntries(
    zones.map((z) => {
      const best = usable
        .map((d) => ({ d, km: distanceKm(z, d.area) }))
        .sort((a, b) => a.km - b.km)[0];
      return [
        z.id,
        best
          ? {
              rainfall: best.d.rainfall,
              from: best.d.area.name,
              km: best.km,
              source: best.d.source,
              observedAt: best.d.observedAt,
            }
          : { rainfall: null, from: "", km: 0, source: "", observedAt: null },
      ];
    }),
  );
}

/** Approved service reports for areas that are also model locations. */
export function confirmedReports(data: LiveAreaData[]): Report[] {
  return data.flatMap((d) =>
    ZONES.some((z) => z.id === d.area.slug)
      ? d.reports.map((r) => ({
          id: `confirmed-${r.id}`,
          zone: d.area.slug,
          cm: r.reportedWaterDepthCm,
          blocked: r.reportType === "DRAIN_BLOCKAGE",
          note: `${r.streetName}: ${r.description}`,
          minutes: null,
          timestamp: Date.parse(r.createdAt) || undefined,
          source: "confirmed" as const,
        }))
      : [],
  );
}

/** True when a weather source is a demo or synthetic value rather than a provider reading. */
export const isSampleSource = (source: string) =>
  /synthetic|sample|demo|scenario/i.test(source);
