"use client";
import { useState } from "react";
import { Check, MapPin, Plus, RefreshCw } from "lucide-react";
import { getZone } from "../../lib/demo";
import { reportAge } from "../../lib/reports";
import { useApp } from "../AppProvider";
import { AreaSelect, DepthBadge, PageHeader, SectionHeading } from "../ui";
import { useT } from "../I18n";

const PAGE = 10;

export default function ReportsView() {
  const { t } = useT();
  const {
    reports,
    reportsLoading,
    reportError,
    reportMode,
    refreshReports,
    resetReports,
    now,
    openReport,
  } = useApp();
  const [zone, setZone] = useState("all");
  const [depth, setDepth] = useState("all");
  const [confirmReset, setConfirmReset] = useState(false);
  const [sort, setSort] = useState<"newest" | "oldest" | "deepest">("newest");
  const [limit, setLimit] = useState(PAGE);
  const filtered = reports.filter(
    (r) =>
      (zone === "all" || zone === r.zone) &&
      (depth === "all" ||
        (depth === "minor" && r.cm < 20) ||
        (depth === "moderate" && r.cm >= 20 && r.cm < 40) ||
        (depth === "severe" && r.cm >= 40)),
  );
  const filtering = zone !== "all" || depth !== "all";
  const time = (r: (typeof reports)[number]) =>
    r.timestamp ?? now - (r.minutes ?? 0) * 60000;
  const sorted = [...filtered].sort((a, b) =>
    sort === "deepest"
      ? b.cm - a.cm || time(b) - time(a)
      : sort === "oldest"
        ? time(a) - time(b)
        : time(b) - time(a),
  );
  const visible = sorted.slice(0, limit);
  return (
    <>
      <PageHeader
        title={t("nav.reports")}
        sub="Local observations that add context to a changing city."
        actions={
          <button
            disabled={reportsLoading || !!reportError}
            onClick={openReport}
            className="btn-primary"
          >
            <Plus size={16} aria-hidden="true" /> {t("action.report")}
          </button>
        }
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm">
        <p role="status" className="text-slate-700">
          {reportsLoading
            ? "Loading reports…"
            : reportError
              ? "Report storage needs attention."
              : `${reports.length} reports · ${reportMode === "api" ? "connected report service" : "stored in this browser tab only"}`}
        </p>
        <div className="flex flex-wrap gap-1">
          <button
            className="flex min-h-11 items-center gap-1.5 rounded-lg px-3 font-semibold text-blue-700 hover:bg-blue-50"
            disabled={reportsLoading}
            onClick={() => void refreshReports()}
          >
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </button>
          {reportMode === "session" &&
            (confirmReset ? (
              <span className="flex items-center gap-1">
                <span className="text-slate-700">Remove your reports?</span>
                <button
                  className="min-h-11 rounded-lg px-3 font-semibold text-rose-700 hover:bg-rose-50"
                  onClick={() => {
                    setConfirmReset(false);
                    void resetReports();
                  }}
                >
                  Reset
                </button>
                <button
                  className="min-h-11 rounded-lg px-3 font-semibold text-slate-700 hover:bg-slate-100"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
              </span>
            ) : (
              <button
                className="min-h-11 rounded-lg px-3 font-semibold text-slate-700 hover:bg-slate-100"
                disabled={reportsLoading}
                onClick={() => setConfirmReset(true)}
              >
                Reset demo reports
              </button>
            ))}
        </div>
      </div>
      {reportError && (
        <p
          role="alert"
          className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {reportError}{" "}
          {reports.length
            ? "Previously loaded observations remain visible and may be stale."
            : "Scores currently exclude report contributions."}{" "}
          Use Refresh to retry
          {reportMode === "session"
            ? " or Reset demo reports to recover invalid session data"
            : ""}
          .
        </p>
      )}
      <div className="grid gap-5 xl:grid-cols-[1.4fr_.75fr]">
        <section className="panel overflow-hidden" aria-labelledby="feed-title">
          <div className="p-5 pb-1">
            <h2 id="feed-title" className="text-base font-extrabold">
              Incident feed
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {reportMode === "api"
                ? "Unverified observations from the report service"
                : "Sample reports and contributions from this browser tab"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 border-y border-slate-100 bg-slate-50/60 px-5 py-4">
            <div className="min-w-[170px] flex-1">
              <AreaSelect
                value={zone}
                onChange={(value) => {
                  setZone(value);
                  setLimit(PAGE);
                }}
                all
                label="Filter by location"
              />
            </div>
            <select
              aria-label="Filter by water depth"
              className="field sm:max-w-[180px]"
              value={depth}
              onChange={(e) => {
                setDepth(e.target.value);
                setLimit(PAGE);
              }}
            >
              <option value="all">All depths</option>
              <option value="minor">Under 20 cm</option>
              <option value="moderate">20–39 cm</option>
              <option value="severe">40 cm or more</option>
            </select>
            <select
              aria-label="Sort reports"
              className="field sm:max-w-[170px]"
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="deepest">Deepest water</option>
            </select>
          </div>
          <p className="px-5 pt-4 text-xs text-slate-600" aria-live="polite">
            Showing {visible.length} of {filtered.length}
            {filtering ? ` matching (${reports.length} total)` : ""} reports
          </p>
          <div className="divide-y divide-slate-100 px-5">
            {filtered.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  {filtering
                    ? "No reports match these filters."
                    : "No reports yet."}
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  {filtering && (
                    <button
                      className="btn-secondary"
                      onClick={() => {
                        setZone("all");
                        setDepth("all");
                      }}
                    >
                      Clear filters
                    </button>
                  )}
                  <button
                    className={filtering ? "btn-secondary" : "btn-primary"}
                    onClick={openReport}
                    disabled={reportsLoading || !!reportError}
                  >
                    <Plus size={15} aria-hidden="true" /> Report a condition
                  </button>
                </div>
              </div>
            ) : (
              visible.map((r) => (
                <article key={r.id} className="py-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <MapPin
                          size={15}
                          className="text-blue-700"
                          aria-hidden="true"
                        />
                        <h3 className="text-sm font-bold">
                          {getZone(r.zone).name}
                        </h3>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-slate-700">
                        {r.note}
                      </p>
                      {r.photo && (
                        <img
                          src={r.photo}
                          alt={`Photo reported at ${getZone(r.zone).name}`}
                          className="mt-3 max-h-48 rounded-lg border border-slate-200 object-cover"
                          loading="lazy"
                        />
                      )}
                    </div>
                    <span className="shrink-0 text-xs text-slate-600">
                      {reportAge(r, now)}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <DepthBadge cm={r.cm} />
                    {r.blocked && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        Blocked drain
                      </span>
                    )}
                    <span className="rounded-md border border-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {r.source === "sample"
                        ? "Sample observation"
                        : "Community · unverified"}
                    </span>
                  </div>
                </article>
              ))
            )}
          </div>
          {sorted.length > visible.length && (
            <div className="border-t border-slate-100 p-4 text-center">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setLimit(limit + PAGE)}
              >
                Show {Math.min(PAGE, sorted.length - visible.length)} more
              </button>
            </div>
          )}
        </section>
        <div className="space-y-5">
          <div className="panel panel-pad">
            <SectionHeading title="Local knowledge matters" as="h2" />
            <p className="text-sm leading-6 text-slate-600">
              Observations help people understand changing street-level
              conditions.{" "}
              {reportMode === "api"
                ? "Reports are stored by the configured report service."
                : "Demo entries are stored only in this browser tab."}
            </p>
          </div>
          <div className="panel panel-pad">
            <SectionHeading title="What to report" />
            <ul className="space-y-3 text-sm text-slate-700">
              {[
                "Approximate water depth",
                "The nearest listed location",
                "Whether a storm drain looks blocked",
                "An optional photo (preview only)",
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <Check
                    className="mt-0.5 shrink-0 text-emerald-700"
                    size={15}
                    aria-hidden="true"
                  />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
