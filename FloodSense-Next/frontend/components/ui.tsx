"use client";
import type { ReactNode } from "react";
import {
  CircleCheck,
  Eye,
  RefreshCw,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { relativeTime } from "../lib/storage";
import {
  getZone,
  scenarioChoices,
  severity,
  severityLabel,
  rainfallAt,
} from "../lib/demo";
import { AREAS } from "../lib/areas";
import { useApp } from "./AppProvider";
import { useT } from "./I18n";

/** Marker / ring colours. Low = green, Watch = amber, High = red everywhere.
 * White marker numbers keep at least 4.5:1 contrast on low and high. */
export const SEVERITY_COLOR = {
  low: "#047857",
  watch: "#f59e0b",
  high: "#e11d48",
} as const;

const severityIcon = { low: CircleCheck, watch: Eye, high: TriangleAlert };

export function RiskBadge({ value }: { value: number }) {
  const { t } = useT();
  const level = severity(value);
  const Icon = severityIcon[level];
  return (
    <span className={`status-pill status-${level}`}>
      <Icon size={13} aria-hidden="true" />
      {t(severityLabel(value))}
    </span>
  );
}

/** Water depth uses its own neutral blue scale so it never reads as a risk level. */
export function DepthBadge({ cm }: { cm: number }) {
  const tone =
    cm >= 40
      ? "bg-blue-900 text-white"
      : cm >= 20
        ? "bg-blue-200 text-blue-950"
        : "bg-blue-50 text-blue-900";
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${tone}`}
    >
      {cm} cm
    </span>
  );
}

export function PageHeader({
  title,
  sub,
  actions,
}: {
  title: string;
  sub: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold text-[#15253a] sm:text-[28px]">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{sub}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function SectionHeading({
  title,
  sub,
  action,
  as: Tag = "h2",
}: {
  title: string;
  sub?: string;
  action?: ReactNode;
  as?: "h2" | "h3";
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <Tag className="text-base font-extrabold text-slate-800">{title}</Tag>
        {sub && <p className="mt-1 text-xs text-slate-600">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * Area picker over the shared area list. Areas the current feature cannot
 * use stay visible (so every page lists the same places) but are disabled.
 */
export function AreaSelect({
  value,
  onChange,
  label,
  showLabel = false,
  all = false,
  disabledId,
  id,
}: {
  value: string;
  onChange: (id: string) => void;
  label: string;
  showLabel?: boolean;
  all?: boolean;
  disabledId?: string;
  id?: string;
}) {
  const { t } = useT();
  const usable = AREAS.filter((a) => a.simulation);
  const other = AREAS.filter((a) => !a.simulation);
  const select = (
    <select
      id={id}
      aria-label={showLabel ? undefined : label}
      className="field"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {all && <option value="all">{t("All locations")}</option>}
      {usable.map((a) => (
        <option value={a.id} key={a.id} disabled={a.id === disabledId}>
          {t(a.name)}
        </option>
      ))}
      {other.length > 0 && (
        <optgroup label={t("Neighbourhood service only")}>
          {other.map((a) => (
            <option value={a.id} key={a.id} disabled>
              {t(a.name)}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
  if (!showLabel) return select;
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {select}
    </div>
  );
}

export function Metric({
  icon: Icon,
  label,
  value,
  foot,
  color = "blue",
}: {
  icon: LucideIcon;
  label: string;
  value: string | number;
  foot: string;
  color?: "blue" | "red" | "amber" | "green";
}) {
  const tone = {
    red: "bg-rose-50 text-rose-700",
    amber: "bg-amber-50 text-amber-700",
    green: "bg-emerald-50 text-emerald-700",
    blue: "bg-blue-50 text-blue-700",
  }[color];
  return (
    <div className="panel px-5 py-4">
      <div className="flex items-start justify-between">
        <span className="text-xs font-semibold text-slate-600">{label}</span>
        <span
          className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}
        >
          <Icon size={18} aria-hidden="true" />
        </span>
      </div>
      <div className="mt-1 text-[28px] font-extrabold leading-none tracking-tight text-slate-800">
        {value}
      </div>
      <p className="mt-2 text-xs text-slate-600">{foot}</p>
    </div>
  );
}

const minuteText = (m: number, t: (k: string, v?: Record<string, number>) => string) =>
  m === 0 ? t("Now") : t("+{m} min", { m });

/**
 * Rainfall + forecast controls. In simulation mode they drive the scores; in
 * live mode the scores use the latest provider rainfall instead.
 */
export function ScenarioControls({ compact = false }: { compact?: boolean }) {
  const {
    mode,
    setMode,
    userScenario,
    setScenario,
    live,
    refreshLive,
    now,
    weather,
    liveSource,
  } = useApp();
  const { t, locale } = useT();
  const areas = live.areas.filter((a) => a.rainfall !== null).length;
  const updated =
    liveSource === "open-meteo" ? weather.updatedAt : live.updatedAt || null;
  if (mode === "live")
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
        <div role="status" className="min-w-0 flex-1 space-y-1">
          <SourceTag />
          <p>
            {liveSource === "open-meteo"
              ? t(
                  "Each location uses Open-Meteo model rainfall for its own coordinates (current rate and the past 3 hours) plus approved community reports.",
                )
              : liveSource === "neighbourhood"
                ? areas
                  ? t(
                      "Open-Meteo is unavailable, so each location uses rainfall from its nearest neighbourhood-service area ({n} reporting) and approved community reports.",
                      { n: areas },
                    )
                  : t(
                      "No source returned rainfall, so scores use history and approved reports only.",
                    )
                : weather.status === "loading" || live.status === "loading"
                  ? t("Loading live readings…")
                  : t(
                      "Live weather is unavailable, so scores use history and your reports only.",
                    )}
            {updated
              ? " " +
                t("Updated {time}.", {
                  time: relativeTime(
                    new Date(updated).toISOString(),
                    now || Date.now(),
                    locale,
                  ),
                })
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={refreshLive}>
            <RefreshCw size={15} aria-hidden="true" /> {t("Refresh")}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setMode("simulation")}
          >
            {t("Explore a scenario")}
          </button>
        </div>
      </div>
    );
  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      <fieldset>
        <legend className="mb-2 text-xs font-bold text-slate-700">
          {t("Rainfall scenario")}
        </legend>
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {scenarioChoices.map((c) => {
            const active = userScenario.rainfall === c.value;
            return (
              <label
                key={c.value}
                className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-[#93b6fb] ${active ? "bg-white text-blue-800 shadow-sm" : "text-slate-700 hover:bg-white/60"}`}
              >
                <input
                  type="radio"
                  name="rainfall-scenario"
                  className="sr-only"
                  value={c.value}
                  checked={active}
                  onChange={() =>
                    setScenario({ ...userScenario, rainfall: c.value })
                  }
                />
                {t(c.label)}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div>
        <div className="mb-1 flex justify-between text-xs">
          <label
            htmlFor="forecast-minutes"
            className="font-bold text-slate-700"
          >
            {t("Forecast timeline")}
          </label>
          <span className="font-semibold text-blue-700">
            {minuteText(userScenario.minute, t)} ·{" "}
            {rainfallAt(userScenario).toFixed(1)} mm/h
          </span>
        </div>
        <input
          id="forecast-minutes"
          className="h-11 w-full"
          type="range"
          min="0"
          max="60"
          step="5"
          value={userScenario.minute}
          aria-valuetext={
            userScenario.minute === 0
              ? t("Now")
              : t("{m} minutes ahead", { m: userScenario.minute })
          }
          onChange={(e) =>
            setScenario({ ...userScenario, minute: Number(e.target.value) })
          }
        />
        <div
          className="flex justify-between text-xs text-slate-600"
          aria-hidden="true"
        >
          <span>{t("Now")}</span>
          <span>+15</span>
          <span>+30</span>
          <span>+45</span>
          <span>{t("+{m} min", { m: 60 })}</span>
        </div>
      </div>
    </div>
  );
}

export function useSnapshotExport() {
  const {
    risks,
    scoreReports: reports,
    scenarioFor,
    mode,
    live,
    notify,
    weather,
    alertMap,
    liveRainFor,
  } = useApp();
  return () => {
    const header = [
      "Area",
      "Latitude",
      "Longitude",
      "Risk score",
      "Severity",
      "Community reports",
      "Blocked drain",
      "Data mode",
      "Rainfall (mm/h)",
      "Rainfall source",
      "Minutes ahead",
      "Rain now (mm/h, Open-Meteo)",
      "Rain past 24h (mm)",
      "Temperature (C)",
      "Weather alert",
    ];
    const rows = AREAS.filter((a) => a.simulation).map((a) => {
      const z = getZone(a.id);
      return [
        a.name,
        z.lat,
        z.lng,
        risks[z.id],
        severityLabel(risks[z.id]),
        reports.filter((r) => r.zone === z.id).length,
        reports.some((r) => r.zone === z.id && r.blocked),
        mode,
        (liveRainFor(z.id)?.rateMmHr ?? rainfallAt(scenarioFor(z.id))).toFixed(
          1,
        ),
        mode === "live"
          ? liveRainFor(z.id)
            ? "Open-Meteo"
            : live.rain[z.id]?.from
              ? `${live.rain[z.id].source} · ${live.rain[z.id].from}`
              : "unavailable"
          : "scenario",
        scenarioFor(z.id).minute,
        weather.data[z.id]?.rateMmHr ?? "",
        weather.data[z.id]?.past24hMm ?? "",
        weather.data[z.id]?.tempC ?? "",
        alertMap[z.id] ? alertMap[z.id].title.split(" · ")[0] : "",
      ];
    });
    const csv = [header, ...rows]
      .map((row) =>
        row.map((x) => `"${String(x).replaceAll('"', '""')}"`).join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "floodsense-snapshot.csv";
    a.click();
    URL.revokeObjectURL(url);
    notify("Snapshot exported as floodsense-snapshot.csv.");
  };
}

/** Says whether the Live inputs are real provider readings or demo values. */
export function SourceTag() {
  const { mode, live, liveSource } = useApp();
  const { t } = useT();
  if (mode !== "live")
    return <span className="status-pill status-unknown">{t("Scenario")}</span>;
  if (liveSource === "open-meteo")
    return (
      <span className="status-pill status-low">
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 rounded-full bg-emerald-600"
        />
        {t("Live · Open-Meteo weather")}
      </span>
    );
  if (live.status !== "ready")
    return (
      <span className="status-pill status-unknown">
        {t("Live · unavailable")}
      </span>
    );
  return live.sample ? (
    <span className="status-pill status-watch">
      {t("Live mode · sample data")}
    </span>
  ) : (
    <span className="status-pill status-low">
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full bg-emerald-600"
      />
      {t("Live · provider readings")}
    </span>
  );
}
