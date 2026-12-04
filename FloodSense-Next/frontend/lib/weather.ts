// Live weather from Open-Meteo (https://open-meteo.com): free, no API key,
// CORS-enabled, so it runs directly in the browser on Netlify.
// Values are numerical weather-model estimates for each coordinate, not rain-gauge readings.

export type WeatherPoint = { id: string; lat: number; lng: number };

export type LocationWeather = {
  id: string;
  observedAt: number; // ms epoch of the "current" block
  tempC: number;
  feelsLikeC: number;
  humidity: number;
  windKmph: number;
  gustKmph: number | null;
  cloudCover: number | null;
  weatherCode: number;
  condition: string;
  isDay: boolean;
  /** Best estimate of the current rainfall rate in mm/hr. */
  rateMmHr: number;
  /** Total rainfall over the past 3 hours (mm). */
  past3hMm: number;
  /** Total rainfall over the past 24 hours (mm). */
  past24hMm: number;
  /** Forecast total for the next 6 hours (mm). */
  next6hMm: number;
  /** Highest hourly forecast in the next 3 hours (mm/hr). */
  next3hPeakMmHr: number;
  /** Highest precipitation probability in the next 6 hours (%). */
  next6hProbability: number | null;
  /** Hourly forecast for the next 6 hours. */
  hourly: { time: number; mm: number; probability: number | null }[];
};

export type AlertLevel = "none" | "advisory" | "watch" | "warning" | "severe";
export const ALERT_RANK: Record<AlertLevel, number> = {
  none: 0,
  advisory: 1,
  watch: 2,
  warning: 3,
  severe: 4,
};
export const ALERT_LABEL: Record<AlertLevel, string> = {
  none: "No alert",
  advisory: "Rain advisory",
  watch: "Flood watch",
  warning: "Flood warning",
  severe: "Severe flood warning",
};

export type WeatherAlert = {
  id: string;
  level: AlertLevel;
  title: string;
  reasons: string[];
  advice: string;
};

const CURRENT = [
  "temperature_2m",
  "apparent_temperature",
  "relative_humidity_2m",
  "precipitation",
  "rain",
  "showers",
  "weather_code",
  "cloud_cover",
  "wind_speed_10m",
  "wind_gusts_10m",
  "is_day",
];
const HOURLY = ["precipitation", "precipitation_probability"];

export function buildWeatherUrl(points: WeatherPoint[]) {
  if (!points.length) throw new Error("No locations to fetch weather for.");
  const params = new URLSearchParams({
    latitude: points.map((p) => p.lat.toFixed(4)).join(","),
    longitude: points.map((p) => p.lng.toFixed(4)).join(","),
    current: CURRENT.join(","),
    hourly: HOURLY.join(","),
    past_hours: "24",
    forecast_hours: "9",
    timezone: "Asia/Kolkata",
    timeformat: "unixtime",
    wind_speed_unit: "kmh",
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

const WMO: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Dense drizzle",
  56: "Freezing drizzle",
  57: "Freezing drizzle",
  61: "Light rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Freezing rain",
  67: "Freezing rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Light rain showers",
  81: "Rain showers",
  82: "Violent rain showers",
  85: "Snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with hail",
  99: "Severe thunderstorm with hail",
};
export const describeWeatherCode = (code: number) => WMO[code] ?? "Unknown";
export const isThunderstorm = (code: number) => code >= 95 && code <= 99;

const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const round1 = (n: number) => Math.round(n * 10) / 10;

type RawLocation = {
  current?: Record<string, unknown>;
  hourly?: {
    time?: unknown;
    precipitation?: unknown;
    precipitation_probability?: unknown;
  };
};

/** Parse one Open-Meteo location block. `now` is ms epoch. */
export function parseLocation(
  id: string,
  raw: RawLocation,
  now = Date.now(),
): LocationWeather {
  const c = raw?.current;
  const h = raw?.hourly;
  if (!c || !h || !Array.isArray(h.time) || !Array.isArray(h.precipitation))
    throw new Error("Weather response is missing expected fields.");
  const temp = num(c.temperature_2m),
    time = num(c.time),
    code = num(c.weather_code);
  if (temp === null || time === null || code === null)
    throw new Error("Weather response has invalid current conditions.");
  const times = h.time.map((t) => (num(t) ?? NaN) * 1000);
  const mm = (h.precipitation as unknown[]).map((v) => {
    const value = num(v);
    if (value === null || value < 0)
      throw new Error("Weather response has missing rainfall data.");
    return value;
  });
  if (times.length !== mm.length || times.some((t) => !Number.isFinite(t)))
    throw new Error("Weather response has invalid hourly data.");
  const prob = Array.isArray(h.precipitation_probability)
    ? (h.precipitation_probability as unknown[]).map(num)
    : times.map(() => null);
  // Open-Meteo hourly precipitation at time T is the total over the preceding hour (T-1h..T).
  // Use only completed hours for past totals; future hours belong to the outlook.
  const next = times.findIndex((t) => t > now);
  const cur = next === -1 ? times.length - 1 : next - 1;
  if (cur < 23 || times.length < cur + 7)
    throw new Error("Weather response has incomplete rainfall windows.");
  const sum = (from: number, to: number) =>
    mm.slice(Math.max(0, from), Math.max(0, to)).reduce((a, b) => a + b, 0);
  const past24 = sum(cur - 23, cur + 1);
  const past3 = sum(cur - 2, cur + 1);
  const ahead = mm.slice(cur + 1, cur + 7);
  const aheadProb = prob
    .slice(cur + 1, cur + 7)
    .filter((p): p is number => p !== null);
  // Current-block precipitation is the preceding 15 minutes; x4 gives an hourly rate.
  const quarter = num(c.precipitation);
  if (quarter === null || quarter < 0)
    throw new Error("Weather response has missing current rainfall.");
  const interval = num(c.interval) ?? 900;
  if (interval <= 0) throw new Error("Invalid weather interval.");
  const rate = quarter * 3600 / interval;
  const gust = num(c.wind_gusts_10m);
  return {
    id,
    observedAt: time * 1000,
    tempC: round1(temp),
    feelsLikeC: round1(num(c.apparent_temperature) ?? temp),
    humidity: Math.round(num(c.relative_humidity_2m) ?? 0),
    windKmph: Math.round(num(c.wind_speed_10m) ?? 0),
    gustKmph: gust === null ? null : Math.round(gust),
    cloudCover: num(c.cloud_cover),
    weatherCode: code,
    condition: describeWeatherCode(code),
    isDay: num(c.is_day) === 1,
    rateMmHr: round1(rate),
    past3hMm: round1(past3),
    past24hMm: round1(past24),
    next6hMm: round1(ahead.reduce((a, b) => a + b, 0)),
    next3hPeakMmHr: round1(Math.max(0, ...ahead.slice(0, 3))),
    next6hProbability: aheadProb.length ? Math.max(...aheadProb) : null,
    hourly: ahead.map((v, i) => ({
      time: times[cur + 1 + i],
      mm: round1(v),
      probability: prob[cur + 1 + i] ?? null,
    })),
  };
}

export function parseWeatherResponse(
  points: WeatherPoint[],
  body: unknown,
  now = Date.now(),
): Record<string, LocationWeather> {
  if (body && typeof body === "object" && (body as { error?: unknown }).error)
    throw new Error(
      `Weather provider error: ${String((body as { reason?: unknown }).reason ?? "unknown")}`,
    );
  const list = Array.isArray(body) ? body : [body];
  if (list.length !== points.length)
    throw new Error("Weather response did not match the requested locations.");
  return Object.fromEntries(
    points.map((p, i) => [
      p.id,
      parseLocation(p.id, list[i] as RawLocation, now),
    ]),
  );
}

export async function fetchWeather(
  points: WeatherPoint[],
  signal?: AbortSignal,
  request: typeof fetch = fetch,
) {
  const res = await request(buildWeatherUrl(points), {
    signal,
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Weather service unavailable (${res.status}).`);
  return parseWeatherResponse(points, await res.json());
}

/**
 * FloodSense alert thresholds. Daily totals follow IMD rainfall categories
 * (moderate 15.6–64.4 mm, heavy 64.5–115.5 mm, very heavy ≥115.6 mm per 24 h).
 * Hourly intensities reflect that Bengaluru streets waterlog quickly under
 * short, intense bursts. These are prototype rules, not official warnings.
 */
export function classifyWeather(w: LocationWeather): {
  level: AlertLevel;
  reasons: string[];
} {
  const intensity = Math.max(w.rateMmHr, w.next3hPeakMmHr);
  const outlook24 = w.past24hMm;
  const reasons: string[] = [];
  let level: AlertLevel = "none";
  const raise = (to: AlertLevel, why: string) => {
    if (ALERT_RANK[to] > ALERT_RANK[level]) level = to;
    reasons.push(why);
  };
  if (intensity >= 30)
    raise("severe", `Very intense rain: ${intensity.toFixed(1)} mm/hr`);
  else if (intensity >= 15)
    raise("warning", `Heavy rain: ${intensity.toFixed(1)} mm/hr`);
  else if (intensity >= 7.5)
    raise("watch", `Moderate-to-heavy rain: ${intensity.toFixed(1)} mm/hr`);
  else if (intensity >= 2.5)
    raise("advisory", `Rain: ${intensity.toFixed(1)} mm/hr`);
  if (outlook24 >= 115.6)
    raise("severe", `Very heavy 24-hour total: ${outlook24.toFixed(0)} mm`);
  else if (outlook24 >= 64.5)
    raise("warning", `Heavy 24-hour total: ${outlook24.toFixed(0)} mm`);
  else if (outlook24 >= 35)
    raise("watch", `Large 24-hour total: ${outlook24.toFixed(0)} mm`);
  else if (outlook24 >= 15.6)
    raise("advisory", `Moderate 24-hour total: ${outlook24.toFixed(0)} mm`);
  if (w.next6hMm >= 20)
    raise("watch", `${w.next6hMm.toFixed(0)} mm forecast in the next 6 hours`);
  if (isThunderstorm(w.weatherCode)) raise("watch", w.condition);
  if (w.gustKmph !== null && w.gustKmph >= 60)
    raise("watch", `Strong gusts up to ${w.gustKmph} km/h (tree-fall risk)`);
  return { level, reasons };
}

const ADVICE: Record<AlertLevel, string> = {
  none: "No rain-related action needed.",
  advisory: "Carry rain gear and expect slow traffic near low-lying junctions.",
  watch:
    "Avoid underpasses and lake-side roads. Keep drains near your home clear and check before travelling.",
  warning:
    "Avoid non-essential travel. Move vehicles and valuables off basement and ground level. Call BBMP 1533 for waterlogging.",
  severe:
    "Stay indoors and away from flooded roads and open drains. Do not drive through water. Call 112 in an emergency.",
};

export function buildAlert(
  w: LocationWeather,
  placeName: string,
  lowLying = false,
): WeatherAlert {
  const { level, reasons } = classifyWeather(w);
  return {
    id: w.id,
    level,
    title: `${ALERT_LABEL[level]} · ${placeName}`,
    reasons:
      lowLying && ALERT_RANK[level] >= ALERT_RANK.watch
        ? [...reasons, "Low-lying, flood-prone location"]
        : reasons,
    advice: ADVICE[level],
  };
}

/** Rainfall inputs for the risk model at `minute` ahead (0–60), interpolated from the hourly forecast. */
export function liveRainAt(w: LocationWeather, minute: number) {
  const m = Math.max(0, Math.min(60, minute));
  const next = w.hourly[0]?.mm ?? w.rateMmHr;
  const rateMmHr = w.rateMmHr + ((next - w.rateMmHr) * m) / 60;
  const accumulatedMm = w.past3hMm + ((w.rateMmHr + rateMmHr) / 2) * (m / 60);
  return { rateMmHr: round1(rateMmHr), accumulatedMm: round1(accumulatedMm) };
}

/** Only notify when a location's level rises, or repeats a warning+ after `repeatMs`. */
export function shouldNotify(
  previous: { level: AlertLevel; at: number } | undefined,
  level: AlertLevel,
  now: number,
  repeatMs = 3 * 3600_000,
) {
  if (ALERT_RANK[level] < ALERT_RANK.watch) return false;
  if (!previous) return true;
  if (ALERT_RANK[level] > ALERT_RANK[previous.level]) return true;
  return (
    ALERT_RANK[level] >= ALERT_RANK.warning && now - previous.at >= repeatMs
  );
}
