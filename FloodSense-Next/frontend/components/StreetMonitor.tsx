"use client";
import ReportCategoryAssistant from "./ReportCategoryAssistant";
import { io } from "socket.io-client";
import {
  CloudRain,
  Droplets,
  MapPin,
  MessageSquare,
  RefreshCw,
  Radio,
  Thermometer,
  TriangleAlert,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useLiveWeather } from "../lib/useLiveWeather";
import { ALERT_LABEL, ALERT_RANK, buildAlert } from "../lib/weather";
import { NEIGHBOURHOODS, getNeighbourhood } from "../lib/neighbourhood";
import { WeatherNow } from "./WeatherPanel";
import { levelStyle } from "./AlertCenter";
import NeighbourhoodGuide, {
  OfflineStreets,
  LocalReports,
} from "./NeighbourhoodGuide";
type User = { id: string; name: string; role: "resident" | "admin" };
type Area = { slug: string; name: string; lat?: number; lng?: number };
type Mode = "connecting" | "online" | "offline";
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
export default function StreetMonitor({
  onOpenReports,
}: {
  onOpenReports?: () => void;
}) {
  const [mode, setMode] = useState<Mode>("connecting");
  const [serviceNote, setServiceNote] = useState("");
  const [retryIn, setRetryIn] = useState<number | null>(null);
  const [failures, setFailures] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);
  const [connection, setConnection] = useState("Periodic updates");
  const [alerts, setAlerts] = useState<
    { timestamp: string; report?: Report; type: string }[]
  >([]);
  const [areas, setAreas] = useState<Area[]>([]),
    [area, setArea] = useState(""),
    [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [user, setUser] = useState<User | null>(null),
    [mine, setMine] = useState<Report[]>([]),
    [pending, setPending] = useState<Report[]>([]);
  const [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [register, setRegister] = useState(false),
    [loading, setLoading] = useState(true);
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
      setArea((current) =>
        merged.some((a) => a.slug === current) ? current : merged[0].slug,
      );
      setMode("online");
      setServiceNote("");
      setRetryIn(null);
      setFailures(0);
      api<{ user: User }>("auth/me")
        .then((u) => setUser(u.user))
        .catch(() => {});
      return true;
    } catch (e) {
      setMode("offline");
      setServiceNote(e instanceof Error ? e.message : "Service unavailable.");
      setFailures((n) => n + 1);
      setAreas(LOCAL_AREAS);
      setArea((current) =>
        LOCAL_AREAS.some((a) => a.slug === current)
          ? current
          : LOCAL_AREAS[0].slug,
      );
      return false;
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void connect();
  }, [connect]);
  // Background reconnect with backoff while the service is offline.
  useEffect(() => {
    if (mode !== "offline" || failures < 1 || failures > RETRY_DELAYS.length) {
      setRetryIn(null);
      return;
    }
    const delay = RETRY_DELAYS[failures - 1];
    setRetryIn(Math.round(delay / 1000));
    const timer = setTimeout(() => void connect(), delay);
    return () => clearTimeout(timer);
  }, [mode, failures, connect]);
  const weatherPoints = useMemo(
    () =>
      areas
        .filter((a) => a.lat !== undefined && a.lng !== undefined)
        .map((a) => ({
          id: a.slug,
          lat: a.lat as number,
          lng: a.lng as number,
        })),
    [areas],
  );
  const weather = useLiveWeather(weatherPoints);
  const areaInfo = areas.find((a) => a.slug === area);
  const areaWeather = weather.data[area];
  const areaAlert = areaWeather
    ? buildAlert(areaWeather, areaInfo?.name ?? area)
    : undefined;
  useEffect(() => {
    setAlerts([]);
    const url = process.env.NEXT_PUBLIC_STREET_SOCKET_URL;
    if (mode !== "online") {
      setConnection(
        mode === "offline"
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
    setConnection("Connecting alerts...");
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
  }, [area, mode]);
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
    if (!area || mode !== "online") {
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
          // The service went away (e.g. host went to sleep): fall back to reference mode.
          setMode("offline");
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
  }, [area, refreshTick, mode]);
  async function action(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void action(async () => {
      const r = await api<{ user: User }>(
        register ? "auth/register" : "auth/login",
        "POST",
        Object.fromEntries(form),
      );
      setUser(r.user);
      setMessage("Signed in.");
    });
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
      setMessage(
        "Report saved for review. It will affect street conditions after approval.",
      );
      await refreshPersonal();
    });
  }
  async function moderate(id: string, status: string) {
    await api(`reports/${id}/status`, "PATCH", { status });
    await refreshPersonal();
    if (area) setDashboard(await api<Dashboard>(`areas/${area}`));
    setMessage(`Report ${status}.`);
  }
  const localArea = getNeighbourhood(area);
  const alertRank = areaAlert ? ALERT_RANK[areaAlert.level] : 0;
  const rainfallText =
    dashboard?.weather.rainfallMmPerHr != null
      ? `${dashboard.weather.rainfallMmPerHr} mm/h`
      : areaWeather
        ? `${areaWeather.rateMmHr.toFixed(1)} mm/h`
        : "Unavailable";
  const tiles = dashboard
    ? [
        {
          label: "Monitored streets",
          value: dashboard.summary.totalMonitoredStreets,
          icon: MapPin,
        },
        {
          label: "Flooded / impassable",
          value: dashboard.summary.floodedOrImpassableCount,
          icon: Droplets,
        },
        { label: "Rainfall", value: rainfallText, icon: CloudRain },
        {
          label: "Active observations",
          value: dashboard.summary.activeAreaReports,
          icon: MessageSquare,
        },
      ]
    : mode === "offline"
      ? [
          {
            label: "Key streets",
            value: localArea?.streets.length ?? 0,
            icon: MapPin,
          },
          {
            label: "Weather alert",
            value: areaAlert ? ALERT_LABEL[areaAlert.level] : "—",
            icon: TriangleAlert,
          },
          { label: "Rain now", value: rainfallText, icon: CloudRain },
          {
            label: "Temperature",
            value: areaWeather ? `${areaWeather.tempC.toFixed(1)}°C` : "—",
            icon: Thermometer,
          },
        ]
      : [];
  return (
    <section className="space-y-6" aria-label="Neighbourhood conditions">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold ${mode === "offline" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-blue-100 bg-blue-50 text-blue-800"}`}
        >
          <Radio size={14} />
          {connection}
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-secondary"
            disabled={busy || !area}
            onClick={() => {
              weather.refresh();
              if (mode === "online") setRefreshTick((n) => n + 1);
              else void connect();
            }}
          >
            <RefreshCw size={15} />
            Refresh data
          </button>
          {mode === "online" &&
            dashboard?.simulationEnabled &&
            user?.role === "admin" && (
              <button
                className="btn-primary"
                disabled={busy}
                onClick={() =>
                  void action(async () => {
                    await api(`ai/simulate-rain/${area}`, "POST", {});
                    setRefreshTick((n) => n + 1);
                    setMessage("Synthetic cloudburst saved for this area.");
                  })
                }
              >
                <CloudRain size={15} />
                Simulate cloudburst
              </button>
            )}
        </div>
      </div>
      {mode === "offline" && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <p className="font-bold">
            Live street reports are temporarily unavailable.
          </p>
          <p className="mt-1 text-xs leading-5">
            {serviceNote} Showing neighbourhood reference data with live
            weather, alerts, helplines and BBMP flood-prone locations instead.{" "}
            {retryIn !== null
              ? `Reconnecting automatically in about ${retryIn} s.`
              : "Automatic reconnection paused."}
          </p>
          <button
            className="mt-2 text-xs font-bold underline"
            onClick={() => void connect()}
          >
            Try to reconnect now
          </button>
        </div>
      )}
      <p className="text-sm text-slate-600">
        {mode === "online"
          ? "Street conditions are based on moderated community reports, valid for 24 hours. Unknown means no current observation. Updates refresh every 15 seconds."
          : "Street outlooks below combine live rainfall for the area with the type of road. They are guidance, not observations."}{" "}
        This is not a safe-travel guarantee.
      </p>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/50 p-4 text-red-700"
        >
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="rounded-xl border border-emerald-500/50 p-4 text-emerald-700"
        >
          {message}
        </p>
      )}
      <section className="panel space-y-4 p-5" aria-label="Area conditions">
        <label className="block">
          Area
          <select
            className="field mt-2"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            disabled={!areas.length}
          >
            {areas.map((a) => (
              <option key={a.slug} value={a.slug}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        {loading && <p role="status">Loading conditions…</p>}
        {areaAlert && alertRank >= ALERT_RANK.advisory && (
          <div
            role="alert"
            className={`rounded-xl border p-3 text-xs ${levelStyle[areaAlert.level]}`}
          >
            <p className="font-bold">{areaAlert.title}</p>
            <p className="mt-1">{areaAlert.reasons.join(" · ")}</p>
            <p className="mt-1">{areaAlert.advice}</p>
          </div>
        )}
        {areaWeather ? (
          <WeatherNow
            place={areaInfo?.name ?? area}
            weather={areaWeather}
            alert={areaAlert}
          />
        ) : (
          <p className="text-xs text-slate-500">
            {weather.status === "loading"
              ? "Loading live weather…"
              : weather.error || "Live weather unavailable for this area."}
          </p>
        )}
      </section>
      {tiles.length > 0 && (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {tiles.map(({ label, value, icon: Icon }) => (
            <div className="panel p-5" key={label}>
              <Icon size={19} className="mb-4 text-blue-600" />
              <p className="text-xs text-slate-500">{label}</p>
              <p className="mt-2 text-2xl font-extrabold text-slate-800">
                {value}
              </p>
            </div>
          ))}
        </div>
      )}
      <section className="panel space-y-4 p-5" aria-label="Streets">
        <h2 className="text-lg font-extrabold text-slate-800">Streets</h2>
        {mode === "offline" && localArea && (
          <OfflineStreets area={localArea} alertRank={areaAlert ? alertRank : null} />
        )}
        {dashboard && (
          <>
            <p className="text-sm">
              {dashboard.dataMode === "synthetic"
                ? "DEMO: synthetic sample data."
                : "Community observation mode."}{" "}
              Rainfall: {rainfallText} ·{" "}
              {dashboard.weather.rainfallMmPerHr != null
                ? dashboard.weather.source
                : areaWeather
                  ? "Open-Meteo"
                  : dashboard.weather.source}
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              {dashboard.streets.map((s) => (
                <article
                  className="rounded-xl border border-slate-200 p-4"
                  key={s.id}
                >
                  <h3 className="font-semibold">{s.name}</h3>
                  <p className="mt-1 text-xs text-slate-500">{s.landmark}</p>
                  <p className="mt-2">
                    {s.floodStatus.replaceAll("_", " ")} ·{" "}
                    {s.currentWaterDepthCm === null
                      ? "No current reading"
                      : `${s.currentWaterDepthCm} cm reported water depth`}
                  </p>
                  <dl className="my-4 grid grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
                    <div>
                      <dt className="text-slate-500">Drainage score</dt>
                      <dd className="mt-1 font-bold">
                        {s.drainageHealthScore === null
                          ? "Unknown"
                          : `${s.drainageHealthScore}/100`}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Potholes</dt>
                      <dd className="mt-1 font-bold">
                        {dashboard.dataMode === "synthetic"
                          ? s.potholes.length
                          : "Unsurveyed"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Formula ETA</dt>
                      <dd className="mt-1 font-bold">
                        {s.estimatedFloodTimeMins === null
                          ? "Unavailable"
                          : `${s.estimatedFloodTimeMins} min`}
                      </dd>
                    </div>
                  </dl>
                  {s.potholes.length > 0 && (
                    <details className="mb-3 text-xs">
                      <summary className="cursor-pointer font-semibold text-blue-700">
                        Pothole details
                      </summary>
                      {s.potholes.map((p, i) => (
                        <p className="mt-2" key={i}>
                          {p.landmark} · {p.estimatedDepthCm} cm example depth ·{" "}
                          {p.dangerRating.replaceAll("_", " ")}
                        </p>
                      ))}
                    </details>
                  )}
                  {dashboard.dataMode === "synthetic" && (
                    <p className="mb-3 text-xs text-amber-800">
                      Drainage, potholes and ETA are synthetic scenario values,
                      not measured conditions or validated forecasts.
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-600">
                    Source: {s.source}
                    {s.observedAt
                      ? ` · ${new Date(s.observedAt).toLocaleString()}`
                      : ""}
                  </p>
                </article>
              ))}
            </div>
            {!dashboard.streets.length && (
              <p>No streets registered for this area.</p>
            )}
          </>
        )}
      </section>
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <section className="panel p-5">
          <h2 className="text-lg font-extrabold text-slate-800">
            Community observations
          </h2>
          {mode === "online" ? (
            <>
              <p className="mt-1 text-xs text-slate-500">
                Confirmed observations for the selected area.
              </p>
              {!dashboard?.reports.length && (
                <p className="mt-4 text-sm text-slate-500">
                  No active observations in this area.
                </p>
              )}
              {dashboard?.reports.map((r) => (
                <article
                  key={r.id}
                  className="mt-4 border-t border-slate-100 pt-4"
                >
                  <h3 className="text-sm font-bold">{r.streetName}</h3>
                  <p className="mt-1 text-sm text-slate-600">{r.description}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {r.reportedWaterDepthCm} cm · {r.source} ·{" "}
                    {new Date(r.createdAt).toLocaleString()}
                  </p>
                </article>
              ))}
            </>
          ) : (
            <LocalReports
              zone={localArea?.overviewZone}
              onOpenReports={onOpenReports}
            />
          )}
        </section>
        <section className="panel p-5">
          <h2 className="text-lg font-extrabold text-slate-800">
            Area alert stream
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Weather alerts and new events for this area during your visit.
          </p>
          <div aria-live="polite">
            {areaAlert && (
              <article
                className={`mt-4 rounded-lg border p-3 ${levelStyle[areaAlert.level]}`}
              >
                <h3 className="text-sm font-bold">
                  {ALERT_LABEL[areaAlert.level]} · weather
                </h3>
                <p className="mt-1 text-sm">
                  {areaAlert.reasons.length
                    ? areaAlert.reasons.join(" · ")
                    : `${areaWeather?.condition}. No significant rain expected in the next 6 hours.`}
                </p>
                <p className="mt-2 text-xs opacity-80">
                  Open-Meteo ·{" "}
                  {areaWeather
                    ? new Date(areaWeather.observedAt).toLocaleTimeString()
                    : ""}
                </p>
              </article>
            )}
            {!alerts.length && (
              <p className="mt-4 text-sm text-slate-500">
                {mode === "online"
                  ? "No new community alerts. Confirmed reports and demo cloudbursts appear here when alerts are connected."
                  : "Community alerts resume when the neighbourhood service reconnects."}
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
                <p className="mt-2 text-xs text-slate-500">
                  {new Date(event.timestamp).toLocaleTimeString()}
                </p>
              </article>
            ))}
          </div>
        </section>
      </div>
      <NeighbourhoodGuide
        area={localArea}
        areaName={areaInfo?.name ?? area}
        alertRank={alertRank}
      />
      {mode !== "online" ? (
        <section className="panel p-5 text-sm text-slate-600">
          <h2 className="text-xl font-semibold text-slate-800">
            Report an observation
          </h2>
          <p className="mt-2">
            Signing in and moderated street reports need the neighbourhood
            service, which is reconnecting. You can still add an observation in{" "}
            {onOpenReports ? (
              <button
                className="font-semibold text-blue-700 underline"
                onClick={onOpenReports}
              >
                Community reports
              </button>
            ) : (
              "Community reports"
            )}
            , or call 1533 to report waterlogging to the civic authority.
          </p>
        </section>
      ) : !user ? (
        <section className="panel p-5">
          <h2 className="text-xl font-semibold">
            {register ? "Create an account" : "Sign in to report"}
          </h2>
          <form onSubmit={signIn} className="mt-4 grid gap-3 sm:grid-cols-2">
            {register && (
              <label>
                Name
                <input
                  className="field"
                  name="name"
                  required
                  maxLength={80}
                  autoComplete="name"
                />
              </label>
            )}
            <label>
              Email
              <input
                className="field"
                name="email"
                type="email"
                required
                autoComplete="email"
              />
            </label>
            <label>
              Password
              <input
                className="field"
                name="password"
                type="password"
                required
                minLength={register ? 12 : 1}
                maxLength={128}
                autoComplete={register ? "new-password" : "current-password"}
              />
            </label>
            <button className="btn-primary self-end" disabled={busy}>
              {register ? "Create account" : "Sign in"}
            </button>
          </form>
          <button
            type="button"
            className="mt-4 text-blue-700 underline"
            onClick={() => setRegister(!register)}
          >
            {register
              ? "Already registered? Sign in"
              : "New contributor? Create an account"}
          </button>
        </section>
      ) : (
        <>
          <section className="panel space-y-4 p-5">
            <div className="flex justify-between">
              <h2 className="text-xl font-semibold">
                Report an observation · {user.name}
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
              key={area}
              onSubmit={report}
              className="grid gap-4 sm:grid-cols-2"
            >
              <label>
                Street
                <select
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
              </label>
              <label>
                Observation type
                <select name="reportType" className="field">
                  <option value="FLOODING">Flooding</option>
                  <option value="POTHOLE">Pothole</option>
                  <option value="DRAIN_BLOCKAGE">Drain blockage</option>
                  <option value="TRAFFIC_STUCK">Traffic stuck</option>
                </select>
              </label>
              <label>
                Observed water depth (cm)
                <input
                  name="reportedWaterDepthCm"
                  type="number"
                  step="0.1"
                  min="0"
                  max="200"
                  required
                  className="field"
                />
              </label>
              <label>
                Description
                <textarea
                  className="field"
                  name="description"
                  required
                  maxLength={500}
                />
              </label>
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
            <h2 className="text-xl font-semibold">My submissions</h2>
            {mine.length ? (
              mine.map((r) => (
                <p key={r.id} className="mt-3">
                  {r.streetName} · {r.reportedWaterDepthCm} cm · {r.status}
                </p>
              ))
            ) : (
              <p className="mt-3">No reports yet.</p>
            )}
          </section>
          {user.role === "admin" && (
            <section className="panel p-5">
              <h2 className="text-xl font-semibold">Review pending reports</h2>
              {!pending.length && (
                <p className="mt-3">No reports awaiting review.</p>
              )}
              {pending.map((r) => (
                <article
                  key={r.id}
                  className="mt-4 space-y-2 border-t border-slate-200 pt-4"
                >
                  <h3>
                    {r.streetName} · {r.reportedWaterDepthCm} cm
                  </h3>
                  <p>{r.description}</p>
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
  );
}
