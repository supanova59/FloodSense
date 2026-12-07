"use client";
import {
  mergeAlerts,
  useRealtimeAlerts,
  type RealtimeStatus,
} from "../lib/useRealtimeAlerts";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ZONES,
  getZone,
  rainfallAt,
  score,
  type LiveRain,
  type Report,
  type Scenario,
} from "../lib/demo";
import { buildAlert, liveRainAt, type WeatherAlert } from "../lib/weather";
import { useLiveWeather, type LiveWeatherState } from "../lib/useLiveWeather";
import {
  createApiRepository,
  createSessionRepository,
  type ReportInput,
  type ReportRepository,
} from "../lib/reports";
import { getArea } from "../lib/areas";
import {
  confirmedReports,
  isSampleSource,
  zoneRainfall,
  type LiveAreaData,
  type ZoneRain,
} from "../lib/live";
import { readStored, writeStored } from "../lib/storage";
import { isFirstVisit } from "./Intro";

const ZONE_POINTS = ZONES.map((z) => ({ id: z.id, lat: z.lat, lng: z.lng }));

export type DataMode = "live" | "simulation";
export type LiveData = {
  status: "loading" | "ready" | "unavailable";
  areas: LiveAreaData[];
  /** Rainfall reading each model location uses (nearest service area). */
  rain: Record<string, ZoneRain>;
  /** Approved neighbourhood reports for model locations. */
  reports: Report[];
  updatedAt: number;
  /** The service returned demo / synthetic values rather than live readings. */
  sample: boolean;
};
export type ToastAction = { label: string; run: () => void };
export type Toast = { id: number; message: string; action?: ToastAction };

type AppState = {
  mode: DataMode;
  setMode: (mode: DataMode) => void;
  /** Scenario a location's score is computed from (its live reading in Live). */
  scenarioFor: (id: string) => Scenario;
  /** Rainfall shown in summaries: scenario value, or the live city average. */
  displayRain: number;
  userScenario: Scenario;
  setScenario: (s: Scenario) => void;
  live: LiveData;
  refreshLive: () => void;
  /** Open-Meteo weather for every model location (fetched in both modes). */
  weather: LiveWeatherState;
  /** Weather alert for each model location with weather data. */
  alertMap: Record<string, WeatherAlert>;
  alerts: WeatherAlert[];
  /** Connection to the backend's real-time alert channel. */
  realtimeStatus: RealtimeStatus;
  /** Live rainfall inputs used for a location's score, when Open-Meteo has data. */
  liveRainFor: (id: string) => LiveRain | undefined;
  /** Where Live rainfall comes from right now. */
  liveSource: "open-meteo" | "neighbourhood" | "none";
  /** Observations that count towards scores in the current mode. */
  scoreReports: Report[];
  /** Selected area for the risk model (always a simulation area). */
  area: string;
  /** Selected area for the neighbourhood service (always a live area). */
  liveArea: string;
  setArea: (id: string) => void;
  reports: Report[];
  reportsLoading: boolean;
  reportError: string;
  reportMode: "api" | "session";
  refreshReports: () => Promise<void>;
  resetReports: () => Promise<void>;
  addReport: (input: ReportInput) => Promise<void>;
  now: number;
  risks: Record<string, number>;
  getRisk: (id: string) => number;
  riskList: (ReturnType<typeof getZone> & { risk: number })[];
  assigned: string[];
  setAssigned: (update: (ids: string[]) => string[]) => void;
  toast: Toast | null;
  notify: (message: string, action?: ToastAction) => void;
  dismissToast: () => void;
  reportOpen: boolean;
  openReport: () => void;
  closeReport: () => void;
  introOpen: boolean;
  openIntro: () => void;
  closeIntro: () => void;
};

const AppContext = createContext<AppState | null>(null);

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}

const MODE_KEY = "floodsense-data-mode";

export default function AppProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL;
  // Live weather is the default rainfall source; a stored choice wins.
  const [mode, setModeState] = useState<DataMode>("live");
  const [userScenario, setScenario] = useState<Scenario>({
    rainfall: 30,
    minute: 0,
  });
  const [live, setLive] = useState<LiveData>({
    status: "loading",
    areas: [],
    rain: {},
    reports: [],
    updatedAt: 0,
    sample: false,
  });
  const [area, setSimArea] = useState("bellandur");
  const [liveArea, setLiveArea] = useState("bellandur");
  const [reports, setReports] = useState<Report[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportError, setReportError] = useState("");
  const [now, setNow] = useState(0);
  const [assigned, setAssignedState] = useState<string[]>([]);
  const [toast, setToast] = useState<Toast | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [introOpen, setIntroOpen] = useState(false);
  const repository = useRef<ReportRepository | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const stored = readStored(MODE_KEY);
    if (stored === "live" || stored === "simulation") setModeState(stored);
    if (isFirstVisit()) setIntroOpen(true);
  }, []);
  const setMode = useCallback((next: DataMode) => {
    setModeState(next);
    writeStored(MODE_KEY, next);
  }, []);

  const setArea = useCallback((id: string) => {
    const info = getArea(id);
    if (info?.simulation) setSimArea(id);
    if (info?.live) setLiveArea(id);
  }, []);

  const loadLive = useCallback(async () => {
    try {
      const res = await fetch("/api/street/areas", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const list: {
        slug: string;
        name: string;
        coordinates?: { lat: number; lng: number };
      }[] = (await res.json())?.data ?? [];
      const rows = await Promise.all(
        list
          .filter((a) => a.coordinates)
          .map(async (a): Promise<(LiveAreaData & { mode: string }) | null> => {
            const r = await fetch(`/api/street/areas/${a.slug}`, {
              cache: "no-store",
            });
            if (!r.ok) return null;
            const d = await r.json();
            const rain = d?.weather?.rainfallMmPerHr;
            return {
              area: {
                slug: a.slug,
                name: a.name,
                lat: a.coordinates!.lat,
                lng: a.coordinates!.lng,
              },
              rainfall:
                typeof rain === "number" && Number.isFinite(rain) ? rain : null,
              source: String(d?.weather?.source ?? ""),
              observedAt: d?.weather?.observedAt ?? null,
              reports: Array.isArray(d?.reports) ? d.reports : [],
              mode: String(d?.dataMode ?? ""),
            };
          }),
      );
      const data = rows.filter((r): r is LiveAreaData & { mode: string } =>
        Boolean(r),
      );
      if (!data.length) throw new Error();
      setLive({
        status: "ready",
        areas: data,
        rain: zoneRainfall(data),
        reports: confirmedReports(data),
        updatedAt: Date.now(),
        sample: data.some(
          (d) => d.mode === "synthetic" || isSampleSource(d.source),
        ),
      });
    } catch {
      // Keep the last good reading if a refresh fails.
      setLive((prev) =>
        prev.status === "ready" ? prev : { ...prev, status: "unavailable" },
      );
    }
  }, []);

  useEffect(() => {
    if (mode !== "live") return;
    void loadLive();
    // The service caches provider weather for 5 minutes.
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void loadLive();
    }, 5 * 60000);
    return () => clearInterval(timer);
  }, [mode, loadLive]);

  const weather = useLiveWeather(ZONE_POINTS);
  const alertMap = useMemo(
    () =>
      Object.fromEntries(
        ZONES.filter((z) => weather.data[z.id]).map((z) => [
          z.id,
          buildAlert(weather.data[z.id], z.name, z.vulnerability >= 0.9),
        ]),
      ) as Record<string, WeatherAlert>,
    [weather.data],
  );
  // Alerts pushed by the backend watcher are merged with the page's own checks.
  const realtime = useRealtimeAlerts();
  const alerts = useMemo(
    () => mergeAlerts(Object.values(alertMap), realtime.alerts),
    [alertMap, realtime.alerts],
  );
  const liveInputs = useMemo<Record<string, LiveRain>>(
    () =>
      Object.fromEntries(
        ZONES.filter((z) => weather.data[z.id]).map((z) => [
          z.id,
          liveRainAt(weather.data[z.id], 0),
        ]),
      ),
    [weather.data],
  );
  const liveRainFor = useCallback(
    (id: string) => (mode === "live" ? liveInputs[id] : undefined),
    [mode, liveInputs],
  );
  const liveSource: AppState["liveSource"] = Object.keys(liveInputs).length
    ? "open-meteo"
    : live.status === "ready"
      ? "neighbourhood"
      : "none";

  const scoreReports = useMemo(
    () =>
      mode === "live"
        ? [...live.reports, ...reports.filter((r) => r.source === "community")]
        : reports,
    [mode, live.reports, reports],
  );
  const scenarioFor = useCallback(
    (id: string): Scenario =>
      mode === "live"
        ? { rainfall: live.rain[id]?.rainfall ?? 0, minute: 0, live: true }
        : userScenario,
    [mode, live.rain, userScenario],
  );
  const displayRain = useMemo(() => {
    if (mode !== "live") return rainfallAt(userScenario);
    const values = ZONES.map(
      (z) => liveInputs[z.id]?.rateMmHr ?? live.rain[z.id]?.rainfall,
    ).filter((v): v is number => typeof v === "number");
    return values.length
      ? values.reduce((a, b) => a + b, 0) / values.length
      : 0;
  }, [mode, live.rain, liveInputs, userScenario]);

  const loadReports = useCallback(
    async (signal?: AbortSignal) => {
      setReportsLoading(true);
      setReportError("");
      try {
        if (!repository.current)
          repository.current = apiBase
            ? createApiRepository(apiBase)
            : createSessionRepository(window.sessionStorage);
        const rows = await repository.current.list(signal);
        if (!signal?.aborted) setReports(rows);
      } catch (error) {
        if (!signal?.aborted)
          setReportError(
            error instanceof Error
              ? error.message
              : "Reports could not be loaded.",
          );
      } finally {
        if (!signal?.aborted) {
          setReportsLoading(false);
          setNow(Date.now());
        }
      }
    },
    [apiBase],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadReports(controller.signal);
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => {
      controller.abort();
      clearInterval(timer);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [loadReports]);

  const dismissToast = useCallback(() => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(null);
  }, []);
  const notify = useCallback((message: string, action?: ToastAction) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, action });
    toastTimer.current = setTimeout(() => setToast(null), action ? 7000 : 4500);
  }, []);

  const resetReports = useCallback(async () => {
    try {
      if (!repository.current)
        repository.current = createSessionRepository(window.sessionStorage);
      const rows = await repository.current.reset!();
      setReports(rows);
      setReportError("");
      setNow(Date.now());
      notify("Demo reports reset to the sample entries.");
    } catch {
      setReportError(
        "Browser storage is unavailable. Enable storage and retry.",
      );
    }
  }, [notify]);

  const addReport = useCallback(
    async (input: ReportInput) => {
      if (!repository.current)
        throw new Error("Report storage is not ready. Retry loading reports.");
      const saved = await repository.current.create(input);
      setReports((rows) => [saved, ...rows]);
      setNow(Date.now());
      notify(
        apiBase
          ? `Report for ${getZone(saved.zone).name} saved by the report service.`
          : `Report for ${getZone(saved.zone).name} saved in this browser tab.`,
      );
    },
    [apiBase, notify],
  );

  const getRisk = useCallback(
    (id: string) =>
      score(getZone(id), scenarioFor(id), scoreReports, liveRainFor(id)),
    [scenarioFor, scoreReports, liveRainFor],
  );
  const risks = useMemo(
    () => Object.fromEntries(ZONES.map((z) => [z.id, getRisk(z.id)])),
    [getRisk],
  );
  const riskList = useMemo(
    () =>
      ZONES.map((z) => ({ ...z, risk: risks[z.id] })).sort(
        (a, b) => b.risk - a.risk,
      ),
    [risks],
  );

  const setAssigned = useCallback(
    (update: (ids: string[]) => string[]) => setAssignedState(update),
    [],
  );

  const value: AppState = {
    mode,
    setMode,
    scenarioFor,
    displayRain,
    userScenario,
    setScenario,
    live,
    refreshLive: () => {
      weather.refresh();
      void loadLive();
    },
    weather,
    alertMap,
    alerts,
    realtimeStatus: realtime.status,
    liveRainFor,
    liveSource,
    scoreReports,
    area,
    liveArea,
    setArea,
    reports,
    reportsLoading,
    reportError,
    reportMode: apiBase ? "api" : "session",
    refreshReports: () => loadReports(),
    resetReports,
    addReport,
    now,
    risks,
    getRisk,
    riskList,
    assigned,
    setAssigned,
    toast,
    notify,
    dismissToast,
    reportOpen,
    openReport: () => setReportOpen(true),
    closeReport: () => setReportOpen(false),
    introOpen,
    openIntro: () => setIntroOpen(true),
    closeIntro: () => setIntroOpen(false),
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
