"use client";
import { HelpCircle } from "lucide-react";
import { useT } from "./I18n";
import {
  getZone,
  riskBreakdown,
  type LiveRain,
  type Report,
  type Scenario,
} from "../lib/demo";

export default function RiskExplanation({
  zone,
  scenario,
  reports,
  live,
}: {
  zone: string;
  scenario: Scenario;
  reports: Report[];
  live?: LiveRain;
}) {
  const { t } = useT();
  const result = riskBreakdown(getZone(zone), scenario, reports, live);
  const capped = result.raw > 100;
  return (
    <details
      className="risk-explanation mt-5 rounded-xl border border-blue-200 bg-blue-50/40 px-4"
      open
    >
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold text-blue-900">
        <HelpCircle size={16} aria-hidden="true" />
        {t("Why this score?")}
      </summary>
      <ul className="space-y-3 pb-1 pt-2">
        {result.factors.map((f) => (
          <li key={f.label}>
            <div className="mb-1 flex justify-between gap-3 text-xs">
              <span className="text-slate-700">{t(f.label)}</span>
              <span className="font-semibold tabular-nums">
                +{f.value.toFixed(1)}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
              <div
                className="risk-factor h-full rounded-full bg-blue-500"
                style={{ width: `${Math.min(100, f.value)}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex justify-between gap-3 border-t border-blue-100 pt-3 text-sm">
        <span className="text-slate-700">
          {t("Score")}{" "}
          <span className="text-xs">
            (
            {capped
              ? t("sum {n}, capped at 100", { n: result.raw.toFixed(1) })
              : t("sum {n}, rounded", { n: result.raw.toFixed(1) })}
            )
          </span>
        </span>
        <b className="tabular-nums">{result.total}/100</b>
      </p>
      <p className="mt-1 text-xs text-slate-600">
        {t("Low under 35 · Watch 35–64 · High 65 or more")}
      </p>
      <p className="mb-4 mt-2 text-xs leading-5 text-slate-600">
        {t("Illustrative weights and sample assumptions. Not a probability or a validated forecast.")}
      </p>
    </details>
  );
}
