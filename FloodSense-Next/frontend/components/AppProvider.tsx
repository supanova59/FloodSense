"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ZONES, getZone, score, type Report, type Scenario } from "../lib/demo";
import {
  createApiRepository,
  createSessionRepository,
  type ReportInput,
  type ReportRepository,
} from "../lib/reports";
import { LIVE_RAINFALL_AREA, getArea } from "../lib/areas";
import { readStored, writeStored } from "../lib/storage";

export type DataMode = "live" | "simulation";
export type LiveWeather =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "ready"; rainfall: number; source: string; observedAt: string };
export type ToastAction = { label: string; run: () => void };
export type Toast = { id: number; message: string; action?: ToastAction };

type AppState = {
  mode: DataMode;
  setMode: (mode: DataMode) => void;
  /** Scenario the scores are computed from (live rainfall in live mode). */
  scenario: Scenario;
  userScenario: Scenario;
  setScenario: (s: Scenario) => void;
  liveWeather: LiveWeather;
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
  const [mode, setModeState] = useState<DataMode>("simulation");
  const [userScenario, setScenario] = useState<Scenario>({
    rainfall: 30,
    minute: 0,
  });
  const [liveWeather, setLiveWeather] = useState<LiveWeather>({
    status: "loading",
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
  const repository = useRef<ReportRepository | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const stored = readStored(MODE_KEY);
    if (stored === "live" || stored === "simulation") setModeState(stored);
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

  useEffect(() => {
    if (mode !== "live") return;
    let alive = true;
    setLiveWeather({ status: "loading" });
    fetch(`/api/street/weather/${LIVE_RAINFALL_AREA}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const body = await res.json();
        const rainfall = Number(body?.data?.rainfallMmPerHr);
        if (!Number.isFinite(rainfall)) throw new Error();
        if (alive)
          setLiveWeather({
            status: "ready",
            rainfall,
            source: String(body.data.source ?? "Weather provider"),
            observedAt: String(body.data.observedAt ?? ""),
          });
      })
      .catch(() => {
        if (alive) setLiveWeather({ status: "unavailable" });
      });
    return () => {
      alive = false;
    };
  }, [mode]);

  const scenario = useMemo<Scenario>(
    () =>
      mode === "live"
        ? {
            rainfall: liveWeather.status === "ready" ? liveWeather.rainfall : 0,
            minute: 0,
            live: true,
          }
        : userScenario,
    [mode, liveWeather, userScenario],
  );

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
          : `Report for ${getZone(saved.zone).name} saved in this browser tab. Nothing was sent to a server.`,
      );
    },
    [apiBase, notify],
  );

  const getRisk = useCallback(
    (id: string) => score(getZone(id), scenario, reports),
    [scenario, reports],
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
    scenario,
    userScenario,
    setScenario,
    liveWeather,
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
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
