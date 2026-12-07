"use client";
import {
  ArrowDownUp,
  CloudRain,
  Crosshair,
  Loader2,
  Navigation,
  Play,
  RefreshCw,
  Square,
  TriangleAlert,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BBMP_LAYERS, loadBbmpLayer } from "../../lib/bbmp";
import { NEIGHBOURHOODS } from "../../lib/neighbourhood";
import {
  assessRoute,
  bestRoute,
  cellCentre,
  cellKey,
  dedupeRoutes,
  detourPoints,
  distanceToRoute,
  fetchRoutes,
  remainingRoute,
  routeLengthKm,
  sampleRoute,
  searchPlaces,
  shouldReroute,
  DEEP_CM,
  type Assessment,
  type HazardPoint,
  type LatLng,
  type Place,
  type RainCell,
  type ReportPoint,
  type RouteCandidate,
} from "../../lib/navigator";
import { distanceKm } from "../../lib/live";
import { api } from "../../lib/streetApi";
import { fetchWeather } from "../../lib/weather";
import { useApp } from "../AppProvider";
import Modal from "../Modal";
import { PageHeader } from "../ui";
import { useT } from "../I18n";
import { depthColour } from "../NavigatorMap";

const NavigatorMap = dynamic(() => import("../NavigatorMap"), {
  ssr: false,
  loading: () => <div className="skeleton h-[420px] w-full rounded-xl lg:h-[560px]" />,
});

const CHECK_EVERY_MS = 2 * 60000; // re-check water along the route
const WEATHER_TTL_MS = 10 * 60000; // Open-Meteo updates about every 15 min
const OFF_ROUTE_M = 80;

// Neighbourhoods double as instant suggestions (no network needed).
const QUICK: Place[] = NEIGHBOURHOODS.map((n) => ({ name: n.name, lat: n.lat, lng: n.lng, detail: "Bengaluru" }));

const sourceLabel = (s: "report" | "estimate" | "simulated") =>
  s === "report" ? "Resident report" : s === "simulated" ? "Simulated" : "Estimate";

type SimRain = { centre: LatLng; radiusKm: number; cell: RainCell; depthCm: number };
type Offer = { current: Assessment; next: Assessment; route: RouteCandidate; currentRoute: RouteCandidate };

function PlaceField({
  id,
  label,
  value,
  onPick,
  onLocate,
}: {
  id: string;
  label: string;
  value: Place | null;
  onPick: (p: Place) => void;
  onLocate?: () => void;
}) {
  const { t } = useT();
  const [text, setText] = useState(value?.name ?? "");
  const [results, setResults] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  useEffect(() => setText(value?.name ?? ""), [value]);
  useEffect(() => {
    const q = text.trim();
    if (!open || q.length < 3 || q === value?.name) {
      setResults(q ? QUICK.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())) : QUICK);
      return;
    }
    const quick = QUICK.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
    setResults(quick);
    // Nominatim allows about one request per second: wait for typing to pause.
    const c = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      searchPlaces(q, c.signal)
        .then((r) => setResults([...quick, ...r].slice(0, 8)))
        .catch(() => {})
        .finally(() => setSearching(false));
    }, 700);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [text, open, value]);
  return (
    <div className="relative">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          className="field"
          value={text}
          autoComplete="off"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={`${id}-list`}
          placeholder={t("Search a place in Bengaluru")}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => setText(e.target.value)}
        />
        {onLocate && (
          <button type="button" className="btn-secondary shrink-0 !px-3" onClick={onLocate} aria-label={t("Use my location")} title={t("Use my location")}>
            <Crosshair size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {open && results.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="absolute z-[1100] mt-1 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          {results.map((p, i) => (
            <li key={`${p.name}-${i}`} role="option" aria-selected={false}>
              <button
                type="button"
                className="block min-h-11 w-full px-3 py-2 text-left text-sm hover:bg-blue-50"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onPick(p);
                  setOpen(false);
                }}
              >
                <span className="font-semibold" translate="no">{p.name}</span>
                {p.detail && <span className="block text-xs text-slate-600" translate="no">{p.detail}</span>}
              </button>
            </li>
          ))}
          {searching && <li className="px-3 py-2 text-xs text-slate-600">{t("Searching…")}</li>}
        </ul>
      )}
    </div>
  );
}

export default function NavigatorView() {
  const { t, tx } = useT();
  const { notify, alerts } = useApp();
  const [from, setFrom] = useState<Place | null>(QUICK.find((q) => q.name === "Koramangala") ?? null);
  const [to, setTo] = useState<Place | null>(QUICK.find((q) => q.name === "Whitefield") ?? null);
  const [routes, setRoutes] = useState<RouteCandidate[]>([]);
  const [assessments, setAssessments] = useState<Record<string, Assessment>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [position, setPosition] = useState<LatLng | null>(null);
  const [simDrive, setSimDrive] = useState(false);
  const [simRain, setSimRain] = useState<SimRain | null>(null);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const [reportsLive, setReportsLive] = useState(false);

  const hazards = useRef<HazardPoint[]>([]);
  const reports = useRef<ReportPoint[]>([]);
  const cells = useRef(new Map<string, { at: number; cell: RainCell }>());
  const offFor = useRef(0);
  const declined = useRef(new Set<string>());
  const routesRef = useRef(routes);
  routesRef.current = routes;
  const activeRef = useRef(activeId);
  activeRef.current = activeId;
  const posRef = useRef(position);
  posRef.current = position;
  const simRainRef = useRef(simRain);
  simRainRef.current = simRain;
  const navigatingRef = useRef(navigating);
  navigatingRef.current = navigating;

  // BBMP reference layers (flood-prone, low-lying, vulnerable) once.
  useEffect(() => {
    Promise.all(
      BBMP_LAYERS.map((l) =>
        loadBbmpLayer(l.id)
          .then((pts) => pts.map((p) => ({ lat: p.lat, lng: p.lng, name: p.name, kind: l.id as HazardPoint["kind"] })))
          .catch(() => []),
      ),
    ).then((all) => (hazards.current = all.flat()));
  }, []);

  const loadReports = useCallback(async () => {
    try {
      const r = await api<{ data: (ReportPoint & { reportType: string })[] }>("hazards");
      reports.current = r.data.filter((x) => x.reportType === "FLOODING" || x.depthCm > 0);
      setReportsLive(true);
    } catch {
      setReportsLive(false); // neighbourhood service asleep or offline: estimates only
    }
  }, []);

  /** Fetches rain for every ~3 km cell the routes pass through (cached 10 min). */
  const loadRain = useCallback(async (list: RouteCandidate[], force = false) => {
    const keys = new Set<string>();
    for (const r of list) for (const p of sampleRoute(r.coords, 1500)) keys.add(cellKey(p));
    const now = Date.now();
    const stale = [...keys].filter((k) => force || !cells.current.has(k) || now - cells.current.get(k)!.at > WEATHER_TTL_MS);
    for (let i = 0; i < stale.length; i += 40) {
      const chunk = stale.slice(i, i + 40);
      try {
        const data = await fetchWeather(chunk.map((k) => ({ id: k, ...cellCentre(k) })));
        for (const k of chunk) if (data[k]) cells.current.set(k, { at: now, cell: { rateMmHr: data[k].rateMmHr, past3hMm: data[k].past3hMm } });
      } catch {
        /* keep older readings */
      }
    }
  }, []);

  const rainAt = useCallback((p: LatLng): RainCell | undefined => {
    const base = cells.current.get(cellKey(p))?.cell;
    const sim = simRainRef.current;
    if (sim && distanceKm(p, sim.centre) <= sim.radiusKm)
      return { rateMmHr: Math.max(base?.rateMmHr ?? 0, sim.cell.rateMmHr), past3hMm: Math.max(base?.past3hMm ?? 0, sim.cell.past3hMm) };
    return base;
  }, []);

  const assessAll = useCallback(
    (list: RouteCandidate[], origin?: LatLng | null) => {
      const sim = simRainRef.current;
      // A simulated cloudburst also floods the road at its centre.
      const simSpot: ReportPoint[] = sim
        ? [{ ...sim.centre, depthCm: sim.depthCm, streetName: "Simulated cloudburst", observedAt: "", simulated: true }]
        : [];
      const ctx = { rainAt, hazards: hazards.current, reports: [...reports.current, ...simSpot] };
      return Object.fromEntries(
        list.map((r) => {
          // While driving, only the road ahead matters.
          const coords = origin ? remainingRoute(r.coords, origin) : r.coords;
          const ahead = origin ? { ...r, coords, minutes: r.minutes * (routeLengthKm(coords) / Math.max(r.km, 0.1)) } : r;
          return [r.id, assessRoute(ahead, ctx)];
        }),
      ) as Record<string, Assessment>;
    },
    [rainAt],
  );

  /** Gets candidate routes (OSRM alternatives plus detours around deep water) and scores them. */
  const plan = useCallback(
    async (start: LatLng, end: LatLng, prefix: string) => {
      let list = await fetchRoutes([start, end], { alternatives: true, idPrefix: `${prefix}a` });
      if (!list.length) throw new Error("No road route found between these places.");
      await Promise.all([loadRain(list), loadReports()]);
      let scored = assessAll(list);
      const best = list[bestRoute(list.map((r) => scored[r.id]))];
      const worst = scored[best.id].hotspots.find((h) => h.depthCm >= 15);
      if (worst) {
        // Ask for routes that pass to either side of the deepest water.
        const vias = detourPoints(worst, best.coords, 1.5);
        const detours = (
          await Promise.all(vias.map((v, i) => fetchRoutes([start, v, end], { idPrefix: `${prefix}d${i}` }).catch(() => [])))
        ).flat();
        list = dedupeRoutes([...list, ...detours]).slice(0, 5);
        await loadRain(list);
        scored = assessAll(list);
      }
      return { list, scored };
    },
    [assessAll, loadRain, loadReports],
  );

  async function findRoutes() {
    if (!from || !to) return;
    setBusy(true);
    setStatus("Finding routes and checking water along them…");
    setOffer(null);
    declined.current.clear();
    try {
      const { list, scored } = await plan(from, to, `p${Date.now() % 10000}`);
      setRoutes(list);
      setAssessments(scored);
      setActiveId(list[bestRoute(list.map((r) => scored[r.id]))].id);
      setCheckedAt(Date.now());
      setStatus("");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Routing unavailable. Try again.");
    } finally {
      setBusy(false);
    }
  }

  /** Periodic re-check: refresh rain and reports, re-score, offer a reroute if clearly better. */
  const recheck = useCallback(
    async (reason: "timer" | "alert" | "rain" | "manual") => {
      const list = routesRef.current;
      const current = list.find((r) => r.id === activeRef.current);
      if (!current || !to) return;
      await Promise.all([loadRain(list, reason === "manual"), loadReports()]);
      const origin = navigatingRef.current ? posRef.current : null;
      let scored = assessAll(list, origin);
      let candidates = list;
      // Deep water ahead: also ask for fresh routes (from here when driving).
      const start = origin ?? from;
      if (start && scored[current.id].maxDepthCm >= 15) {
        try {
          const fresh = await plan(start, to, `n${Date.now() % 10000}`);
          candidates = dedupeRoutes([current, ...fresh.list]).slice(0, 5);
          scored = { ...assessAll(candidates, origin) };
        } catch {
          /* keep existing candidates */
        }
      }
      setAssessments(scored);
      if (candidates !== list) setRoutes(candidates);
      setCheckedAt(Date.now());
      const bestIdx = bestRoute(candidates.map((r) => scored[r.id]));
      const best = candidates[bestIdx];
      if (shouldReroute(scored[current.id], scored[best.id]) && !declined.current.has(best.id))
        setOffer({ current: scored[current.id], next: scored[best.id], route: best, currentRoute: current });
    },
    [assessAll, loadRain, loadReports, plan, from, to],
  );

  // Poll while routes are shown; check immediately when alerts or simulated rain change.
  useEffect(() => {
    if (!routes.length) return;
    const timer = setInterval(() => void recheck("timer"), CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [routes.length, recheck]);
  const alertKey = alerts.map((a) => `${a.id}:${a.level}`).join();
  useEffect(() => {
    if (routesRef.current.length) void recheck("alert");
  }, [alertKey, recheck]);
  useEffect(() => {
    if (routesRef.current.length) void recheck("rain");
  }, [simRain, recheck]);

  // Real GPS while navigating (unless the simulated drive is on).
  useEffect(() => {
    if (!navigating || simDrive || !("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (p) => setPosition({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => notify(t("Location unavailable. Use the simulated drive to try navigation.")),
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [navigating, simDrive, notify, t]);

  // Simulated drive: moves along the active route at an accelerated pace.
  useEffect(() => {
    if (!navigating || !simDrive) return;
    const timer = setInterval(() => {
      const r = routesRef.current.find((x) => x.id === activeRef.current);
      if (!r) return;
      const ahead = sampleRoute(remainingRoute(r.coords, posRef.current ?? { lat: r.coords[0][0], lng: r.coords[0][1] }), 120);
      const next = ahead[1] ?? ahead[0];
      setPosition(next);
      if (ahead.length <= 2) {
        setNavigating(false);
        setSimDrive(false);
        notify(t("You have arrived."));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [navigating, simDrive, notify, t]);

  // Off-route detection: re-plan from the current position, like a satnav.
  useEffect(() => {
    if (!navigating || !position || !to) return;
    const r = routesRef.current.find((x) => x.id === activeRef.current);
    if (!r) return;
    if (distanceToRoute(position, r.coords).meters > OFF_ROUTE_M) offFor.current++;
    else offFor.current = 0;
    if (offFor.current >= 2 && !busy) {
      offFor.current = 0;
      notify(t("Off route. Rerouting…"));
      setBusy(true);
      plan(position, to, `o${Date.now() % 10000}`)
        .then(({ list, scored }) => {
          setRoutes(list);
          setAssessments(scored);
          setActiveId(list[bestRoute(list.map((x) => scored[x.id]))].id);
        })
        .catch(() => notify(t("Rerouting unavailable. The previous route is still shown.")))
        .finally(() => setBusy(false));
    }
  }, [position, navigating, to, busy, plan, notify, t]);

  const active = routes.find((r) => r.id === activeId) ?? null;
  const activeA = active ? assessments[active.id] : null;
  const recommendedId = useMemo(() => {
    const scored = routes.filter((r) => assessments[r.id]);
    return scored.length ? scored[bestRoute(scored.map((r) => assessments[r.id]))].id : null;
  }, [routes, assessments]);

  // Next turn instruction for the navigation bar.
  const nextStep = useMemo(() => {
    if (!active || !position) return active?.steps[0] ?? null;
    const here = distanceToRoute(position, active.coords).index;
    return (
      active.steps.find((s) => distanceToRoute(s.location, active.coords).index > here + 1) ??
      active.steps[active.steps.length - 1] ??
      null
    );
  }, [active, position]);
  const remainingKm = active && position ? routeLengthKm(remainingRoute(active.coords, position)) : active?.km ?? 0;
  const etaMin = active ? Math.round(active.minutes * (remainingKm / Math.max(active.km, 0.1))) : 0;
  const waterAhead = activeA?.hotspots.filter((h) => h.depthCm >= 10) ?? [];

  function locate(setter: (p: Place) => void) {
    if (!("geolocation" in navigator)) return notify(t("Location is not available in this browser."));
    navigator.geolocation.getCurrentPosition(
      (p) => setter({ name: t("My location"), lat: p.coords.latitude, lng: p.coords.longitude }),
      () => notify(t("Location permission was denied.")),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function simulateRainAhead() {
    if (!active) return;
    // Put a heavy downpour over the wettest-prone spot on the road ahead.
    const ahead = position ? remainingRoute(active.coords, position) : active.coords;
    const pts = sampleRoute(ahead, 250);
    const prone = pts.find((p) => hazards.current.some((h) => h.kind === "flood-prone" && distanceKm(p, h) < 0.15));
    const centre = prone ?? pts[Math.floor(pts.length * 0.45)];
    setSimRain({ centre, radiusKm: 1.6, cell: { rateMmHr: 45, past3hMm: 60 }, depthCm: 45 });
    notify(t("Simulated cloudburst added on your route. Checking for a drier route…"));
  }

  return (
    <>
      <PageHeader
        title={t("Navigator")}
        sub={t("Flood-aware directions. Routes are re-checked against live rain and confirmed reports while you drive.")}
      />
      {navigating && active && (
        <div className="sticky top-2 z-[500] mb-4 flex flex-wrap items-center gap-4 rounded-2xl bg-blue-700 p-4 text-white shadow-lg" role="status" aria-live="polite">
          <Navigation size={28} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-extrabold">
              {nextStep ? tx(nextStep.instruction) : t("Follow the highlighted route")}
              {nextStep?.name && <span translate="no"> · {nextStep.name}</span>}
            </p>
            <p className="text-sm text-blue-100">
              {t("{km} km · about {m} min left", { km: remainingKm.toFixed(1), m: etaMin })}
              {waterAhead.length > 0
                ? ` · ${t("water ahead: up to {cm} cm", { cm: activeA!.maxDepthCm })}`
                : activeA && !activeA.fullyCovered
                  ? ` · ${t("water conditions ahead unknown")}`
                  : ` · ${t("no significant water ahead")}`}
            </p>
          </div>
          <button
            className="btn-secondary !bg-white !text-blue-800"
            onClick={() => {
              setNavigating(false);
              setSimDrive(false);
              setPosition(null);
            }}
          >
            <Square size={15} aria-hidden="true" /> {t("End")}
          </button>
        </div>
      )}
      <div className="grid gap-5 xl:grid-cols-[400px_1fr]">
        <div className="space-y-4">
          <section className="panel space-y-3 p-5" aria-label={t("Route search")}>
            <PlaceField id="nav-from" label={t("From")} value={from} onPick={setFrom} onLocate={() => locate(setFrom)} />
            <button
              type="button"
              className="btn-secondary !min-h-9 !px-3 text-xs"
              onClick={() => {
                setFrom(to);
                setTo(from);
              }}
            >
              <ArrowDownUp size={14} aria-hidden="true" /> {t("Swap")}
            </button>
            <PlaceField id="nav-to" label={t("To")} value={to} onPick={setTo} />
            <button className="btn-primary w-full justify-center" disabled={!from || !to || busy} onClick={() => void findRoutes()}>
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Navigation size={16} aria-hidden="true" />}
              {t("Find flood-aware routes")}
            </button>
            {status && (
              <p role="status" className="text-sm text-slate-600">
                {tx(status)}
              </p>
            )}
          </section>

          {routes.length > 0 && (
            <section className="panel p-5" aria-labelledby="routes-title">
              <div className="flex items-center justify-between gap-2">
                <h2 id="routes-title" className="text-base font-extrabold">{t("Routes")}</h2>
                <button className="btn-secondary !min-h-9 !px-3 text-xs" disabled={busy} onClick={() => void recheck("manual")}>
                  <RefreshCw size={14} aria-hidden="true" /> {t("Re-check now")}
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                {checkedAt &&
                  t("Checked {time}. Re-checked every 2 minutes and whenever a weather alert changes.", {
                    time: new Date(checkedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }),
                  })}{" "}
                {!reportsLive && t("Resident reports unavailable; water is estimated from rainfall only.")}{" "}
                {routes.some((r) => assessments[r.id] && !assessments[r.id].fullyCovered) &&
                  t("Weather data is missing for some stretches, so water there is unknown and those routes are not recommended over routes with known conditions.")}
              </p>
              <ul className="mt-3 space-y-2">
                {routes.map((r, i) => {
                  const a = assessments[r.id];
                  const selected = r.id === activeId;
                  return (
                    <li key={r.id}>
                      <button
                        className={`w-full rounded-xl border p-3 text-left ${selected ? "border-blue-600 bg-blue-50 ring-2 ring-blue-200" : "border-slate-200 hover:bg-slate-50"}`}
                        aria-pressed={selected}
                        onClick={() => setActiveId(r.id)}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold">
                            {t("Route {n}", { n: i + 1 })} · {Math.round(r.minutes)} {t("min")} · {r.km.toFixed(1)} km
                          </span>
                          {r.id === recommendedId && a?.fullyCovered && <span className="status-pill status-low">{t("Recommended")}</span>}
                        </div>
                        {a && (
                          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1 font-semibold" style={{ color: a.maxDepthCm >= 10 ? depthColour(a.maxDepthCm) : undefined }}>
                              {a.maxDepthCm >= 10 && <TriangleAlert size={13} aria-hidden="true" />}
                              {a.maxDepthCm > 0
                                ? t("max water {cm} cm", { cm: a.maxDepthCm })
                                : a.fullyCovered
                                  ? t("no water expected")
                                  : t("water conditions unknown")}
                            </span>
                            {a.unknownKm > 0 && (
                              <span className="font-semibold text-amber-800">
                                · {t("no data for {km} km", { km: a.unknownKm })}
                              </span>
                            )}
                            {a.wetKm > 0 && <span>· {t("{km} km wet", { km: a.wetKm })}</span>}
                            {a.impassable && <span className="font-bold text-rose-700">· {t("may be impassable")}</span>}
                            {r.via && <span className="text-slate-600">· {t("detour")}</span>}
                          </p>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {active && !navigating && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    className="btn-primary"
                    onClick={() => {
                      setSimDrive(false);
                      setNavigating(true);
                    }}
                  >
                    <Navigation size={15} aria-hidden="true" /> {t("Start navigation")}
                  </button>
                  <button
                    className="btn-secondary"
                    onClick={() => {
                      setPosition({ lat: active.coords[0][0], lng: active.coords[0][1] });
                      setSimDrive(true);
                      setNavigating(true);
                    }}
                  >
                    <Play size={15} aria-hidden="true" /> {t("Simulate drive")}
                  </button>
                </div>
              )}
            </section>
          )}

          {active && (
            <section className="panel p-5" aria-labelledby="demo-title">
              <h2 id="demo-title" className="flex items-center gap-2 text-base font-extrabold">
                <CloudRain size={17} className="text-blue-700" aria-hidden="true" /> {t("Try rerouting")}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {t("Add a simulated cloudburst on the road ahead to see how the navigator reacts. It changes only this page.")}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn-secondary" onClick={simulateRainAhead}>
                  {t("Simulate heavy rain on my route")}
                </button>
                {simRain && (
                  <button className="btn-secondary" onClick={() => setSimRain(null)}>
                    {t("Clear simulated rain")}
                  </button>
                )}
              </div>
            </section>
          )}

          {activeA && activeA.hotspots.length > 0 && (
            <section className="panel p-5" aria-labelledby="water-title">
              <h2 id="water-title" className="text-base font-extrabold">{t("Water on this route")}</h2>
              <ul className="mt-2 divide-y divide-slate-100 text-sm">
                {activeA.hotspots.slice(0, 6).map((h, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span translate="no">{h.label || t("Unnamed road")}</span>
                      <span className="block text-xs text-slate-600">
                        {t(sourceLabel(h.source))} · {t("rain {mm} mm/hr", { mm: h.rainMmHr.toFixed(1) })}
                      </span>
                    </span>
                    <span className="shrink-0 font-bold" style={{ color: depthColour(h.depthCm) }}>
                      {h.depthCm} cm
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="space-y-3">
          <NavigatorMap
            routes={routes}
            assessments={assessments}
            activeId={activeId}
            from={from}
            to={to}
            position={position}
            onSelectRoute={setActiveId}
          />
          <p className="text-xs leading-5 text-slate-600">
            {t(
              "Roads from the public OSRM router and places from OpenStreetMap Nominatim. Water depths are estimates from Open-Meteo rainfall and BBMP flood-prone reference points, or depths reported by residents and confirmed by moderators. Not a safe-travel guarantee: never drive into water you cannot see the bottom of.",
            )}
          </p>
        </div>
      </div>

      {offer && (
        <Modal
          titleId="reroute-title"
          kicker={t("Conditions changed")}
          title={t("A drier route is available")}
          sub={t("Compare water on the road before you switch.")}
          onClose={() => {
            declined.current.add(offer.route.id);
            setOffer(null);
          }}
        >
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-600">
              <tr>
                <th className="py-2" />
                <th className="py-2">{t("Current route")}</th>
                <th className="py-2">{t("Suggested route")}</th>
              </tr>
            </thead>
            <tbody>
              {[
                [t("Deepest water"), `${offer.current.maxDepthCm} cm`, `${offer.next.maxDepthCm} cm`],
                [t("Wet stretches"), `${offer.current.wetKm} km`, `${offer.next.wetKm} km`],
                [t("Flooded spots (10 cm+)"), String(offer.current.hotspots.filter((h) => h.depthCm >= 10).length), String(offer.next.hotspots.filter((h) => h.depthCm >= 10).length)],
                [t("Travel time"), `${Math.round(offer.currentRoute.minutes)} ${t("min")}`, `${Math.round(offer.route.minutes)} ${t("min")}`],
              ].map(([label, a, b]) => (
                <tr key={label} className="border-t border-slate-100">
                  <th scope="row" className="py-2 pr-2 font-semibold">{label}</th>
                  <td className="py-2">{a}</td>
                  <td className="py-2 font-bold text-emerald-700">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {offer.current.hotspots[0] && (
            <p className="mt-3 text-xs text-slate-600">
              {t("Worst spot on your route:")}{" "}
              <b translate="no">{offer.current.hotspots[0].label || t("Unnamed road")}</b> ·{" "}
              {offer.current.hotspots[0].depthCm >= DEEP_CM ? t("may be impassable") : t("about {cm} cm", { cm: offer.current.hotspots[0].depthCm })}{" "}
              ({t(sourceLabel(offer.current.hotspots[0].source))})
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              className="btn-primary flex-1 justify-center"
              onClick={() => {
                setRoutes((list) => (list.some((r) => r.id === offer.route.id) ? list : [...list, offer.route]));
                setActiveId(offer.route.id);
                setOffer(null);
                notify(t("Switched to the drier route."));
              }}
            >
              {t("Switch route")}
            </button>
            <button
              className="btn-secondary flex-1 justify-center"
              onClick={() => {
                declined.current.add(offer.route.id);
                setOffer(null);
              }}
            >
              {t("Keep current route")}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
