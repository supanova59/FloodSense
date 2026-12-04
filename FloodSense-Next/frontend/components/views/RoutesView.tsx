"use client";
import { useMemo, useState } from "react";
import { ArrowDownUp, Info } from "lucide-react";
import { ZONES, findRoute, getZone, routeEstimate } from "../../lib/demo";
import { useApp } from "../AppProvider";
import RiskMap from "../RiskMapLoader";
import {
  AreaSelect,
  PageHeader,
  RiskBadge,
  ScenarioControls,
  SectionHeading,
} from "../ui";

function Stops({ path, dashed }: { path: string[]; dashed: boolean }) {
  const { risks } = useApp();
  return (
    <ol className="mt-3 space-y-0">
      {path.map((id, i) => (
        <li key={id} className="relative flex gap-3 pb-3 last:pb-0">
          {i < path.length - 1 && (
            <span
              aria-hidden="true"
              className={`absolute left-[11px] top-6 h-[calc(100%-18px)] border-l-2 ${dashed ? "border-dashed border-slate-400" : "border-blue-500"}`}
            />
          )}
          <span
            aria-hidden="true"
            className={`relative z-[1] flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${dashed ? "bg-slate-200 text-slate-800" : "bg-blue-600 text-white"}`}
          >
            {i + 1}
          </span>
          <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 pt-0.5 text-sm">
            <span className="font-semibold">{getZone(id).name}</span>
            <RiskBadge value={risks[id]} />
          </span>
        </li>
      ))}
    </ol>
  );
}

export default function RoutesView() {
  const { risks, getRisk, mode } = useApp();
  const [from, setFrom] = useState("hebbal");
  const [to, setTo] = useState("bellandur");
  const normal = useMemo(
    () => findRoute(from, to, false, getRisk),
    [from, to, getRisk],
  );
  const safer = useMemo(
    () => findRoute(from, to, true, getRisk),
    [from, to, getRisk],
  );
  const same = normal.join() === safer.join();
  const route = useMemo(
    () => ({ usual: same ? [] : normal, safer }),
    [same, normal, safer],
  );
  const worst = (ids: string[]) =>
    ids.length ? Math.max(...ids.map((id) => risks[id])) : 0;
  const cards = same
    ? [{ name: "Recommended network path", route: safer, dashed: false }]
    : [
        { name: "Flood-aware path", route: safer, dashed: false },
        { name: "Shortest path", route: normal, dashed: true },
      ];
  return (
    <>
      <PageHeader
        title="Route intelligence"
        sub="Compare example paths across the demo road network using modelled flood exposure."
      />
      <div className="grid gap-5 xl:grid-cols-[.85fr_1.4fr]">
        <div className="space-y-5">
          <section className="panel panel-pad space-y-4">
            <SectionHeading
              title="Plan a journey"
              sub="Locations in the six-zone demo network"
            />
            <AreaSelect
              id="route-from"
              showLabel
              label="Start"
              value={from}
              onChange={setFrom}
              disabledId={to}
            />
            <div className="flex justify-center">
              <button
                className="btn-secondary !rounded-full !p-0 h-11 w-11"
                onClick={() => {
                  setFrom(to);
                  setTo(from);
                }}
                aria-label="Swap start and destination"
              >
                <ArrowDownUp size={16} />
              </button>
            </div>
            <AreaSelect
              id="route-to"
              showLabel
              label="Destination"
              value={to}
              onChange={setTo}
              disabledId={from}
            />
            {mode === "simulation" && (
              <details className="rounded-xl border border-slate-200 p-3">
                <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-slate-700">
                  Change rainfall scenario
                </summary>
                <div className="pt-3">
                  <ScenarioControls compact />
                </div>
              </details>
            )}
          </section>
          <section className="panel panel-pad" aria-live="polite">
            <SectionHeading
              title={same ? "Route" : "Route comparison"}
              sub="Relative estimates, not real travel times"
            />
            {same && (
              <p className="mb-3 text-sm text-slate-700">
                Both models pick the same path: the demo network has no
                lower-exposure detour for this trip.
              </p>
            )}
            {cards.map((item) => (
              <div
                key={item.name}
                className={`mb-3 rounded-xl border p-4 ${item.dashed ? "border-slate-200" : "border-blue-200 bg-blue-50/40"}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold">{item.name}</h3>
                  <b className="text-lg tabular-nums">
                    {routeEstimate(item.route, getRisk)}{" "}
                    <small className="text-xs font-medium text-slate-600">
                      min*
                    </small>
                  </b>
                </div>
                <Stops path={item.route} dashed={item.dashed} />
                <p className="mt-3 text-xs text-slate-600">
                  Peak exposure {worst(item.route)}/100 ·{" "}
                  {item.route.filter((id) => risks[id] >= 65).length} high-risk
                  stop
                  {item.route.filter((id) => risks[id] >= 65).length === 1
                    ? ""
                    : "s"}
                </p>
              </div>
            ))}
            <details className="mt-2 text-xs text-slate-600">
              <summary className="min-h-11 cursor-pointer content-center font-semibold text-slate-700">
                How routes are compared
              </summary>
              <p className="leading-5">
                Each connection costs its straight-line distance. The
                flood-aware model adds 70% of the distance for watch-level
                locations and 500 cost units for high-risk locations, so it
                avoids them where the graph allows. Start and destination can
                still be high risk.
              </p>
            </details>
            <p className="mt-2 flex gap-2 text-xs text-slate-600">
              <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              *Synthetic relative timing over an illustrative six-zone graph. Do
              not use for navigation or emergency decisions.
            </p>
          </section>
        </div>
        <section className="panel self-start overflow-hidden">
          <div className="p-5 pb-4">
            <SectionHeading
              title="Route map"
              sub={
                same
                  ? "Blue line: recommended path"
                  : "Blue line: flood-aware path · dashed grey: shortest path"
              }
            />
          </div>
          <RiskMap
            zones={ZONES}
            risks={risks}
            route={route}
            height="min(70vh,600px)"
            live={mode === "live"}
          />
        </section>
      </div>
    </>
  );
}
