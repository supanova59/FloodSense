// One list of Bengaluru areas shared by every page. The scenario model in
// lib/demo.ts covers six sample locations; the neighbourhood service covers
// the areas seeded in the backend. Some areas are covered by both.
import { ZONES } from "./demo";

export type AreaInfo = {
  id: string;
  name: string;
  /** Covered by the illustrative risk model (scores, routes, operations). */
  simulation: boolean;
  /** Covered by the neighbourhood service (street conditions, observations). */
  live: boolean;
};

export const LIVE_AREAS = [
  { id: "bellandur", name: "Bellandur" },
  { id: "hsr-layout", name: "HSR Layout" },
  { id: "whitefield", name: "Whitefield" },
  { id: "koramangala", name: "Koramangala" },
  { id: "silk-board", name: "Silk Board & BTM" },
] as const;

const liveIds = new Set<string>(LIVE_AREAS.map((a) => a.id));

export const AREAS: AreaInfo[] = [
  ...ZONES.map((z) => ({
    id: z.id,
    name: z.name,
    simulation: true,
    live: liveIds.has(z.id),
  })),
  ...LIVE_AREAS.filter((a) => !ZONES.some((z) => z.id === a.id)).map((a) => ({
    id: a.id,
    name: a.name,
    simulation: false,
    live: true,
  })),
].sort((a, b) => a.name.localeCompare(b.name));

export const getArea = (id: string) => AREAS.find((a) => a.id === id);

/** Area used for the city-wide live rainfall reading. */
export const LIVE_RAINFALL_AREA = "bellandur";
