"use client";
import {
  Code2,
  Download,
  FileText,
  MapPin,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { ROADS, ZONES, severity } from "../../lib/demo";
import { useApp } from "../AppProvider";
import {
  Metric,
  PageHeader,
  RiskBadge,
  SectionHeading,
  useSnapshotExport,
} from "../ui";
import { useT } from "../I18n";

export default function OperationsView() {
  const { t } = useT();
  const {
    riskList,
    risks,
    scoreReports: reports,
    assigned,
    setAssigned,
    notify,
    displayRain,
    userScenario,
    mode,
  } = useApp();
  const exportSnapshot = useSnapshotExport();
  const attention = riskList.filter((z) => z.risk >= 35).length;
  const blocked = (id: string) =>
    reports.some((r) => r.zone === id && r.blocked);

  const toggle = (id: string, name: string) => {
    const wasAssigned = assigned.includes(id);
    const flip = (ids: string[]) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
    setAssigned(flip);
    notify(
      wasAssigned
        ? `Demo team recalled from ${name}.`
        : `Demo team assigned to ${name}. No real team was dispatched.`,
      { label: "Undo", run: () => setAssigned(flip) },
    );
  };

  const apiExample = {
    mode: mode === "live" ? "live-inputs" : "simulation",
    forecast_minutes: mode === "live" ? 0 : userScenario.minute,
    rain_mm_hr: Number(displayRain.toFixed(1)),
    avoid_zones: riskList
      .filter((z) => z.risk >= 35)
      .map((z) => ({
        zone_id: z.id,
        latitude: z.lat,
        longitude: z.lng,
        risk: z.risk,
        level: severity(z.risk),
      })),
    blocked_roads: ROADS.filter(
      ([, a, b]) => Math.max(risks[a], risks[b]) >= 65,
    ).map((r) => r[0]),
  };

  const actionButton = (id: string, name: string) => (
    <button
      className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${assigned.includes(id) ? "text-slate-700 hover:bg-slate-100" : "text-blue-700 hover:bg-blue-50"}`}
      onClick={() => toggle(id, name)}
    >
      {assigned.includes(id) ? "Recall team" : "Assign demo team"}
      <span className="sr-only"> for {name}</span>
    </button>
  );

  return (
    <>
      <PageHeader
        title={t("nav.operations")}
        sub="A conceptual workspace for planning response coordination. No real dispatch."
        actions={
          <button onClick={exportSnapshot} className="btn-secondary">
            <Download size={16} aria-hidden="true" />
            <span>
              Export<span className="hidden sm:inline"> snapshot</span>
            </span>
          </button>
        }
      />
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Metric
            icon={MapPin}
            label="Monitored locations"
            value={ZONES.length}
            foot="Sample Bengaluru corridors"
          />
          <Metric
            icon={TriangleAlert}
            label="Need attention"
            value={attention}
            foot="Score 35 or more"
            color="amber"
          />
          <Metric
            icon={ShieldCheck}
            label="Demo teams assigned"
            value={assigned.length}
            foot="Local UI state only"
            color="green"
          />
          <Metric
            icon={FileText}
            label="Incident reports"
            value={reports.length}
            foot="Community observations"
          />
        </div>
        <section className="panel overflow-hidden">
          <div className="p-5 pb-1">
            <SectionHeading
              title="Operational zone register"
              sub="Response status is separate from modelled flood exposure"
            />
          </div>
          <ul className="space-y-2 px-4 pb-4 md:hidden">
            {riskList.map((z) => (
              <li key={z.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <b className="text-sm">{z.name}</b>
                  <RiskBadge value={z.risk} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-slate-600">Drain status</dt>
                    <dd className="font-semibold">
                      {blocked(z.id) ? "Blockage reported" : "None flagged"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-600">Response</dt>
                    <dd className="font-semibold">
                      {assigned.includes(z.id)
                        ? "Demo team assigned"
                        : "Unassigned"}
                    </dd>
                  </div>
                </dl>
                <div className="mt-2 -ml-3">{actionButton(z.id, z.name)}</div>
              </li>
            ))}
          </ul>
          <div className="hidden md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  {[
                    "Zone",
                    "Risk level",
                    "Drain status",
                    "Response status",
                    "Action",
                  ].map((h) => (
                    <th key={h} scope="col" className="px-5 py-3 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {riskList.map((z) => (
                  <tr key={z.id} className="border-t border-slate-100">
                    <th scope="row" className="px-5 py-2 font-bold">
                      {z.name}
                    </th>
                    <td className="px-5 py-2">
                      <RiskBadge value={z.risk} />
                    </td>
                    <td className="px-5 py-2">
                      {blocked(z.id) ? "Blockage reported" : "None flagged"}
                    </td>
                    <td className="px-5 py-2">
                      {assigned.includes(z.id)
                        ? "Demo team assigned"
                        : "Unassigned"}
                    </td>
                    <td className="px-3 py-1">{actionButton(z.id, z.name)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <details className="panel group">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 p-5 text-sm font-bold text-slate-800">
            <Code2 size={17} className="text-slate-600" aria-hidden="true" />
            Developer preview: example API response
          </summary>
          <div className="px-5 pb-5">
            <pre className="scroll-thin max-h-[340px] overflow-auto rounded-xl bg-[#132238] p-5 text-xs leading-6 text-sky-200">
              {JSON.stringify(apiExample, null, 2)}
            </pre>
            <p className="mt-3 text-xs text-slate-600">
              Frontend-only example of a future contract. No endpoint is called.
            </p>
          </div>
        </details>
      </div>
    </>
  );
}
