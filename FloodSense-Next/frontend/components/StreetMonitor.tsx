"use client";
import ReportCategoryAssistant from "./ReportCategoryAssistant";
import { io } from "socket.io-client";
import {
  CloudRain,
  Droplets,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  Radio,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useApp } from "./AppProvider";
import AuthDialog, { type User } from "./AuthDialog";
import dynamic from "next/dynamic";

const StreetMap = dynamic(() => import("./StreetMap"), {
  ssr: false,
  loading: () => (
    <div className="skeleton h-[300px] w-full" aria-hidden="true" />
  ),
});
import { DepthBadge, PageHeader } from "./ui";
import { relativeTime } from "../lib/storage";
import { isSampleSource } from "../lib/live";
import { useT } from "./I18n";

type Area = { slug: string; name: string };
type Report = {
  id: string;
  streetName: string;
  description: string;
  status: string;
  reportedWaterDepthCm: number;
  source: string;
  createdAt: string;
};
type Street = {
  id: string;
  name: string;
  coordinates?: { lat: number; lng: number } | null;
  currentWaterDepthCm: number | null;
  floodStatus: string;
  source: string;
  observedAt: string | null;
  landmark: string;
  drainageHealthScore: number | null;
  estimatedFloodTimeMins: number | null;
  potholes: {
    landmark: string;
    estimatedDepthCm: number;
    dangerRating: string;
  }[];
};
type Dashboard = {
  dataMode: string;
  simulationEnabled: boolean;
  summary: {
    totalMonitoredStreets: number;
    floodedOrImpassableCount: number;
    activeAreaReports: number;
  };
  streets: Street[];
  reports: Report[];
  weather: { source: string; rainfallMmPerHr: number | null };
};
async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const res = await fetch(`/api/street/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = res.status === 204 ? null : await res.json();
  if (!res.ok) throw new Error(data?.message || "Request failed");
  return data;
}

// Set by the proxy next to the HttpOnly session cookie so the page only asks
// "who am I?" when a session exists (avoids a 401 for every signed-out visit).
const hasSessionHint = () =>
  document.cookie.split("; ").includes("floodsense_signed_in=1");

const statusStyle: Record<string, string> = {
  CLEAR: "status-low",
  WATERLOGGED: "status-watch",
  FLOODED: "status-high",
  IMPASSABLE: "status-high",
};

function StreetSkeleton() {
  return (
    <div className="grid gap-3 md:grid-cols-2" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="rounded-xl border border-slate-200 p-4">
          <div className="skeleton h-4 w-2/5" />
          <div className="skeleton mt-2 h-3 w-3/5" />
          <div className="skeleton mt-4 h-6 w-1/3" />
          <div className="skeleton mt-4 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export default function StreetMonitor() {
  const { t } = useT();
  const { liveArea, setArea, mode, setMode, now, notify } = useApp();
  const [refreshTick, setRefreshTick] = useState(0);
  const [connection, setConnection] = useState("Periodic updates");
  const [alerts, setAlerts] = useState<
    { timestamp: string; report?: Report; type: string }[]
  >([]);
  const [areas, setAreas] = useState<Area[]>([]),
    [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [user, setUser] = useState<User | null>(null),
    [mine, setMine] = useState<Report[]>([]),
    [pending, setPending] = useState<Report[]>([]);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [authOpen, setAuthOpen] = useState(false),
    [loading, setLoading] = useState(true);
  const formRef = useRef<HTMLFormElement>(null);
  const focusForm = useRef(false);
  const area = areas.some((a) => a.slug === liveArea)
    ? liveArea
    : (areas[0]?.slug ?? "");

  useEffect(() => {
    let alive = true;
    api<{ data: Area[] }>("areas")
      .then((r) => {
        if (alive) setAreas(r.data);
      })
      .catch((e) => {
        if (alive) {
          setError(e.message);
          setLoading(false);
        }
      });
    if (hasSessionHint())
      api<{ user: User }>("auth/me")
        .then((r) => {
          if (alive) setUser(r.user);
        })
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    setAlerts([]);
    const url = process.env.NEXT_PUBLIC_STREET_SOCKET_URL;
    if (!url || !area) return;
    const socket = io(url, { transports: ["websocket"] });
    setConnection("Connecting alerts…");
    socket.on("connect", () => {
      socket.emit("joinArea", area);
      setConnection("Area alerts connected");
      setRefreshTick((n) => n + 1);
    });
    socket.on("disconnect", () =>
      setConnection("Reconnecting · periodic updates active"),
    );
    socket.on("connect_error", () =>
      setConnection("Alerts unavailable · periodic updates active"),
    );
    socket.on("areaAlert", (event) => {
      if (event.areaSlug !== area) return;
      setAlerts((items) => [event, ...items].slice(0, 10));
      setRefreshTick((n) => n + 1);
    });
    return () => {
      socket.emit("leaveArea", area);
      socket.disconnect();
    };
  }, [area]);
  const refreshPersonal = useCallback(async () => {
    if (!user) return;
    setMine((await api<{ data: Report[] }>("reports/mine")).data);
    if (user.role === "admin")
      setPending((await api<{ data: Report[] }>("reports/pending")).data);
  }, [user]);
  useEffect(() => {
    refreshPersonal().catch((e) => setError(e.message));
  }, [refreshPersonal]);
  useEffect(() => {
    if (!area) return;
    let alive = true;
    setDashboard(null);
    setLoading(true);
    const refresh = () =>
      api<Dashboard>(`areas/${area}`)
        .then((d) => {
          if (alive) {
            setDashboard(d);
            setError("");
          }
        })
        .catch((e) => {
          if (alive) setError(e.message);
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 15000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [area, refreshTick]);
  useEffect(() => {
    if (!user || !focusForm.current) return;
    focusForm.current = false;
    formRef.current?.scrollIntoView({ block: "center" });
    formRef.current?.querySelector<HTMLElement>("select, input")?.focus();
  }, [user]);
  async function action(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  function startReport() {
    if (user) {
      formRef.current?.scrollIntoView({ block: "center" });
      formRef.current?.querySelector<HTMLElement>("select, input")?.focus();
    } else setAuthOpen(true);
  }
  function report(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    void action(async () => {
      await api("reports", "POST", {
        ...fields,
        areaSlug: area,
        reportedWaterDepthCm: Number(fields.reportedWaterDepthCm),
      });
      form.reset();
      notify(
        "Report saved for review. It will affect street conditions after approval.",
      );
      await refreshPersonal();
    });
  }
  async function moderate(id: string, status: string) {
    await api(`reports/${id}/status`, "PATCH", { status });
    await refreshPersonal();
    if (area) setDashboard(await api<Dashboard>(`areas/${area}`));
    notify(`Report ${status}.`);
  }
  const rainfall =
    dashboard?.weather.rainfallMmPerHr == null
      ? null
      : `${dashboard.weather.rainfallMmPerHr} mm/h`;
  return (
    <>
      <PageHeader
        title={t("nav.neighbourhood")}
        sub="Street conditions, local observations and area alerts in one place."
        actions={
          <>
            <button
              className="btn-secondary"
              disabled={busy || !area}
              onClick={() => setRefreshTick((n) => n + 1)}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Refresh
            </button>
            <button className="btn-primary" onClick={startReport}>
              <Plus size={16} aria-hidden="true" />
              {t("action.report")}
            </button>
          </>
        }
      />
      <section className="space-y-5" aria-label="Neighbourhood conditions">
        {mode === "simulation" && (
          <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
            This page always shows the live neighbourhood service, even in
            Simulation.{" "}
            <button
              className="font-semibold text-blue-700 underline"
              onClick={() => setMode("live")}
            >
              Switch to Live
            </button>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="live-area" className="sr-only">
            Area
          </label>
          <select
            id="live-area"
            className="field max-w-xs"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            disabled={!areas.length}
          >
            {!areas.length && <option value="">Loading areas…</option>}
            {areas.map((a) => (
              <option key={a.slug} value={a.slug}>
                {a.name}
              </option>
            ))}
          </select>
          <span className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-900">
            <Radio size={14} aria-hidden="true" />
            {connection}
          </span>
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            {error}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            {
              label: "Monitored streets",
              value: dashboard?.summary.totalMonitoredStreets,
              icon: MapPin,
            },
            {
              label: "Flooded / impassable",
              value: dashboard?.summary.floodedOrImpassableCount,
              icon: Droplets,
            },
            {
              label: "Rainfall",
              value: dashboard ? (rainfall ?? "—") : undefined,
              icon: CloudRain,
            },
            {
              label: "Active observations",
              value: dashboard?.summary.activeAreaReports,
              icon: MessageSquare,
            },
          ].map(({ label, value, icon: Icon }) => (
            <div className="panel px-5 py-4" key={label}>
              <Icon
                size={19}
                className="mb-3 text-blue-700"
                aria-hidden="true"
              />
              <p className="text-xs text-slate-600">{label}</p>
              {value === undefined ? (
                <div className="skeleton mt-2 h-7 w-16" aria-hidden="true" />
              ) : (
                <p className="mt-1 text-2xl font-extrabold text-slate-800">
                  {value}
                </p>
              )}
            </div>
          ))}
        </div>
        <section
          className="panel space-y-4 p-5"
          aria-labelledby="streets-title"
        >
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="streets-title" className="text-base font-extrabold">
                Street conditions
              </h2>
              {dashboard &&
                (dashboard.dataMode === "synthetic" ||
                isSampleSource(dashboard.weather.source) ? (
                  <span className="status-pill status-watch">Sample data</span>
                ) : (
                  <span className="status-pill status-low">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-emerald-600"
                    />
                    Live · {dashboard.weather.source || "community reports"}
                  </span>
                ))}
            </div>
            <p className="mt-1 text-xs text-slate-600">
              From moderated community reports, valid for 24 hours. Unknown
              means no current observation. Not a safe-travel guarantee.
              {dashboard?.dataMode === "synthetic" &&
                " Demo: synthetic sample data."}
              {rainfall &&
                ` Rainfall ${rainfall} · ${dashboard?.weather.source}.`}
            </p>
          </div>
          {loading && !dashboard && (
            <>
              <p role="status" className="sr-only">
                Loading conditions…
              </p>
              <StreetSkeleton />
            </>
          )}
          {!loading && !areas.length && !error && (
            <p className="text-sm">No areas have been imported yet.</p>
          )}
          {dashboard && (
            <>
              {dashboard.streets.some((s) => s.coordinates) && (
                <StreetMap
                  streets={dashboard.streets}
                  onSelect={(id) => {
                    const card = document.getElementById(`street-${id}`);
                    const reduce = window.matchMedia(
                      "(prefers-reduced-motion: reduce)",
                    ).matches;
                    card?.scrollIntoView({
                      behavior: reduce ? "auto" : "smooth",
                      block: "center",
                    });
                    card?.focus({ preventScroll: true });
                  }}
                />
              )}
              <div className="grid gap-3 md:grid-cols-2">
                {dashboard.streets.map((s) => {
                  const facts = [
                    s.drainageHealthScore !== null && {
                      label: "Drainage score",
                      value: `${s.drainageHealthScore}/100`,
                    },
                    dashboard.dataMode === "synthetic" && {
                      label: "Potholes",
                      value: String(s.potholes.length),
                    },
                    s.estimatedFloodTimeMins !== null && {
                      label: "Formula ETA",
                      value: `${s.estimatedFloodTimeMins} min`,
                    },
                  ].filter(Boolean) as { label: string; value: string }[];
                  return (
                    <article
                      id={`street-${s.id}`}
                      tabIndex={-1}
                      className="scroll-mt-36 rounded-xl border border-slate-200 p-4 outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
                      key={s.id}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-bold">{s.name}</h3>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {s.landmark}
                          </p>
                        </div>
                        <span
                          className={`status-pill shrink-0 ${statusStyle[s.floodStatus] ?? "status-unknown"}`}
                        >
                          {s.floodStatus.charAt(0) +
                            s.floodStatus
                              .slice(1)
                              .replaceAll("_", " ")
                              .toLowerCase()}
                        </span>
                      </div>
                      <p className="mt-3 flex items-center gap-2 text-sm">
                        {s.currentWaterDepthCm === null ? (
                          <span className="text-slate-600">
                            No current reading
                          </span>
                        ) : (
                          <>
                            <DepthBadge cm={s.currentWaterDepthCm} />
                            reported water depth
                          </>
                        )}
                      </p>
                      {facts.length > 0 && (
                        <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 rounded-lg bg-slate-50 p-3 text-xs">
                          {facts.map((f) => (
                            <div key={f.label}>
                              <dt className="text-slate-600">{f.label}</dt>
                              <dd className="font-bold">{f.value}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      {s.potholes.length > 0 && (
                        <details className="mt-2 text-xs">
                          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-blue-700">
                            Pothole details
                          </summary>
                          {s.potholes.map((p, i) => (
                            <p className="mt-1" key={i}>
                              {p.landmark} · {p.estimatedDepthCm} cm example
                              depth · {p.dangerRating.replaceAll("_", " ")}
                            </p>
                          ))}
                        </details>
                      )}
                      <p className="mt-3 text-xs text-slate-600">
                        Source: {s.source}
                        {s.observedAt
                          ? ` · ${relativeTime(s.observedAt, now || Date.now())}`
                          : ""}
                        {dashboard.dataMode === "synthetic" &&
                          facts.length > 0 &&
                          " · sample values, not measurements"}
                      </p>
                    </article>
                  );
                })}
              </div>
              {!dashboard.streets.length && (
                <p className="text-sm">No streets registered for this area.</p>
              )}
            </>
          )}
        </section>
        <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
          <section className="panel p-5">
            <h2 className="text-base font-extrabold text-slate-800">
              Community observations
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Confirmed observations for the selected area.
            </p>
            {dashboard && !dashboard.reports.length && (
              <p className="mt-4 text-sm text-slate-600">
                No active observations in this area.
              </p>
            )}
            {dashboard?.reports.map((r) => (
              <article
                key={r.id}
                className="mt-4 border-t border-slate-100 pt-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-bold">{r.streetName}</h3>
                  <DepthBadge cm={r.reportedWaterDepthCm} />
                </div>
                <p className="mt-1 text-sm text-slate-700">{r.description}</p>
                <p className="mt-2 text-xs text-slate-600">
                  {r.source} · {relativeTime(r.createdAt, now || Date.now())}
                </p>
              </article>
            ))}
          </section>
          <section className="panel p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-800">
                  Area alert stream
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  New events for this area during your visit.
                </p>
              </div>
              {user?.role === "admin" && dashboard?.simulationEnabled && (
                <button
                  className="btn-secondary shrink-0"
                  disabled={busy}
                  onClick={() =>
                    void action(async () => {
                      await api(`ai/simulate-rain/${area}`, "POST", {});
                      setRefreshTick((n) => n + 1);
                      notify("Synthetic cloudburst saved for this area.");
                    })
                  }
                >
                  <CloudRain size={15} aria-hidden="true" />
                  Simulate cloudburst
                </button>
              )}
            </div>
            <div aria-live="polite">
              {!alerts.length && (
                <p className="mt-4 text-sm text-slate-600">
                  No new alerts. Confirmed reports and demo cloudbursts appear
                  here when alerts are connected.
                </p>
              )}
              {alerts.map((event, i) => (
                <article
                  key={event.timestamp + i}
                  className="mt-4 rounded-lg bg-blue-50 p-3"
                >
                  <h3 className="text-sm font-bold">
                    {event.report?.streetName || "Area update"}
                  </h3>
                  <p className="mt-1 text-sm">
                    {event.report?.description || event.type}
                  </p>
                  <p className="mt-2 text-xs text-slate-600">
                    {relativeTime(event.timestamp, now || Date.now())}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
        {user && (
          <>
            <section
              className="panel space-y-4 p-5"
              aria-labelledby="report-form-title"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="report-form-title" className="text-lg font-extrabold">
                  Report an observation
                  <span className="block text-sm font-normal text-slate-600">
                    Signed in as {user.name}
                    {user.role === "admin" ? " · reviewer" : ""}
                  </span>
                </h2>
                <button
                  disabled={busy}
                  className="btn-secondary"
                  onClick={() =>
                    void action(async () => {
                      await api("auth/logout", "POST", {});
                      setUser(null);
                      setMine([]);
                      setPending([]);
                    })
                  }
                >
                  Sign out
                </button>
              </div>
              <form
                ref={formRef}
                key={area}
                onSubmit={report}
                className="grid gap-4 sm:grid-cols-2"
              >
                <div>
                  <label htmlFor="street-id" className="field-label">
                    Street
                  </label>
                  <select
                    id="street-id"
                    name="streetId"
                    className="field"
                    required
                    defaultValue=""
                  >
                    <option value="" disabled>
                      Select street
                    </option>
                    {dashboard?.streets.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="report-type" className="field-label">
                    Observation type
                  </label>
                  <select id="report-type" name="reportType" className="field">
                    <option value="FLOODING">Flooding</option>
                    <option value="POTHOLE">Pothole</option>
                    <option value="DRAIN_BLOCKAGE">Drain blockage</option>
                    <option value="TRAFFIC_STUCK">Traffic stuck</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="water-depth" className="field-label">
                    Observed water depth (cm)
                  </label>
                  <input
                    id="water-depth"
                    name="reportedWaterDepthCm"
                    type="number"
                    step="0.1"
                    min="0"
                    max="200"
                    required
                    className="field"
                  />
                </div>
                <div>
                  <label htmlFor="street-description" className="field-label">
                    Description
                  </label>
                  <textarea
                    id="street-description"
                    className="field"
                    name="description"
                    required
                    maxLength={500}
                  />
                </div>
                <button
                  className="btn-primary"
                  disabled={busy || !dashboard?.streets.length}
                >
                  Submit for review
                </button>
                <ReportCategoryAssistant />
              </form>
            </section>
            <section className="panel p-5">
              <h2 className="text-lg font-extrabold">My submissions</h2>
              {mine.length ? (
                <ul className="mt-2 divide-y divide-slate-100">
                  {mine.map((r) => (
                    <li
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                    >
                      <span>
                        {r.streetName} · {r.reportedWaterDepthCm} cm
                      </span>
                      <span className="status-pill status-unknown">
                        {r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-slate-600">No reports yet.</p>
              )}
            </section>
            {user.role === "admin" && (
              <section className="panel p-5">
                <h2 className="text-lg font-extrabold">
                  Review pending reports
                </h2>
                {!pending.length && (
                  <p className="mt-3 text-sm text-slate-600">
                    No reports awaiting review.
                  </p>
                )}
                {pending.map((r) => (
                  <article
                    key={r.id}
                    className="mt-4 space-y-2 border-t border-slate-200 pt-4"
                  >
                    <h3 className="font-bold">
                      {r.streetName} · {r.reportedWaterDepthCm} cm
                    </h3>
                    <p className="text-sm">{r.description}</p>
                    <div className="flex gap-3">
                      <button
                        className="btn-primary"
                        disabled={busy}
                        onClick={() =>
                          void action(() => moderate(r.id, "confirmed"))
                        }
                      >
                        Confirm
                      </button>
                      <button
                        className="btn-secondary"
                        disabled={busy}
                        onClick={() =>
                          void action(() => moderate(r.id, "rejected"))
                        }
                      >
                        Reject
                      </button>
                    </div>
                  </article>
                ))}
              </section>
            )}
          </>
        )}
      </section>
      {authOpen && (
        <AuthDialog
          onClose={() => setAuthOpen(false)}
          onSignedIn={(u) => {
            focusForm.current = true;
            setAuthOpen(false);
            setUser(u);
            notify(`Signed in as ${u.name}.`);
          }}
        />
      )}
    </>
  );
}
