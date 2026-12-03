const axios = require("axios");
const cache = new Map();
const inflight = new Map();

// Realistic fallback profiles for Bengaluru neighborhoods when OPENWEATHER_API_KEY is not configured
const FALLBACK_WEATHER = {
  bellandur: {
    tempC: 23.4,
    humidity: 88,
    rainfallMmPerHr: 18.5,
    condition: "Heavy Rain",
    windKmph: 16,
  },
  "hsr-layout": {
    tempC: 24.1,
    humidity: 82,
    rainfallMmPerHr: 9.2,
    condition: "Moderate Rain",
    windKmph: 12,
  },
  whitefield: {
    tempC: 23.8,
    humidity: 85,
    rainfallMmPerHr: 14.0,
    condition: "Rain Showers",
    windKmph: 14,
  },
  koramangala: {
    tempC: 24.5,
    humidity: 79,
    rainfallMmPerHr: 6.4,
    condition: "Light Rain",
    windKmph: 11,
  },
  "silk-board": {
    tempC: 23.6,
    humidity: 87,
    rainfallMmPerHr: 16.8,
    condition: "Heavy Drizzle",
    windKmph: 15,
  },
};

async function fetchAreaWeather(area) {
  const apiKey = process.env.OPENWEATHER_API_KEY;

  if (apiKey && apiKey.trim() !== "") {
    try {
      const url = `https://api.openweathermap.org/data/2.5/weather?lat=${area.coordinates.lat}&lon=${area.coordinates.lng}&units=metric&appid=${apiKey}`;
      const { data } = await axios.get(url, { timeout: 5000 });
      if (![data.main?.temp, data.main?.feels_like, data.main?.humidity, data.dt].every(Number.isFinite))
        throw new Error("Invalid weather response");

      const rainfallMmPerHr =
        (data.rain &&
          (data.rain["1h"] ?? (data.rain["3h"] ? data.rain["3h"] / 3 : 0))) ??
        0;
      if (!Number.isFinite(rainfallMmPerHr) || rainfallMmPerHr < 0)
        throw new Error("Invalid rainfall response");

      return {
        areaSlug: area.slug,
        areaName: area.name,
        source: "OpenWeatherMap Live",
        tempC: Math.round(data.main.temp * 10) / 10,
        feelsLikeC: Math.round(data.main.feels_like * 10) / 10,
        humidity: data.main.humidity,
        rainfallMmPerHr: Number(rainfallMmPerHr.toFixed(1)),
        condition: data.weather?.[0]?.main || "Clouds",
        description: data.weather?.[0]?.description || "overcast clouds",
        windKmph: Number.isFinite(data.wind?.speed) ? Math.round(data.wind.speed * 3.6) : null,
        observedAt: new Date(data.dt * 1000).toISOString(),
      };
    } catch (err) {
      console.warn("[WeatherService] Weather provider unavailable");
    }
  }

  if (process.env.DATA_MODE !== "synthetic")
    return {
      areaSlug: area.slug,
      source: "unavailable",
      rainfallMmPerHr: null,
      tempC: null,
      condition: "Weather unavailable",
      observedAt: null,
    };
  const base = FALLBACK_WEATHER[area.slug] || {
    tempC: 24.0,
    humidity: 80,
    rainfallMmPerHr: 8.0,
    condition: "Moderate Rain",
    windKmph: 12,
  };

  // Add slight live jitter so repeated refreshes feel dynamic
  const jitter = 0; // Repeatable synthetic preview, not sensor telemetry.
  const rain = Math.max(0, Number((base.rainfallMmPerHr + jitter).toFixed(1)));

  return {
    areaSlug: area.slug,
    areaName: area.name,
    source: "Synthetic weather scenario",
    tempC: base.tempC,
    feelsLikeC: Number((base.tempC - 0.5).toFixed(1)),
    humidity: base.humidity,
    rainfallMmPerHr: rain,
    condition:
      rain > 15 ? "Heavy Rain" : rain > 5 ? "Moderate Rain" : "Light Drizzle",
    description:
      rain > 15 ? "intense convective downpour" : "monsoon rain band",
    windKmph: base.windKmph,
    observedAt: new Date().toISOString(),
  };
}

async function getAreaWeather(area) {
  const key = `${area.slug}:${area.coordinates.lat}:${area.coordinates.lng}:${process.env.DATA_MODE}:${Boolean(process.env.OPENWEATHER_API_KEY)}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  if (inflight.has(key)) return inflight.get(key);
  const request = fetchAreaWeather(area).then((value) => {
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    cache.set(key, { value, expires: Date.now() + (value.source === "OpenWeatherMap Live" ? 300000 : 30000) });
    return value;
  }).finally(() => inflight.delete(key));
  inflight.set(key, request);
  return request;
}
module.exports = { getAreaWeather };
