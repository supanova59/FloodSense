"use client";
import { Download } from "lucide-react";
import { ZONES } from "../../lib/demo";
import { useApp } from "../AppProvider";
import RiskMap from "../RiskMapLoader";
import {
  PageHeader,
  RiskBadge,
  ScenarioControls,
  SectionHeading,
  useSnapshotExport,
} from "../ui";
import { useT } from "../I18n";

export default function RiskView() {
  const { t } = useT();
  const {
    risks,
    riskList,
    scoreReports: reports,
    area,
    setArea,
    mode,
  } = useApp();
  const exportSnapshot = useSnapshotExport();
  const count = (id: string) => reports.filter((r) => r.zone === id).length;
  return (
    <>
      <PageHeader
        title={t("Risk explorer")}
        sub={t(
          "Compare modelled flood exposure across sample Bengaluru locations.",
        )}
        actions={
          <button onClick={exportSnapshot} className="btn-secondary">
            <Download size={16} aria-hidden="true" />
            <span className="hidden sm:inline">{t("Export snapshot")}</span>
            <span className="sm:hidden">{t("Export")}</span>
          </button>
        }
      />
      <div className="space-y-5">
        <section className="panel overflow-hidden">
          <div className="p-5 pb-4">
            <h2 className="font-extrabold">{t("Geospatial risk map")}</h2>
            <p className="mt-1 text-xs text-slate-600">
              {t(
                "Marker positions are approximate, not verified flood boundaries. BBMP reference layers can be switched on from the map.",
              )}
            </p>
          </div>
          <RiskMap
            zones={ZONES}
            risks={risks}
            selected={area}
            onSelect={setArea}
            height="min(65vh,560px)"
            live={mode === "live"}
          />
          <div className="border-t border-slate-100 p-5">
            <ScenarioControls />
          </div>
        </section>
        <section className="panel overflow-hidden">
          <div className="p-5 pb-1">
            <SectionHeading
              title={t("Location risk register")}
              sub={t("Select a location to focus its marker on the map")}
            />
          </div>
          <ul className="space-y-2 px-4 pb-4 md:hidden">
            {riskList.map((z) => (
              <li key={z.id}>
                <button
                  aria-pressed={area === z.id}
                  onClick={() => setArea(z.id)}
                  className={`w-full rounded-xl border p-4 text-left ${area === z.id ? "border-blue-300 bg-blue-50/60" : "border-slate-200"}`}
                >
                  <span className="flex items-center justify-between gap-3">
                    <b className="text-sm">{t(z.name)}</b>
                    <b className="text-lg tabular-nums">
                      {z.risk}
                      <span className="text-xs font-medium text-slate-600">
                        /100
                      </span>
                    </b>
                  </span>
                  <span className="mt-2 flex items-center justify-between gap-3 text-xs text-slate-600">
                    <RiskBadge value={z.risk} />
                    {count(z.id) === 1
                      ? t("1 community report")
                      : t("{n} community reports", { n: count(z.id) })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="hidden md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    {t("Location")}
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    {t("Risk score")}
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    {t("Risk level")}
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    {t("Community reports")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {riskList.map((z) => (
                  <tr
                    key={z.id}
                    className={`border-t border-slate-100 ${area === z.id ? "bg-blue-50/60" : ""}`}
                  >
                    <th scope="row" className="px-5 py-2 font-bold">
                      <button
                        aria-pressed={area === z.id}
                        onClick={() => setArea(z.id)}
                        className="min-h-11 text-left text-blue-800 hover:underline"
                      >
                        {t(z.name)}
                      </button>
                    </th>
                    <td className="px-5 py-2 tabular-nums">{z.risk}/100</td>
                    <td className="px-5 py-2">
                      <RiskBadge value={z.risk} />
                    </td>
                    <td className="px-5 py-2 tabular-nums">{count(z.id)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
