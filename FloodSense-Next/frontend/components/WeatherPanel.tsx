"use client";
import {
  CloudRain,
  Droplets,
  RefreshCw,
  Thermometer,
  Umbrella,
  Wind,
} from "lucide-react";
import {
  ALERT_LABEL,
  type LocationWeather,
  type WeatherAlert,
} from "../lib/weather";
import { levelDot, levelStyle } from "./AlertCenter";
import { useT } from "./I18n";

type Place = { id: string; name: string };

const timeLabel = (ms: number, locale = "en-IN") =>
  new Date(ms).toLocaleTimeString(locale, {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });

function Stat({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: typeof CloudRain;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
        <Icon size={14} className="text-blue-600" aria-hidden="true" />
        {label}
      </div>
      <div className="mt-1.5 text-xl font-extrabold leading-tight text-slate-800">
        {value}
      </div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

/** Current conditions + 6-hour rain outlook for one place. */
export function WeatherNow({
  place,
  weather,
  alert,
}: {
  place: string;
  weather: LocationWeather;
  alert?: WeatherAlert;
}) {
  const { t, locale } = useT();
  const peak = Math.max(0.5, ...weather.hourly.map((h) => h.mm));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-extrabold text-slate-800">
            {t(place)} · {t(weather.condition)}
          </p>
          <p className="text-xs text-slate-500">
            {t("Model data for {time} IST", {
              time: timeLabel(weather.observedAt, locale),
            })}
          </p>
        </div>
        {alert && (
          <span
            className={`rounded-full border px-2.5 py-1 text-xs font-bold ${levelStyle[alert.level]}`}
          >
            {t(ALERT_LABEL[alert.level])}
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat
          icon={Thermometer}
          label={t("Temperature")}
          value={`${weather.tempC.toFixed(1)}°C`}
          sub={t("Feels like {temp}°C", {
            temp: weather.feelsLikeC.toFixed(1),
          })}
        />
        <Stat
          icon={CloudRain}
          label={t("Rain now")}
          value={`${weather.rateMmHr.toFixed(1)} mm/hr`}
          sub={t("{mm} mm in past 3 h", { mm: weather.past3hMm.toFixed(1) })}
        />
        <Stat
          icon={Umbrella}
          label={t("Past 24 hours")}
          value={`${weather.past24hMm.toFixed(1)} mm`}
          sub={
            t("Next 6 h: {mm} mm", { mm: weather.next6hMm.toFixed(1) }) +
            (weather.next6hProbability !== null
              ? ` · ${t("{p}% chance", { p: weather.next6hProbability })}`
              : "")
          }
        />
        <Stat
          icon={Wind}
          label={t("Wind · humidity")}
          value={`${weather.windKmph} km/h`}
          sub={
            (weather.gustKmph !== null
              ? `${t("Gusts {kmh} km/h", { kmh: weather.gustKmph })} · `
              : "") + t("{h}% humidity", { h: weather.humidity })
          }
        />
      </div>
      {weather.hourly.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold text-slate-500">
            {t("Rain outlook (mm per hour)")}
          </p>
          <div className="grid grid-cols-6 gap-1.5" role="list">
            {weather.hourly.map((h) => (
              <div
                role="listitem"
                key={h.time}
                className="flex flex-col items-center gap-1 text-xs text-slate-500"
                aria-label={`${timeLabel(h.time, locale)}: ${h.mm} mm${h.probability !== null ? `, ${t("{p}% chance", { p: h.probability })}` : ""}`}
              >
                <div className="flex h-14 w-full items-end rounded-md bg-slate-50">
                  <div
                    className={`w-full rounded-md ${h.mm >= 15 ? "bg-orange-500" : h.mm >= 7.5 ? "bg-amber-400" : "bg-blue-400"}`}
                    style={{ height: `${Math.max(3, (h.mm / peak) * 100)}%` }}
                  />
                </div>
                <b className="text-slate-700">{h.mm.toFixed(1)}</b>
                <span>{timeLabel(h.time, locale).replace(":00", "")}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function WeatherPanel({
  places,
  weather,
  alerts,
  selected,
  onSelect,
  status,
  error,
  updatedAt,
  onRefresh,
}: {
  places: Place[];
  weather: Record<string, LocationWeather>;
  alerts: Record<string, WeatherAlert>;
  selected: string;
  onSelect: (id: string) => void;
  status: "loading" | "ready" | "error";
  error: string;
  updatedAt: number | null;
  onRefresh: () => void;
}) {
  const { t, tx, locale } = useT();
  const current = weather[selected];
  return (
    <section className="panel panel-pad" aria-label={t("Live weather")}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[16px] font-extrabold text-slate-800">
            <span className="relative flex h-2.5 w-2.5">
              {status === "ready" && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              )}
              <span
                className={`relative inline-flex h-2.5 w-2.5 rounded-full ${status === "ready" ? "bg-emerald-500" : status === "loading" ? "bg-slate-300" : "bg-rose-500"}`}
              />
            </span>
            {t("Live weather")}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {status === "loading" && t("Fetching current conditions…")}
            {status === "ready" &&
              t("Open-Meteo model data · refreshes every 10 min") +
                (updatedAt
                  ? ` · ${t("updated {time}", { time: timeLabel(updatedAt, locale) })}`
                  : "")}
            {status === "error" && t("Live weather is unavailable right now.")}
          </p>
        </div>
        <button className="btn-secondary !py-2 text-xs" onClick={onRefresh}>
          <RefreshCw size={14} aria-hidden="true" /> {t("Refresh")}
        </button>
      </div>
      {error && (
        <p
          role="status"
          className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
        >
          {tx(error)}{" "}
          {status === "ready"
            ? t("Showing the last successful update.")
            : t(
                "Live risk scores use the nearest neighbourhood-service reading until weather returns.",
              )}
        </p>
      )}
      {current && (
        <WeatherNow
          place={places.find((p) => p.id === selected)?.name ?? selected}
          weather={current}
          alert={alerts[selected]}
        />
      )}
      {Object.keys(weather).length > 0 && (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-500">
              <tr>
                {[
                  "Location",
                  "Now",
                  "Temp",
                  "Rain now",
                  "24 h",
                  "Next 6 h",
                  "Alert",
                ].map((h) => (
                  <th key={h} className="px-2 py-2 font-semibold">
                    {t(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {places.map((p) => {
                const w = weather[p.id];
                const a = alerts[p.id];
                if (!w) return null;
                return (
                  <tr
                    key={p.id}
                    onClick={() => onSelect(p.id)}
                    className={`cursor-pointer border-t border-slate-100 hover:bg-blue-50 ${selected === p.id ? "bg-blue-50/60" : ""}`}
                  >
                    <td className="px-2 py-2.5 font-bold">
                      <button
                        className="text-left hover:underline"
                        aria-pressed={selected === p.id}
                        onClick={() => onSelect(p.id)}
                      >
                        {t(p.name)}
                      </button>
                    </td>
                    <td className="px-2 py-2.5 text-slate-600">
                      {t(w.condition)}
                    </td>
                    <td className="px-2 py-2.5 tabular-nums">
                      {w.tempC.toFixed(1)}°
                    </td>
                    <td className="px-2 py-2.5 tabular-nums">
                      {w.rateMmHr.toFixed(1)} mm/hr
                    </td>
                    <td className="px-2 py-2.5 tabular-nums">
                      {w.past24hMm.toFixed(1)} mm
                    </td>
                    <td className="px-2 py-2.5 tabular-nums">
                      {w.next6hMm.toFixed(1)} mm
                    </td>
                    <td className="px-2 py-2.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full ${levelDot[a?.level ?? "none"]}`}
                        />
                        {t(ALERT_LABEL[a?.level ?? "none"])}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-xs leading-4 text-slate-500">
        <Droplets size={11} className="mr-1 inline" aria-hidden="true" />
        {t("Weather data by")}{" "}
        <a
          className="underline"
          href="https://open-meteo.com/"
          target="_blank"
          rel="noreferrer"
        >
          Open-Meteo.com
        </a>{" "}
        {t(
          "(CC BY 4.0). Model estimates for each location, not rain-gauge readings. For official warnings see IMD Bengaluru and KSNDMC.",
        )}
      </p>
    </section>
  );
}
