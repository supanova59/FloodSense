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
  Thermometer,
  TriangleAlert,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { useLiveWeather } from "../lib/useLiveWeather";
import { ALERT_LABEL, ALERT_RANK, buildAlert } from "../lib/weather";
import { NEIGHBOURHOODS, getNeighbourhood } from "../lib/neighbourhood";
import { WeatherNow } from "./WeatherPanel";
import { levelStyle } from "./AlertCenter";
import NeighbourhoodGuide, {
  OfflineStreets,
  LocalReports,
} from "./NeighbourhoodGuide";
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

type Area = { slug: string; name: string; lat?: number; lng?: number };
type ServiceMode = "connecting" | "online" | "offline";
const LOCAL_AREAS: Area[] = NEIGHBOURHOODS.map((a) => ({
  slug: a.slug,
  name: a.name,
  lat: a.lat,
  lng: a.lng,
}));
// Free backend hosts sleep when idle; keep retrying in the background while offline.
const RETRY_DELAYS = [15000, 30000, 60000, 120000];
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
  let data: { message?: string } | null = null;
  if (res.status !== 204) {
    try {
      data = await res.json();
    } catch {
      // Hosting platforms return HTML error pages on gateway timeouts.
      throw new Error(
        res.ok
          ? "Unexpected response from the neighbourhood service."
          : `Neighbourhood service is not responding (${res.status}).`,
      );
    }
  }
  if (!res.ok)
    throw new Error(data?.message || `Request failed (${res.status})`);
  return data as T;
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
  const { t, tx, locale } = useT();
  const { liveArea, setArea, mode, setMode, now, notify } = useApp();
  const router = useRouter();
  const openReports = () => router.push("/reports");
  const [service, setService] = useState<ServiceMode>("connecting");
  const [serviceNote, setServiceNote] = useState("");
  const [retryIn, setRetryIn] = useState<number | null>(null);
  const [failures, setFailures] = useState(0);
  const [picked, setPicked] = useState(liveArea);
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
  const area = areas.some((a) => a.slug === picked)
    ? picked
    : (areas[0]?.slug ?? "");
  const chooseArea = (id: string) => {
    setPicked(id);
    setArea(id);
  };

  const connect = useCallback(async () => {
    try {
      const r = await api<{
        data: (Area & { coordinates?: { lat: number; lng: number } })[];
      }>("areas");
      const merged = r.data.map((a) => {
        const local = getNeighbourhood(a.slug);
        return {
          slug: a.slug,
          name: a.name,
          lat: a.coordinates?.lat ?? local?.lat,
          lng: a.coordinates?.lng ?? local?.lng,
        };
      });
      if (!merged.length) throw new Error("No areas have been imported yet.");
      setAreas(merged);
      setService("online");
      setServiceNote("");
      setRetryIn(null);
      setFailures(0);
      if (hasSessionHint())
        api<{ user: User }>("auth/me")
          .then((u) => setUser(u.user))
          .catch(() => {});
      return true;
    } catch (e) {
      setService("offline");
      setServiceNote(e instanceof Error ? e.message : "Service unavailable.");
      setFailures((n) => n + 1);
      setAreas(LOCAL_AREAS);
      setLoading(false);
      return false;
    }
  }, []);
  useEffect(() => {
    void connect();
  }, [connect]);
  // Background reconnect with backoff while the service is offline.
  useEffect(() => {
    if (
      service !== "offline" ||
      failures < 1 ||
      failures > RETRY_DELAYS.length
    ) {
      setRetryIn(null);
      return;
    }
    const delay = RETRY_DELAYS[failures - 1];
    setRetryIn(Math.round(delay / 1000));
    const timer = setTimeout(() => void connect(), delay);
    return () => clearTimeout(timer);
  }, [service, failures, connect]);
  const weatherPoints = useMemo(
    () =>
      areas
        .filter((a) => a.lat !== undefined && a.lng !== undefined)
        .map((a) => ({ id: a.slug, lat: a.lat!, lng: a.lng! })),
    [areas],
  );
  const weather = useLiveWeather(weatherPoints);
  const areaInfo = areas.find((a) => a.slug === area);
  const areaName = areaInfo?.name ?? area;
  const areaWeather = weather.data[area];
  const areaAlert = areaWeather ? buildAlert(areaWeather, areaName) : undefined;
  const alertRank = areaAlert ? ALERT_RANK[areaAlert.level] : 0;
  const localArea = getNeighbourhood(area);

  useEffect(() => {
    setAlerts([]);
    const url = process.env.NEXT_PUBLIC_STREET_SOCKET_URL;
    if (service !== "online") {
      setConnection(
        service === "offline"
          ? "Reference mode · live weather active"
          : "Connecting to neighbourhood service…",
      );
      return;
    }
    if (!url || !area) {
      setConnection("Periodic updates");
      return;
    }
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
    socket.on(
      "areaAlert",
      (event: {
        areaSlug: string;
        timestamp: string;
        report?: Report;
        type: string;
      }) => {
        if (event.areaSlug !== area) return;
        setAlerts((items) => [event, ...items].slice(0, 10));
        setRefreshTick((n) => n + 1);
      },
    );
    return () => {
      socket.emit("leaveArea", area);
      socket.disconnect();
    };
  }, [area, service]);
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
    if (!area || service !== "online") {
      setDashboard(null);
      return;
    }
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
          if (!alive) return;
          // The service went away (e.g. host went to sleep): use reference mode.
          setService("offline");
          setServiceNote(e.message);
          setFailures((n) => n + 1);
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
  }, [area, refreshTick, service]);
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
    if (service !== "online") return openReports();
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
        t(
          "Report saved for review. It will affect street conditions after approval.",
        ),
      );
      await refreshPersonal();
    });
  }
  async function moderate(id: string, status: string) {
    await api(`reports/${id}/status`, "PATCH", { status });
    await refreshPersonal();
    if (area) setDashboard(await api<Dashboard>(`areas/${area}`));
    notify(
      status === "confirmed" ? t("Report confirmed.") : t("Report rejected."),
    );
  }
  const rainfall =
    dashboard?.weather.rainfallMmPerHr != null
      ? `${dashboard.weather.rainfallMmPerHr} mm/h`
      : areaWeather
        ? `${areaWeather.rateMmHr.toFixed(1)} mm/h`
        : null;
  const rainSource =
    dashboard?.weather.rainfallMmPerHr != null
      ? dashboard.weather.source
      : areaWeather
        ? "Open-Meteo"
        : dashboard?.weather.source;
  const refreshAll = () => {
    weather.refresh();
    if (service === "online") setRefreshTick((n) => n + 1);
    else void connect();
  };
  const tiles =
    service === "offline"
      ? [
          {
            label: "Key streets",
            value: localArea?.streets.length ?? 0,
            icon: MapPin,
          },
          {
            label: "Weather alert",
            value: areaAlert ? t(ALERT_LABEL[areaAlert.level]) : "—",
            icon: TriangleAlert,
          },
          { label: "Rain now", value: rainfall ?? "—", icon: CloudRain },
          {
            label: "Temperature",
            value: areaWeather ? `${areaWeather.tempC.toFixed(1)}°C` : "—",
            icon: Thermometer,
          },
        ]
      : [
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
        ];
  return (
    <>
      <PageHeader
        title={t("My neighbourhood")}
        sub={t(
          "Street conditions, local observations and area alerts in one place.",
        )}
        actions={
          <>
            <button
              className="btn-secondary"
              disabled={busy || !area}
              onClick={refreshAll}
            >
              <RefreshCw size={15} aria-hidden="true" />
              {t("Refresh")}
            </button>
            <button className="btn-primary" onClick={startReport}>
              <Plus size={16} aria-hidden="true" />
              {t("Report a condition")}
            </button>
          </>
        }
      />
      <section className="space-y-5" aria-label={t("Neighbourhood conditions")}>
        {mode === "simulation" && (
          <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
            {t(
              "This page always shows live neighbourhood data, even in Simulation.",
            )}{" "}
            <button
              className="font-semibold text-blue-700 underline"
              onClick={() => setMode("live")}
            >
              {t("Switch to Live")}
            </button>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="live-area" className="sr-only">
            {t("Area")}
          </label>
          <select
            id="live-area"
            className="field max-w-xs"
            value={area}
            onChange={(e) => chooseArea(e.target.value)}
            disabled={!areas.length}
          >
            {!areas.length && <option value="">{t("Loading areas…")}</option>}
            {areas.map((a) => (
              <option key={a.slug} value={a.slug}>
                {t(a.name)}
              </option>
            ))}
          </select>
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold ${service === "offline" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-blue-100 bg-blue-50 text-blue-900"}`}
          >
            <Radio size={14} aria-hidden="true" />
            {t(connection)}
          </span>
        </div>
        {service === "offline" && (
          <div
            role="status"
            className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          >
            <p className="font-bold">
              {t("Live street reports are temporarily unavailable.")}
            </p>
            <p className="mt-1 text-xs leading-5">
              {tx(serviceNote)}{" "}
              {t(
                "Showing neighbourhood reference data with live weather, alerts, helplines and BBMP flood-prone locations instead.",
              )}{" "}
              {retryIn !== null
                ? t("Reconnecting automatically in about {s} s.", {
                    s: retryIn,
                  })
                : t("Automatic reconnection paused.")}
            </p>
            <button
              className="mt-1 min-h-11 text-xs font-bold underline"
              onClick={() => void connect()}
            >
              {t("Try to reconnect now")}
            </button>
          </div>
        )}
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            {tx(error)}
          </p>
        )}
        <section
          className="panel space-y-4 p-5"
          aria-labelledby="area-weather-title"
        >
          <h2 id="area-weather-title" className="text-base font-extrabold">
            {areaName
              ? t("Weather in {place}", { place: t(areaName) })
              : t("Weather in this area")}
          </h2>
          {areaAlert && alertRank >= ALERT_RANK.advisory && (
            <div
              role="alert"
              className={`rounded-xl border p-3 text-xs ${levelStyle[areaAlert.level]}`}
            >
              <p className="font-bold">{tx(areaAlert.title)}</p>
              <p className="mt-1">{areaAlert.reasons.map(tx).join(" · ")}</p>
              <p className="mt-1">{tx(areaAlert.advice)}</p>
            </div>
          )}
          {areaWeather ? (
            <WeatherNow
              place={areaName}
              weather={areaWeather}
              alert={areaAlert}
            />
          ) : (
            <p className="text-xs text-slate-600">
              {weather.status === "loading"
                ? t("Loading live weather…")
                : weather.error
                  ? tx(weather.error)
                  : t("Live weather unavailable for this area.")}
            </p>
          )}
        </section>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {tiles.map(({ label, value, icon: Icon }) => (
            <div className="panel px-5 py-4" key={label}>
              <Icon
                size={19}
                className="mb-3 text-blue-700"
                aria-hidden="true"
              />
              <p className="text-xs text-slate-600">{t(label)}</p>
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
                {t("Street conditions")}
              </h2>
              {dashboard &&
                (dashboard.dataMode === "synthetic" ||
                isSampleSource(dashboard.weather.source) ? (
                  <span className="status-pill status-watch">
                    {t("Sample data")}
                  </span>
                ) : (
                  <span className="status-pill status-low">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-emerald-600"
                    />
                    {t("Live")} ·{" "}
                    {dashboard.weather.source
                      ? t(dashboard.weather.source)
                      : t("community reports")}
                  </span>
                ))}
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {service === "offline"
                ? t(
                    "Outlooks combine live rainfall for the area with the type of road. They are guidance, not observations. Not a safe-travel guarantee.",
                  )
                : t(
                    "From moderated community reports, valid for 24 hours. Unknown means no current observation. Not a safe-travel guarantee.",
                  )}
              {dashboard?.dataMode === "synthetic" &&
                ` ${t("Demo: synthetic sample data.")}`}
              {rainfall &&
                ` ${t("Rainfall {rain} · {source}.", { rain: rainfall, source: t(rainSource ?? "") })}`}
            </p>
          </div>
          {service === "offline" && localArea && (
            <OfflineStreets
              area={localArea}
              alertRank={areaAlert ? alertRank : null}
            />
          )}
          {loading && !dashboard && service !== "offline" && (
            <>
              <p role="status" className="sr-only">
                {t("Loading conditions…")}
              </p>
              <StreetSkeleton />
            </>
          )}
          {!loading && !areas.length && !error && (
            <p className="text-sm">{t("No areas have been imported yet.")}</p>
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
                      value: `${s.estimatedFloodTimeMins} ${t("min")}`,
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
                          <h3 className="font-bold" translate="no">
                            {s.name}
                          </h3>
                          <p
                            className="mt-0.5 text-xs text-slate-600"
                            translate="no"
                          >
                            {s.landmark}
                          </p>
                        </div>
                        <span
                          className={`status-pill shrink-0 ${statusStyle[s.floodStatus] ?? "status-unknown"}`}
                        >
                          {t(
                            s.floodStatus.charAt(0) +
                              s.floodStatus
                                .slice(1)
                                .replaceAll("_", " ")
                                .toLowerCase(),
                          )}
                        </span>
                      </div>
                      <p className="mt-3 flex items-center gap-2 text-sm">
                        {s.currentWaterDepthCm === null ? (
                          <span className="text-slate-600">
                            {t("No current reading")}
                          </span>
                        ) : (
                          <>
                            <DepthBadge cm={s.currentWaterDepthCm} />
                            {t("reported water depth")}
                          </>
                        )}
                      </p>
                      {facts.length > 0 && (
                        <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 rounded-lg bg-slate-50 p-3 text-xs">
                          {facts.map((f) => (
                            <div key={f.label}>
                              <dt className="text-slate-600">{t(f.label)}</dt>
                              <dd className="font-bold">{f.value}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      {s.potholes.length > 0 && (
                        <details className="mt-2 text-xs">
                          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-blue-700">
                            {t("Pothole details")}
                          </summary>
                          {s.potholes.map((p, i) => (
                            <p className="mt-1" key={i}>
                              <span translate="no">{p.landmark}</span> ·{" "}
                              {t("{cm} cm example depth", {
                                cm: p.estimatedDepthCm,
                              })}{" "}
                              ·{" "}
                              {t(
                                p.dangerRating.charAt(0) +
                                  p.dangerRating
                                    .slice(1)
                                    .replaceAll("_", " ")
                                    .toLowerCase(),
                              )}
                            </p>
                          ))}
                        </details>
                      )}
                      <p className="mt-3 text-xs text-slate-600">
                        {t("Source: {source}", { source: t(s.source) })}
                        {s.observedAt
                          ? ` · ${relativeTime(s.observedAt, now || Date.now(), locale)}`
                          : ""}
                        {dashboard.dataMode === "synthetic" &&
                          facts.length > 0 &&
                          ` · ${t("sample values, not measurements")}`}
                      </p>
                    </article>
                  );
                })}
              </div>
              {!dashboard.streets.length && (
                <p className="text-sm">
                  {t("No streets registered for this area.")}
                </p>
              )}
            </>
          )}
        </section>
        <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
          <section className="panel p-5">
            <h2 className="text-base font-extrabold text-slate-800">
              {t("Community observations")}
            </h2>
            {service === "offline" ? (
              <LocalReports
                zone={localArea?.overviewZone}
                onOpenReports={openReports}
              />
            ) : (
              <p className="mt-1 text-xs text-slate-600">
                {t("Confirmed observations for the selected area.")}
              </p>
            )}
            {dashboard && !dashboard.reports.length && (
              <p className="mt-4 text-sm text-slate-600">
                {t("No active observations in this area.")}
              </p>
            )}
            {dashboard?.reports.map((r) => (
              <article
                key={r.id}
                className="mt-4 border-t border-slate-100 pt-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-bold" translate="no">
                    {r.streetName}
                  </h3>
                  <DepthBadge cm={r.reportedWaterDepthCm} />
                </div>
                <p className="mt-1 text-sm text-slate-700" translate="no">
                  {r.description}
                </p>
                <p className="mt-2 text-xs text-slate-600">
                  {t(r.source)} ·{" "}
                  {relativeTime(r.createdAt, now || Date.now(), locale)}
                </p>
              </article>
            ))}
          </section>
          <section className="panel p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-800">
                  {t("Area alert stream")}
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  {t(
                    "Weather alerts and new events for this area during your visit.",
                  )}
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
                      notify(t("Synthetic cloudburst saved for this area."));
                    })
                  }
                >
                  <CloudRain size={15} aria-hidden="true" />
                  {t("Simulate cloudburst")}
                </button>
              )}
            </div>
            <div aria-live="polite">
              {areaAlert && (
                <article
                  className={`mt-4 rounded-lg border p-3 ${levelStyle[areaAlert.level]}`}
                >
                  <h3 className="text-sm font-bold">
                    {t(ALERT_LABEL[areaAlert.level])} · {t("weather")}
                  </h3>
                  <p className="mt-1 text-sm">
                    {areaAlert.reasons.length
                      ? areaAlert.reasons.map(tx).join(" · ")
                      : `${t(areaWeather?.condition ?? "")}. ${t("No significant rain expected in the next 6 hours.")}`}
                  </p>
                  <p className="mt-2 text-xs">
                    Open-Meteo ·{" "}
                    {areaWeather
                      ? relativeTime(
                          new Date(areaWeather.observedAt).toISOString(),
                          now || Date.now(),
                          locale,
                        )
                      : ""}
                  </p>
                </article>
              )}
              {!alerts.length && (
                <p className="mt-4 text-sm text-slate-600">
                  {service === "offline"
                    ? t(
                        "Community alerts resume when the neighbourhood service reconnects.",
                      )
                    : t(
                        "No new community alerts. Confirmed reports and demo cloudbursts appear here when alerts are connected.",
                      )}
                </p>
              )}
              {alerts.map((event, i) => (
                <article
                  key={event.timestamp + i}
                  className="mt-4 rounded-lg bg-blue-50 p-3"
                >
                  <h3 className="text-sm font-bold" translate="no">
                    {event.report?.streetName || t("Area update")}
                  </h3>
                  <p className="mt-1 text-sm" translate="no">
                    {event.report?.description || event.type}
                  </p>
                  <p className="mt-2 text-xs text-slate-600">
                    {relativeTime(event.timestamp, now || Date.now(), locale)}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
        <NeighbourhoodGuide
          area={localArea}
          areaName={areaName}
          alertRank={alertRank}
        />
        {service === "offline" && (
          <section className="panel p-5 text-sm text-slate-700">
            <h2 className="text-base font-extrabold text-slate-800">
              {t("Report an observation")}
            </h2>
            <p className="mt-2">
              {t(
                "Signing in and moderated street reports need the neighbourhood service, which is reconnecting. You can still add an observation in",
              )}{" "}
              <button
                className="min-h-11 font-semibold text-blue-700 underline"
                onClick={openReports}
              >
                {t("Community reports")}
              </button>
              {t(
                ", or call 1533 to report waterlogging to the civic authority.",
              )}
            </p>
          </section>
        )}
        {user && service === "online" && (
          <>
            <section
              className="panel space-y-4 p-5"
              aria-labelledby="report-form-title"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="report-form-title" className="text-lg font-extrabold">
                  {t("Report an observation")}
                  <span className="block text-sm font-normal text-slate-600">
                    {t("Signed in as {name}", { name: user.name })}
                    {user.role === "admin" ? ` · ${t("reviewer")}` : ""}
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
                  {t("Sign out")}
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
                    {t("Street")}
                  </label>
                  <select
                    id="street-id"
                    name="streetId"
                    className="field"
                    required
                    defaultValue=""
                  >
                    <option value="" disabled>
                      {t("Select street")}
                    </option>
                    {dashboard?.streets.map((s) => (
                      <option key={s.id} value={s.id} translate="no">
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="report-type" className="field-label">
                    {t("Observation type")}
                  </label>
                  <select id="report-type" name="reportType" className="field">
                    <option value="FLOODING">{t("Flooding")}</option>
                    <option value="POTHOLE">{t("Pothole")}</option>
                    <option value="DRAIN_BLOCKAGE">
                      {t("Drain blockage")}
                    </option>
                    <option value="TRAFFIC_STUCK">{t("Traffic stuck")}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="water-depth" className="field-label">
                    {t("Observed water depth (cm)")}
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
                    {t("Description")}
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
                  {t("Submit for review")}
                </button>
                <ReportCategoryAssistant />
              </form>
            </section>
            <section className="panel p-5">
              <h2 className="text-lg font-extrabold">{t("My submissions")}</h2>
              {mine.length ? (
                <ul className="mt-2 divide-y divide-slate-100">
                  {mine.map((r) => (
                    <li
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                    >
                      <span>
                        <span translate="no">{r.streetName}</span> ·{" "}
                        {r.reportedWaterDepthCm} cm
                      </span>
                      <span className="status-pill status-unknown">
                        {t(
                          r.status.charAt(0).toUpperCase() + r.status.slice(1),
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-slate-600">
                  {t("No reports yet.")}
                </p>
              )}
            </section>
            {user.role === "admin" && (
              <section className="panel p-5">
                <h2 className="text-lg font-extrabold">
                  {t("Review pending reports")}
                </h2>
                {!pending.length && (
                  <p className="mt-3 text-sm text-slate-600">
                    {t("No reports awaiting review.")}
                  </p>
                )}
                {pending.map((r) => (
                  <article
                    key={r.id}
                    className="mt-4 space-y-2 border-t border-slate-200 pt-4"
                  >
                    <h3 className="font-bold">
                      <span translate="no">{r.streetName}</span> ·{" "}
                      {r.reportedWaterDepthCm} cm
                    </h3>
                    <p className="text-sm" translate="no">
                      {r.description}
                    </p>
                    <div className="flex gap-3">
                      <button
                        className="btn-primary"
                        disabled={busy}
                        onClick={() =>
                          void action(() => moderate(r.id, "confirmed"))
                        }
                      >
                        {t("Confirm")}
                      </button>
                      <button
                        className="btn-secondary"
                        disabled={busy}
                        onClick={() =>
                          void action(() => moderate(r.id, "rejected"))
                        }
                      >
                        {t("Reject")}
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
            notify(t("Signed in as {name}.", { name: u.name }));
          }}
        />
      )}
    </>
  );
}
