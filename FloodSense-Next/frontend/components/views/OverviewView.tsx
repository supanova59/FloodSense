"use client";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CloudRain,
  Download,
  Plus,
  TriangleAlert,
  Users,
} from "lucide-react";
import { ZONES, getZone, severity } from "../../lib/demo";
import { reportAge } from "../../lib/reports";
import { useApp } from "../AppProvider";
import RiskExplanation from "../RiskExplanation";
import WeatherPanel from "../WeatherPanel";
import RiskMap from "../RiskMapLoader";
import {
  AreaSelect,
  DepthBadge,
  Metric,
  PageHeader,
  RiskBadge,
  SEVERITY_COLOR,
  ScenarioControls,
  SectionHeading,
  useSnapshotExport,
} from "../ui";
import { useT } from "../I18n";

const pad = (n: number) => n.toString().padStart(2, "0");

export default function OverviewView() {
  const { t, locale } = useT();
  const {
    mode,
    scenarioFor,
    displayRain,
    userScenario,
    scoreReports,
    live,
    risks,
    riskList,
    reports,
    reportsLoading,
    reportError,
    now,
    area,
    setArea,
    openReport,
    weather,
    alertMap,
    liveRainFor,
    liveSource,
  } = useApp();
  const exportSnapshot = useSnapshotExport();
  const high = riskList.filter((z) => z.risk >= 65);
  const watch = riskList.filter((z) => z.risk >= 35 && z.risk < 65);
  const top = riskList[0];
  const rain = displayRain;
  const when =
    mode === "live"
      ? t("right now")
      : userScenario.minute === 0
        ? t("now")
        : t("in {m} minutes", { m: userScenario.minute });
  const zoneRain = live.rain[area];
  const zoneLive = liveRainFor(area);
  // On narrow layouts the assessment sits below the map, so bring it into view.
  const selectFromMap = (id: string) => {
    setArea(id);
    if (!window.matchMedia("(max-width: 1279px)").matches) return;
    const target = document.getElementById("location-assessment");
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    target?.scrollIntoView({
      behavior: reduce ? "auto" : "smooth",
      block: "start",
    });
    target?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  };
  const highText =
    high.length === 0
      ? t("No high-risk locations")
      : high.length === 1
        ? t("1 location at high risk")
        : t("{n} locations at high risk", { n: high.length });
  const headline =
    high.length + watch.length === 0
      ? t("All {n} monitored locations are low risk {when}.", {
          n: ZONES.length,
          when,
        })
      : watch.length
        ? t("{high} and {n} under watch {when}.", {
            high: highText,
            n: watch.length,
            when,
          })
        : t("{high} {when}.", { high: highText, when });
  const selectedRisk = risks[area];
  const level = severity(selectedRisk);
  return (
    <>
      <PageHeader
        title={t("City overview")}
        sub={t(
          "Flood exposure across sample Bengaluru locations, down to your route.",
        )}
        actions={
          <>
            <button onClick={exportSnapshot} className="btn-secondary">
              <Download size={16} aria-hidden="true" />
              <span className="hidden sm:inline">{t("Export snapshot")}</span>
              <span className="sm:hidden">{t("Export")}</span>
            </button>
            <button
              disabled={reportsLoading || !!reportError}
              onClick={openReport}
              className="btn-primary"
            >
              <Plus size={16} aria-hidden="true" /> {t("Report a condition")}
            </button>
          </>
        }
      />
      <div className="space-y-5">
        <section
          aria-labelledby="headline"
          className="panel panel-pad space-y-4"
        >
          <div>
            <p className="label-kicker">
              {mode === "live"
                ? t("Live inputs · average {mm} mm/h rainfall", {
                    mm: rain.toFixed(1),
                  })
                : t("Simulation · {mm} mm/h rainfall", { mm: rain.toFixed(1) })}
            </p>
            <h2
              id="headline"
              className="mt-1 text-lg font-extrabold text-slate-800 sm:text-xl"
            >
              {headline}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {t("Most exposed:")} <b>{t(top.name)}</b> ({top.risk}/100).{" "}
              <Link
                href="/risk"
                className="font-semibold text-blue-700 underline"
              >
                {t("See every location")}
              </Link>
            </p>
          </div>
          <ScenarioControls />
        </section>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Metric
            icon={TriangleAlert}
            label={t("High-risk locations")}
            value={pad(high.length)}
            foot={t("Score 65 or more")}
            color="red"
          />
          <Metric
            icon={Activity}
            label={t("Under watch")}
            value={pad(watch.length)}
            foot={t("Score 35 to 64")}
            color="amber"
          />
          <Metric
            icon={CloudRain}
            label={t("Rainfall")}
            value={rain.toFixed(1)}
            foot={
              mode === "live"
                ? liveSource === "open-meteo"
                  ? t("mm/h · average · Open-Meteo")
                  : live.sample
                    ? t("mm/h · average · sample data")
                    : t("mm/h · average of live readings")
                : t("mm/h · scenario")
            }
          />
          <Metric
            icon={Users}
            label={t("Community reports")}
            value={pad(reports.length)}
            foot={t("Unverified observations")}
            color="green"
          />
        </div>
        <WeatherPanel
          places={ZONES}
          weather={weather.data}
          alerts={alertMap}
          selected={area}
          onSelect={setArea}
          status={weather.status}
          error={weather.error}
          updatedAt={weather.updatedAt}
          onRefresh={weather.refresh}
        />
        <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
          <div className="space-y-5">
            <section className="panel overflow-hidden">
              <div className="flex items-start justify-between gap-3 p-5 pb-4">
                <div>
                  <h2 className="font-extrabold">{t("Flood risk map")}</h2>
                  <p className="mt-1 text-xs text-slate-600">
                    {t("Select a marker to see why it scores that way")}
                  </p>
                </div>
                <Link
                  href="/risk"
                  className="flex min-h-11 items-center gap-1 text-xs font-bold text-blue-700"
                >
                  {t("Expand map")}{" "}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </div>
              <RiskMap
                zones={ZONES}
                risks={risks}
                selected={area}
                onSelect={selectFromMap}
                height="380px"
                live={mode === "live"}
              />
            </section>
            <section className="panel panel-pad">
              <SectionHeading
                title={t("Recent observations")}
                sub={t("Sample entries and community observations")}
                action={
                  <Link
                    href="/reports"
                    className="flex min-h-11 items-center gap-1 text-xs font-bold text-blue-700"
                  >
                    {t("View all")} <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                }
              />
              {reports.length === 0 ? (
                <p className="text-sm text-slate-600">
                  {t("No observations yet.")}{" "}
                  <button
                    className="font-semibold text-blue-700 underline"
                    onClick={openReport}
                  >
                    {t("Report a condition")}
                  </button>
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {reports.slice(0, 3).map((r) => (
                    <li key={r.id} className="flex items-start gap-3 py-3">
                      <DepthBadge cm={r.cm} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold">
                          {t(getZone(r.zone).name)}
                        </p>
                        <p
                          className="mt-0.5 line-clamp-2 text-xs text-slate-600"
                          translate="no"
                        >
                          {r.note}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-slate-600">
                        {reportAge(r, now, locale)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          <section
            id="location-assessment"
            className="panel panel-pad scroll-mt-36 self-start"
          >
            <h2 tabIndex={-1} className="mb-4 font-extrabold outline-none">
              {t("Location assessment")}
            </h2>
            <AreaSelect value={area} onChange={setArea} label={t("Location")} />
            <div className="mt-5 flex items-center gap-5">
              <div
                className="relative flex h-[105px] w-[105px] shrink-0 items-center justify-center rounded-full"
                style={{
                  background: `conic-gradient(${SEVERITY_COLOR[level]} ${selectedRisk}%, var(--gauge-track) 0)`,
                }}
                role="img"
                aria-label={t("Risk score {n} out of 100", { n: selectedRisk })}
              >
                <div className="flex h-[82px] w-[82px] flex-col items-center justify-center rounded-full bg-white">
                  <b className="text-[30px] leading-none">{selectedRisk}</b>
                  <small className="text-xs text-slate-600">
                    {t("of 100")}
                  </small>
                </div>
              </div>
              <div>
                <RiskBadge value={selectedRisk} />
                <p className="mt-3 text-sm font-bold text-slate-800">
                  {level === "high"
                    ? t("Potential flooding")
                    : level === "watch"
                      ? t("Monitor conditions")
                      : t("Relatively stable")}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {mode === "live"
                    ? t("Calculated from live rainfall and reports.")
                    : t("Calculated from the selected scenario.")}
                </p>
              </div>
            </div>
            <dl className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm">
              {mode === "live" && (
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-600">{t("Rainfall used")}</dt>
                  <dd className="text-right font-bold">
                    {zoneLive
                      ? `${zoneLive.rateMmHr.toFixed(1)} mm/h`
                      : zoneRain?.rainfall != null
                        ? `${zoneRain.rainfall.toFixed(1)} mm/h`
                        : t("Unavailable")}
                    {zoneLive && (
                      <span className="block text-xs font-normal text-slate-600">
                        {t("Open-Meteo at this location")} ·{" "}
                        {t("{mm} mm in past 3 h", {
                          mm: zoneLive.accumulatedMm.toFixed(1),
                        })}
                      </span>
                    )}
                    {!zoneLive && zoneRain?.from && (
                      <span className="block text-xs font-normal text-slate-600">
                        {zoneRain.km < 1
                          ? t("{place} reading", { place: t(zoneRain.from) })
                          : t("Nearest reading: {place}, {km} km", {
                              place: t(zoneRain.from),
                              km: zoneRain.km.toFixed(0),
                            })}
                      </span>
                    )}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-slate-600">{t("Ground elevation")}</dt>
                <dd className="font-bold">{t(getZone(area).ground)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-600">
                  {t("Reported drain blockage")}
                </dt>
                <dd className="font-bold">
                  {scoreReports.some((r) => r.zone === area && r.blocked)
                    ? t("Yes")
                    : t("None flagged")}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-600">{t("Area reports")}</dt>
                <dd className="font-bold">
                  {scoreReports.filter((r) => r.zone === area).length}
                </dd>
              </div>
            </dl>
            <RiskExplanation
              live={zoneLive}
              zone={area}
              scenario={scenarioFor(area)}
              reports={scoreReports}
            />
          </section>
        </div>
        <section className="panel panel-pad">
          <SectionHeading
            title={t("Most exposed locations")}
            sub={t("Rankings update with the rainfall shown above")}
            action={
              <Link
                href="/risk"
                className="flex min-h-11 items-center gap-1 text-xs font-bold text-blue-700"
              >
                {t("Explore all")} <ArrowRight size={14} aria-hidden="true" />
              </Link>
            }
          />
          <div className="grid gap-3 md:grid-cols-3">
            {riskList.slice(0, 3).map((z) => (
              <Link
                key={z.id}
                href="/risk"
                onClick={() => setArea(z.id)}
                className="rounded-xl border border-slate-200 px-4 py-3 text-left transition hover:border-blue-300 hover:bg-blue-50/30"
              >
                <div className="flex justify-between gap-2">
                  <b className="text-sm">{t(z.name)}</b>
                  <ArrowUpRight
                    size={15}
                    className="text-slate-500"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <RiskBadge value={z.risk} />
                  <b className="text-lg">
                    {z.risk}
                    <span className="text-xs font-medium text-slate-600">
                      /100
                    </span>
                  </b>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
