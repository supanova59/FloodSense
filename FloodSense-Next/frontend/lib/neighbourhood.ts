// Bundled neighbourhood reference data so "My neighbourhood" works even when the
// street backend is asleep or not connected. Street and area names match the
// backend seed (backend-streets/src/seed/seedBengaluru.js) so slugs line up.
// Nothing here is a current observation: live conditions come from Open-Meteo
// weather and moderated community reports.

import type { BbmpLayerId, BbmpPoint } from "./bbmp";

export type NeighbourhoodStreet = {
  name: string;
  landmark: string;
  streetType: string;
  lat?: number;
  lng?: number;
};

export type NeighbourhoodArea = {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  pincode: string;
  formerBbmpZone?: string;
  waterBodies: string;
  /** Matching location id in the city overview (lib/demo.ts ZONES), if any. */
  overviewZone?: string;
  streets: NeighbourhoodStreet[];
};

export const NEIGHBOURHOODS: NeighbourhoodArea[] = [
  {
    slug: "bellandur",
    name: "Bellandur",
    lat: 12.9259,
    lng: 77.6762,
    pincode: "560103",
    formerBbmpZone: "Mahadevapura",
    waterBodies: "Bellandur Lake valley",
    overviewZone: "bellandur",
    streets: [
      {
        name: "Outer Ring Road — Ecospace Service Road",
        landmark: "RMZ Ecospace / Intel Gate 2",
        streetType: "Service Road",
        lat: 12.9275,
        lng: 77.6805,
      },
      {
        name: "Bellandur Kodi — Yamalur Main Road",
        landmark: "Bellandur Lake Weir / Kodi Junction",
        streetType: "Arterial Road",
        lat: 12.9331,
        lng: 77.6694,
      },
      {
        name: "Green Glen Layout Main Road",
        landmark: "Sobha Quartz / Centro Mall",
        streetType: "Residential Main",
        lat: 12.9221,
        lng: 77.6728,
      },
    ],
  },
  {
    slug: "hsr-layout",
    name: "HSR Layout",
    lat: 12.9121,
    lng: 77.6446,
    pincode: "560102",
    formerBbmpZone: "Bommanahalli",
    waterBodies: "Agara Lake basin",
    streets: [
      {
        name: "27th Main Road (Sector 1 & 2)",
        landmark: "NIFT Junction / Somasundarapalya Stretch",
        streetType: "Arterial Road",
      },
      {
        name: "14th Main Road — Agara Lake Flyover Base",
        landmark: "Agara Lake Park Entrance",
        streetType: "Junction",
      },
      {
        name: "19th Main Road (Sector 3)",
        landmark: "BDA Complex / HSR Club",
        streetType: "Residential Main",
      },
    ],
  },
  {
    slug: "whitefield",
    name: "Whitefield",
    lat: 12.9698,
    lng: 77.75,
    pincode: "560066",
    formerBbmpZone: "Mahadevapura",
    waterBodies: "Varthur and Nallurhalli lakes",
    overviewZone: "whitefield",
    streets: [
      {
        name: "ITPL Main Road — Hoodi & Graphite India Signal",
        landmark: "Graphite India Junction",
        streetType: "Junction",
      },
      {
        name: "Panathur Railway Underpass (RUB)",
        landmark: "Panathur S-Cross / Balagere Road",
        streetType: "Underpass",
      },
      {
        name: "Varthur Main Road — Hope Farm Junction",
        landmark: "Hope Farm Signal / Channasandra",
        streetType: "Arterial Road",
      },
    ],
  },
  {
    slug: "koramangala",
    name: "Koramangala",
    lat: 12.9352,
    lng: 77.6245,
    pincode: "560034",
    formerBbmpZone: "South",
    waterBodies: "Ejipura / Mestripalya stormwater drain",
    streets: [
      {
        name: "80 Feet Road — Sony World Signal",
        landmark: "Sony World Junction / Ejipura",
        streetType: "Junction",
      },
      {
        name: "4th Block — ST Bed Layout Main Road",
        landmark: "Mestripalya Lake Edge",
        streetType: "Residential Main",
      },
    ],
  },
  {
    slug: "silk-board",
    name: "Silk Board & BTM",
    lat: 12.9177,
    lng: 77.6238,
    pincode: "560068",
    formerBbmpZone: "Bommanahalli",
    waterBodies: "Madiwala Lake overflow channel",
    streets: [
      {
        name: "Central Silk Board Junction — Hosur Road Loop",
        landmark: "Roopena Agrahara / Madiwala Market",
        streetType: "Junction",
      },
    ],
  },
  {
    slug: "hebbal",
    name: "Hebbal",
    lat: 13.0358,
    lng: 77.597,
    pincode: "560024",
    waterBodies: "Hebbal Lake",
    overviewZone: "hebbal",
    streets: [
      {
        name: "Hebbal Flyover — Bellary Road (NH 44)",
        landmark: "Hebbal Flyover loops",
        streetType: "Junction",
      },
      {
        name: "Outer Ring Road — Hebbal to Nagawara",
        landmark: "Manyata Tech Park approach",
        streetType: "Arterial Road",
      },
    ],
  },
  {
    slug: "kr-puram",
    name: "KR Puram",
    lat: 13.0077,
    lng: 77.6957,
    pincode: "560036",
    formerBbmpZone: "Mahadevapura",
    waterBodies: "Vengaiahnakere and KR Puram lakes",
    overviewZone: "krp",
    streets: [
      {
        name: "Old Madras Road — KR Puram Hanging Bridge",
        landmark: "Tin Factory / KR Puram cable bridge",
        streetType: "Junction",
      },
      {
        name: "KR Puram Railway Station Road",
        landmark: "KR Puram Station",
        streetType: "Arterial Road",
      },
    ],
  },
  {
    slug: "marathahalli",
    name: "Marathahalli",
    lat: 12.9592,
    lng: 77.6974,
    pincode: "560037",
    formerBbmpZone: "Mahadevapura",
    waterBodies: "Kundalahalli and Munnekolala lakes",
    overviewZone: "marathahalli",
    streets: [
      {
        name: "Outer Ring Road — Marathahalli Bridge",
        landmark: "Marathahalli Bridge",
        streetType: "Junction",
      },
      {
        name: "Marathahalli–Varthur Road",
        landmark: "Kundalahalli Gate",
        streetType: "Arterial Road",
      },
    ],
  },
  {
    slug: "varthur",
    name: "Varthur",
    lat: 12.9387,
    lng: 77.7417,
    pincode: "560087",
    formerBbmpZone: "Mahadevapura",
    waterBodies: "Varthur Lake",
    overviewZone: "varthur",
    streets: [
      {
        name: "Varthur Main Road — Varthur Kodi",
        landmark: "Varthur Lake outlet",
        streetType: "Arterial Road",
      },
      {
        name: "Gunjur Road",
        landmark: "Gunjur / Varthur junction",
        streetType: "Residential Main",
      },
    ],
  },
];

export const getNeighbourhood = (slug: string) =>
  NEIGHBOURHOODS.find((a) => a.slug === slug);

export type Helpline = {
  label: string;
  number: string;
  dial: string;
  note: string;
};

// Civic numbers as publicised for Bengaluru rains (BBMP has been transitioning
// to the Greater Bengaluru Authority; 1533 remains the published rain helpline).
export const HELPLINES: Helpline[] = [
  {
    label: "Emergency (police · fire · ambulance)",
    number: "112",
    dial: "112",
    note: "Life-threatening situations",
  },
  {
    label: "Civic rain helpline (GBA / BBMP)",
    number: "1533",
    dial: "1533",
    note: "Waterlogging, tree falls, flooding · 24×7",
  },
  {
    label: "BBMP control room",
    number: "080-2266 0000",
    dial: "+918022660000",
    note: "24×7",
  },
  {
    label: "BBMP WhatsApp",
    number: "94806 85700",
    dial: "+919480685700",
    note: "Send photos and location",
  },
  {
    label: "Fire & emergency services",
    number: "101",
    dial: "101",
    note: "Rescue from flooded buildings",
  },
  {
    label: "Ambulance",
    number: "108",
    dial: "108",
    note: "Medical emergencies",
  },
  {
    label: "BESCOM (electricity)",
    number: "1912",
    dial: "1912",
    note: "Fallen lines, live wires in water",
  },
  {
    label: "BWSSB (water & sewage)",
    number: "1916",
    dial: "1916",
    note: "Overflowing manholes",
  },
];

export const SAFETY_TIPS: Record<"calm" | "rain" | "flood", string[]> = {
  calm: [
    "Check that drains and gutters near your home are clear before the next rain.",
    "Save the helplines below and share them with neighbours.",
    "Keep phones charged and important documents in a waterproof bag.",
  ],
  rain: [
    "Avoid underpasses, lake-side roads and basement parking while it rains.",
    "Drive slowly: potholes and open drains hide under standing water.",
    "Report blocked drains or waterlogging to 1533 with the exact location.",
  ],
  flood: [
    "Do not walk or drive through moving water: 15 cm can knock you over, 30 cm can float a car.",
    "Switch off electricity at the mains if water is entering your home.",
    "Stay away from electric poles and fallen wires; report them to BESCOM 1912.",
    "Move to a higher floor and call 112 if you are trapped.",
  ],
};

/** Great-circle distance in km. */
export function distanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat),
    dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export type NearbyPoint = BbmpPoint & { layer: BbmpLayerId; km: number };

/** BBMP reference points within `radiusKm` of a centre, nearest first. */
export function nearbyBbmpPoints(
  centre: { lat: number; lng: number },
  layers: Partial<Record<BbmpLayerId, BbmpPoint[]>>,
  radiusKm = 2.5,
): NearbyPoint[] {
  const out: NearbyPoint[] = [];
  for (const [layer, points] of Object.entries(layers) as [
    BbmpLayerId,
    BbmpPoint[],
  ][])
    for (const p of points ?? []) {
      const km = distanceKm(centre, p);
      if (km <= radiusKm)
        out.push({ ...p, layer, km: Math.round(km * 10) / 10 });
    }
  return out.sort((a, b) => a.km - b.km);
}

/** A plain-language street outlook from the area's weather level and the street type. */
export function streetOutlook(streetType: string, alertRank: number | null) {
  if (alertRank === null)
    return { tone: "watch" as const, text: "Weather unavailable; street condition unknown" };
  const exposed = /underpass|junction|service road/i.test(streetType);
  if (alertRank >= 3)
    return exposed
      ? {
          tone: "high" as const,
          text: "Heavy rain advisory; street condition unverified",
        }
      : { tone: "watch" as const, text: "Waterlogging possible" };
  if (alertRank === 2)
    return exposed
      ? {
          tone: "watch" as const,
          text: "Waterlogging possible at dips and junctions",
        }
      : { tone: "low" as const, text: "Expect slow traffic" };
  if (alertRank === 1)
    return { tone: "low" as const, text: "Rain advisory; flooding cannot be ruled out" };
  return { tone: "low" as const, text: "No weather alert; street condition unverified" };
}

/** Guess a road type from its name when the neighbourhood service does not send one. */
export function inferStreetType(name: string, landmark = "") {
  const text = `${name} ${landmark}`;
  if (/underpass|\bRUB\b|subway/i.test(text)) return "Underpass";
  if (/junction|signal|circle|flyover|loop|bridge/i.test(text)) return "Junction";
  if (/service road/i.test(text)) return "Service Road";
  if (/main road|ring road|highway|\bNH ?\d/i.test(text)) return "Arterial Road";
  return "Road";
}

/** Road type for a street: the bundled reference data first, then the name. */
export function streetTypeFor(areaSlug: string, name: string, landmark = "") {
  return (
    getNeighbourhood(areaSlug)?.streets.find((s) => s.name === name)?.streetType ??
    inferStreetType(name, landmark)
  );
}
