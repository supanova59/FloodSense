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
  const { t } = useT();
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
      ? "right now"
      : userScenario.minute === 0
        ? "now"
        : `in ${userScenario.minute} minutes`;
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
  const headline =
    high.length + watch.length === 0
      ? `All ${ZONES.length} monitored locations are low risk ${when}.`
      : `${high.length ? `${high.length} location${high.length > 1 ? "s" : ""} at high risk` : "No high-risk locations"}${watch.length ? ` and ${watch.length} under watch` : ""} ${when}.`;
  const selectedRisk = risks[area];
  const level = severity(selectedRisk);
  return (
    <>
      <PageHeader
        title={t("page.overview")}
        sub="Flood exposure across sample Bengaluru locations, down to your route."
        actions={
          <>
            <button onClick={exportSnapshot} className="btn-secondary">
              <Download size={16} aria-hidden="true" />
              <span>
                Export<span className="hidden sm:inline"> snapshot</span>
              </span>
            </button>
            <button
              disabled={reportsLoading || !!reportError}
              onClick={openReport}
              className="btn-primary"
            >
              <Plus size={16} aria-hidden="true" /> {t("action.report")}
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
                ? `Live inputs · average ${rain.toFixed(1)} mm/h rainfall`
                : `Simulation · ${rain.toFixed(1)} mm/h rainfall`}
            </p>
            <h2
              id="headline"
              className="mt-1 text-lg font-extrabold text-slate-800 sm:text-xl"
            >
              {headline}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Most exposed: <b>{top.name}</b> ({top.risk}/100).{" "}
              <Link
                href="/risk"
                className="font-semibold text-blue-700 underline"
              >
                See every location
              </Link>
            </p>
          </div>
          <ScenarioControls />
        </section>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Metric
            icon={TriangleAlert}
            label="High-risk locations"
            value={pad(high.length)}
            foot="Score 65 or more"
            color="red"
          />
          <Metric
            icon={Activity}
            label="Under watch"
            value={pad(watch.length)}
            foot="Score 35 to 64"
            color="amber"
          />
          <Metric
            icon={CloudRain}
            label="Rainfall"
            value={rain.toFixed(1)}
            foot={
              mode === "live"
                ? liveSource === "open-meteo"
                  ? "mm/h · average · Open-Meteo"
                  : live.sample
                    ? "mm/h · average · sample data"
                    : "mm/h · average of live readings"
                : "mm/h · scenario"
            }
          />
          <Metric
            icon={Users}
            label="Community reports"
            value={pad(reports.length)}
            foot="Unverified observations"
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
                  <h2 className="font-extrabold">Flood risk map</h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Select a marker to see why it scores that way
                  </p>
                </div>
                <Link
                  href="/risk"
                  className="flex min-h-11 items-center gap-1 text-xs font-bold text-blue-700"
                >
                  Expand map <ArrowUpRight size={15} aria-hidden="true" />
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
                title="Recent observations"
                sub="Sample entries and community observations"
                action={
                  <Link
                    href="/reports"
                    className="flex min-h-11 items-center gap-1 text-xs font-bold text-blue-700"
                  >
                    View all <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                }
              />
              {reports.length === 0 ? (
                <p className="text-sm text-slate-600">
                  No observations yet.{" "}
                  <button
                    className="font-semibold text-blue-700 underline"
                    onClick={openReport}
                  >
                    Report a condition
                  </button>
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {reports.slice(0, 3).map((r) => (
                    <li key={r.id} className="flex items-start gap-3 py-3">
                      <DepthBadge cm={r.cm} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold">
                          {getZone(r.zone).name}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                          {r.note}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-slate-600">
                        {reportAge(r, now)}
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
              Location assessment
            </h2>
            <AreaSelect value={area} onChange={setArea} label="Location" />
            <div className="mt-5 flex items-center gap-5">
              <div
                className="relative flex h-[105px] w-[105px] shrink-0 items-center justify-center rounded-full"
                style={{
                  background: `conic-gradient(${SEVERITY_COLOR[level]} ${selectedRisk}%, var(--gauge-track) 0)`,
                }}
                role="img"
                aria-label={`Risk score ${selectedRisk} out of 100`}
              >
                <div className="flex h-[82px] w-[82px] flex-col items-center justify-center rounded-full bg-white">
                  <b className="text-[30px] leading-none">{selectedRisk}</b>
                  <small className="text-xs text-slate-600">of 100</small>
                </div>
              </div>
              <div>
                <RiskBadge value={selectedRisk} />
                <p className="mt-3 text-sm font-bold text-slate-800">
                  {level === "high"
                    ? "Potential flooding"
                    : level === "watch"
                      ? "Monitor conditions"
                      : "Relatively stable"}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {mode === "live"
                    ? "Calculated from live rainfall and reports."
                    : "Calculated from the selected scenario."}
                </p>
              </div>
            </div>
            <dl className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm">
              {mode === "live" && (
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-600">Rainfall used</dt>
                  <dd className="text-right font-bold">
                    {zoneLive
                      ? `${zoneLive.rateMmHr.toFixed(1)} mm/h`
                      : zoneRain?.rainfall != null
                        ? `${zoneRain.rainfall.toFixed(1)} mm/h`
                        : "Unavailable"}
                    {zoneLive && (
                      <span className="block text-xs font-normal text-slate-600">
                        Open-Meteo at this location ·{" "}
                        {zoneLive.accumulatedMm.toFixed(1)} mm in past 3 h
                      </span>
                    )}
                    {!zoneLive && zoneRain?.from && (
                      <span className="block text-xs font-normal text-slate-600">
                        {zoneRain.km < 1
                          ? `${zoneRain.from} reading`
                          : `Nearest reading: ${zoneRain.from}, ${zoneRain.km.toFixed(0)} km`}
                      </span>
                    )}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-slate-600">Ground elevation</dt>
                <dd className="font-bold">{getZone(area).ground}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-600">Reported drain blockage</dt>
                <dd className="font-bold">
                  {scoreReports.some((r) => r.zone === area && r.blocked)
                    ? "Yes"
                    : "None flagged"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-600">Area reports</dt>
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
            title="Most exposed locations"
            sub="Rankings update with the rainfall shown above"
            action={
              <Link
                href="/risk"
                className="flex min-h-11 items-center gap-1 text-xs font-bold text-blue-700"
              >
                Explore all <ArrowRight size={14} aria-hidden="true" />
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
                  <b className="text-sm">{z.name}</b>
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
