"use client";
import { useEffect, useRef, useState } from "react";
import type { Zone } from "../lib/demo";
import { severity, severityLabel } from "../lib/demo";
import { SEVERITY_COLOR } from "./ui";
import { useT } from "./I18n";
import { labelZoomButtons } from "./mapLabels";
import {
  BBMP_LAYERS,
  bbmpPopupHtml,
  loadBbmpLayer,
  type BbmpLayerId,
  type BbmpPoint,
} from "../lib/bbmp";
type Props = {
  zones: Zone[];
  risks: Record<string, number>;
  selected?: string;
  onSelect?: (id: string) => void;
  route?: {
    usual: string[];
    safer: string[];
    /** Road geometry ([lat, lng]) to draw instead of straight stop-to-stop lines. */
    roads?: { usual?: [number, number][]; safer?: [number, number][] };
  };
  height?: string;
  /** Whether the BBMP reference layers start switched on. */
  bbmpDefaultVisible?: boolean;
  /** Scores use live rainfall rather than a chosen scenario. */
  live?: boolean;
};
export default function RiskMap({
  zones,
  risks,
  selected,
  onSelect,
  route,
  height = "410px",
  bbmpDefaultVisible = false,
  live = false,
}: Props) {
  const { t, tx } = useT();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
    labelZoomButtons(container.current, t);
  }, [t]);
  const [mapReady, setMapReady] = useState(false),
    [mapError, setMapError] = useState(""),
    [attempt, setAttempt] = useState(0);
  const [visible, setVisible] = useState<Record<BbmpLayerId, boolean>>(() => ({
      "flood-prone": bbmpDefaultVisible,
      "low-lying": bbmpDefaultVisible,
      "flood-vulnerable": bbmpDefaultVisible,
    })),
    [bbmpData, setBbmpData] = useState<
      Partial<Record<BbmpLayerId, BbmpPoint[]>>
    >({}),
    [bbmpError, setBbmpError] = useState(""),
    [bbmpAttempt, setBbmpAttempt] = useState(0),
    [panelOpen, setPanelOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null),
    mapRef = useRef<import("leaflet").Map | null>(null),
    layers = useRef<import("leaflet").Layer[]>([]),
    overlays = useRef<import("leaflet").Layer[]>([]),
    renderer = useRef<import("leaflet").Renderer | null>(null),
    cb = useRef(onSelect),
    zonesRef = useRef(zones),
    hasRoute = useRef(Boolean(route));
  cb.current = onSelect;
  useEffect(() => {
    let disposed = false;
    let map: import("leaflet").Map | null = null;
    let resize: ResizeObserver | undefined;
    setMapReady(false);
    setMapError("");
    (async () => {
      try {
        const L = await import("leaflet");
        if (disposed || !container.current || mapRef.current) return;
        map = L.map(container.current, {
          scrollWheelZoom: false,
          zoomControl: false,
          attributionControl: true,
        }).setView([12.972, 77.615], 11);
        // On phones, frame the locations so markers clear the overlays at the
        // top (label, BBMP panel) and bottom (legend) instead of hiding under them.
        if (
          container.current.clientWidth < 640 &&
          !hasRoute.current &&
          zonesRef.current.length
        )
          map.fitBounds(
            L.latLngBounds(zonesRef.current.map((z) => [z.lat, z.lng])),
            {
              paddingTopLeft: [32, 72],
              paddingBottomRight: [40, 60],
              maxZoom: 12,
              animate: false,
            },
          );
        mapRef.current = map;
        renderer.current = L.canvas({ padding: 0.5 });
        setMapReady(true);
        L.control.zoom({ position: "bottomright" }).addTo(map);
        labelZoomButtons(container.current, tRef.current);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
          maxZoom: 19,
        })
          .on("tileerror", () => {
            if (!disposed)
              setMapError(
                "Some background map tiles could not load. Zone data remains available below.",
              );
          })
          .addTo(map);
        resize = new ResizeObserver(() => map?.invalidateSize());
        resize.observe(container.current);
      } catch {
        if (!disposed)
          setMapError(
            "The interactive map could not load. Use the zone list below.",
          );
      }
    })();
    return () => {
      disposed = true;
      resize?.disconnect();
      map?.remove();
      mapRef.current = null;
      renderer.current = null;
      layers.current = [];
      overlays.current = [];
    };
  }, [attempt]);
  useEffect(() => {
    let cancelled = false;
    setBbmpError("");
    Promise.allSettled(BBMP_LAYERS.map((l) => loadBbmpLayer(l.id))).then(
      (results) => {
        if (cancelled) return;
        const next: Partial<Record<BbmpLayerId, BbmpPoint[]>> = {};
        const failed: string[] = [];
        results.forEach((r, i) => {
          if (r.status === "fulfilled") next[BBMP_LAYERS[i].id] = r.value;
          else failed.push(BBMP_LAYERS[i].label);
        });
        setBbmpData(next);
        if (failed.length)
          setBbmpError(`Could not load: ${failed.join(", ")}.`);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [bbmpAttempt]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await import("leaflet");
      if (cancelled || !mapRef.current) return;
      const m = mapRef.current;
      overlays.current.forEach((l) => m.removeLayer(l));
      overlays.current = [];
      for (const layer of BBMP_LAYERS) {
        const points = bbmpData[layer.id];
        if (!visible[layer.id] || !points) continue;
        const group = L.layerGroup();
        for (const p of points) {
          const tooltip = document.createElement("span");
          tooltip.textContent = p.name;
          L.circleMarker([p.lat, p.lng], {
            renderer: renderer.current ?? undefined,
            radius: 4,
            color: "#ffffff",
            weight: 1,
            opacity: 0.7,
            fillColor: layer.color,
            fillOpacity: 0.55,
          })
            .bindTooltip(tooltip, { direction: "top", offset: [0, -6] })
            .bindPopup(bbmpPopupHtml(layer, p, t))
            .addTo(group);
        }
        group.addTo(m);
        overlays.current.push(group);
      }
    })().catch(() => {
      if (!cancelled) setBbmpError("BBMP layers could not be drawn.");
    });
    return () => {
      cancelled = true;
    };
  }, [bbmpData, visible, mapReady]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await import("leaflet");
      if (cancelled || !mapRef.current) return;
      const m = mapRef.current;
      layers.current.forEach((l) => m.removeLayer(l));
      layers.current = [];
      zones.forEach((z) => {
        const n = risks[z.id] ?? 0,
          level = severity(n),
          c = SEVERITY_COLOR[level],
          ink = level === "watch" ? "#1f2937" : "#ffffff",
          active = selected === z.id,
          size = active ? 48 : 44;
        // High risk also gets a "!" badge so it is not signalled by colour alone.
        const badge =
          level === "high"
            ? `<span aria-hidden="true" style="position:absolute;top:-4px;right:-4px;display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:#7f1d1d;color:#fff;border:2px solid #fff;font:800 11px Arial">!</span>`
            : "";
        const html = `<div style="position:relative;display:grid;place-items:center;width:${size}px;height:${size}px;border-radius:50%;background:${c};border:3px solid #fff;color:${ink};font:700 14px Arial;box-shadow:0 3px 14px #091e3540;${active ? "outline:3px solid #1e4ed8;outline-offset:2px;" : ""}">${n}${badge}</div>`;
        const label = t("{name}: {level}, score {n} out of 100", {
          name: t(z.name),
          level: t(severityLabel(n)),
          n,
        });
        const marker = L.marker([z.lat, z.lng], {
          icon: L.divIcon({
            html,
            className: "",
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          }),
          keyboard: Boolean(cb.current),
          zIndexOffset: active ? 1000 : 0,
        })
          .addTo(m)
          .bindTooltip(`${t(z.name)} · ${n}/100`, {
            direction: "top",
            offset: [0, -24],
          });
        const el = marker.getElement();
        if (el) {
          el.setAttribute("aria-label", label);
          if (cb.current) el.setAttribute("aria-pressed", String(active));
          else el.removeAttribute("tabindex");
        }
        marker.on("click", () => cb.current?.(z.id));
        layers.current.push(marker);
      });
      if (route) {
        const coordinates = (ids: string[]) =>
          ids
            .map((id) => zones.find((z) => z.id === id))
            .filter((z): z is Zone => Boolean(z))
            .map((z) => [z.lat, z.lng] as [number, number]);
        const a = route.roads?.usual ?? coordinates(route.usual),
          b = route.roads?.safer ?? coordinates(route.safer);
        if (a.length > 1) {
          const line = L.polyline(a, {
            color: "#8999ac",
            weight: 7,
            dashArray: "7 10",
            opacity: 0.8,
          }).addTo(m);
          layers.current.push(line);
        }
        if (b.length) {
          const line = L.polyline(b, {
            color: "#2563eb",
            weight: 5,
            opacity: 0.95,
          }).addTo(m);
          layers.current.push(line);
          m.fitBounds(L.latLngBounds([...a, ...b]).pad(0.2), {
            animate: false,
          });
        }
      }
    })().catch(() => {
      if (!cancelled)
        setMapError("Map layers could not update. Use the zone list below.");
    });
    return () => {
      cancelled = true;
    };
  }, [zones, risks, selected, route, mapReady, t]);
  return (
    <div>
      <div
        className="relative w-full overflow-hidden bg-[#e5edf1]"
        style={{ height }}
      >
        <div
          ref={container}
          className="h-full w-full"
          aria-label={t(
            "Interactive map of modelled flood risk and BBMP reference locations around Bengaluru",
          )}
          role="region"
        />
        {!mapReady && !mapError && (
          <p
            role="status"
            className="absolute inset-0 grid place-items-center text-sm text-slate-600"
          >
            {t("Loading map…")}
          </p>
        )}
        <div className="pointer-events-none absolute left-3 top-3 z-[400] rounded-lg border border-white/90 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm">
          {live ? t("Model · live rainfall") : t("Model · rainfall scenario")}
        </div>
        <details
          open={panelOpen}
          onToggle={(e) => setPanelOpen(e.currentTarget.open)}
          className={`absolute right-3 top-3 z-[450] rounded-lg border border-white/90 bg-white/95 text-xs text-slate-700 shadow-sm ${panelOpen ? "w-56" : "w-auto"}`}
        >
          <summary className="flex min-h-11 cursor-pointer select-none items-center px-3 text-xs font-semibold text-slate-700">
            {Object.values(visible).some(Boolean)
              ? t("BBMP layers · {n} on", {
                  n: Object.values(visible).filter(Boolean).length,
                })
              : t("BBMP layers · off")}
          </summary>
          <fieldset className="space-y-1.5 px-3 pb-3">
            <legend className="sr-only">{t("Toggle BBMP map layers")}</legend>
            {BBMP_LAYERS.map((l) => {
              const count = bbmpData[l.id]?.length;
              return (
                <label
                  key={l.id}
                  className="flex min-h-11 cursor-pointer items-center gap-2"
                  title={t(l.description)}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-blue-600"
                    checked={visible[l.id]}
                    onChange={(e) =>
                      setVisible((v) => ({ ...v, [l.id]: e.target.checked }))
                    }
                  />
                  <i
                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white"
                    style={{ background: l.color }}
                  />
                  <span className="flex-1">{t(l.label)}</span>
                  <span className="tabular-nums text-slate-600">
                    {count ?? "…"}
                  </span>
                </label>
              );
            })}
            {bbmpError && (
              <p role="status" className="pt-1 text-xs text-amber-800">
                {tx(bbmpError)}{" "}
                <button
                  type="button"
                  className="font-bold underline"
                  onClick={() => setBbmpAttempt((n) => n + 1)}
                >
                  {t("Retry")}
                </button>
              </p>
            )}
            <p className="pt-1 text-xs leading-snug text-slate-600">
              {t(
                "Reference locations, not current flooding. Export date and licence unverified.",
              )}
            </p>
          </fieldset>
        </details>
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex max-w-[calc(100%-5rem)] flex-wrap gap-x-3 gap-y-1 rounded-lg bg-white/95 px-3 py-2 text-xs text-slate-700 shadow-sm">
          <span>
            <i
              className="legend-dot"
              style={{ background: SEVERITY_COLOR.low }}
            />{" "}
            {t("Low")}
          </span>
          <span>
            <i
              className="legend-dot"
              style={{ background: SEVERITY_COLOR.watch }}
            />{" "}
            {t("Watch")}
          </span>
          <span>
            <i
              className="legend-dot"
              style={{ background: SEVERITY_COLOR.high }}
            />{" "}
            {t("High")} <b aria-hidden="true">!</b>
          </span>
          {BBMP_LAYERS.filter((l) => visible[l.id]).map((l) => (
            <span key={l.id}>
              <i
                className="legend-dot opacity-70"
                style={{ background: l.color, width: 7, height: 7 }}
              />{" "}
              {t("BBMP · {layer}", { layer: t(l.label) })}
            </span>
          ))}
        </div>
      </div>
      {mapError && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 bg-amber-50 p-3 text-xs text-amber-900"
        >
          <p>{tx(mapError)}</p>
          <button
            className="shrink-0 font-bold underline"
            onClick={() => setAttempt((n) => n + 1)}
          >
            {t("Retry map")}
          </button>
        </div>
      )}
      <div
        role="group"
        aria-label={t("Map locations")}
        className="flex flex-wrap gap-2 border-t border-slate-100 bg-white p-3"
      >
        {zones.map((z) =>
          onSelect ? (
            <button
              key={z.id}
              aria-pressed={selected === z.id}
              onClick={() => onSelect(z.id)}
              className={`min-h-11 rounded-lg border px-3 text-xs transition-colors ${selected === z.id ? "border-blue-300 bg-blue-50 font-semibold text-blue-800" : "border-slate-200 text-slate-700 hover:bg-slate-50"}`}
            >
              {t(z.name)} · {risks[z.id] ?? 0}/100
            </button>
          ) : (
            <span key={z.id} className="text-xs text-slate-700">
              {t(z.name)} · {risks[z.id] ?? 0}/100
            </span>
          ),
        )}
      </div>
    </div>
  );
}
