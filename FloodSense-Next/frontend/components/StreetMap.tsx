"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "./I18n";
import { labelZoomButtons } from "./mapLabels";

export type StreetPin = {
  id: string;
  name: string;
  floodStatus: string;
  currentWaterDepthCm: number | null;
  coordinates?: { lat: number; lng: number } | null;
};

const STYLE: Record<
  string,
  { bg: string; ink: string; mark: string; label: string }
> = {
  CLEAR: { bg: "#047857", ink: "#fff", mark: "✓", label: "Clear" },
  WATERLOGGED: {
    bg: "#f59e0b",
    ink: "#1f2937",
    mark: "~",
    label: "Waterlogged",
  },
  FLOODED: { bg: "#e11d48", ink: "#fff", mark: "!", label: "Flooded" },
  IMPASSABLE: { bg: "#7f1d1d", ink: "#fff", mark: "✕", label: "Impassable" },
};
const UNKNOWN = { bg: "#64748b", ink: "#fff", mark: "?", label: "Unknown" };

/** Street status pins for one neighbourhood area. Selecting a pin calls onSelect. */
export default function StreetMap({
  streets,
  onSelect,
}: {
  streets: StreetPin[];
  onSelect: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layer = useRef<import("leaflet").LayerGroup | null>(null);
  const { t, tx } = useT();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
    labelZoomButtons(container.current, t);
  }, [t]);
  const cb = useRef(onSelect);
  cb.current = onSelect;
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let map: import("leaflet").Map | null = null;
    let disposed = false;
    (async () => {
      try {
        const L = await import("leaflet");
        if (disposed || !container.current) return;
        map = L.map(container.current, {
          scrollWheelZoom: false,
          zoomControl: false,
        }).setView([12.95, 77.66], 13);
        L.control.zoom({ position: "bottomright" }).addTo(map);
        labelZoomButtons(container.current, tRef.current);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
          maxZoom: 19,
        }).addTo(map);
        layer.current = L.layerGroup().addTo(map);
        mapRef.current = map;
        setReady(true);
      } catch {
        if (!disposed)
          setError("The street map could not load. Use the list below.");
      }
    })();
    return () => {
      disposed = true;
      map?.remove();
      mapRef.current = null;
      layer.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await import("leaflet");
      const map = mapRef.current,
        group = layer.current;
      if (cancelled || !map || !group) return;
      group.clearLayers();
      const placed = streets.filter((s) => s.coordinates);
      for (const s of placed) {
        const st = STYLE[s.floodStatus] ?? UNKNOWN;
        const depth =
          s.currentWaterDepthCm === null
            ? t("no current reading")
            : `${s.currentWaterDepthCm} cm`;
        const marker = L.marker([s.coordinates!.lat, s.coordinates!.lng], {
          icon: L.divIcon({
            className: "",
            html: `<div style="display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:${st.bg};color:${st.ink};border:3px solid #fff;box-shadow:0 2px 10px #091e3540;font:800 15px Arial">${st.mark}</div>`,
            iconSize: [36, 36],
            iconAnchor: [18, 18],
          }),
        })
          .bindTooltip(`${s.name} · ${t(st.label)}`, {
            direction: "top",
            offset: [0, -18],
          })
          .on("click", () => cb.current(s.id))
          .addTo(group);
        const el = marker.getElement();
        el?.setAttribute("aria-label", `${s.name}: ${t(st.label)}, ${depth}`);
        // The label starts with the street name, which is shown as written.
        el?.setAttribute("translate", "no");
      }
      if (placed.length)
        map.fitBounds(
          L.latLngBounds(
            placed.map((s) => [s.coordinates!.lat, s.coordinates!.lng]),
          ),
          { padding: [48, 48], maxZoom: 15, animate: false },
        );
    })();
    return () => {
      cancelled = true;
    };
  }, [streets, ready, t]);

  return (
    <div>
      <div className="relative h-[300px] w-full overflow-hidden rounded-xl bg-[#e5edf1]">
        <div
          ref={container}
          className="h-full w-full"
          role="region"
          aria-label={t("Map of street conditions in the selected area")}
        />
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-white/95 px-3 py-2 text-xs text-slate-700 shadow-sm">
          {[...Object.values(STYLE), UNKNOWN].map((st) => (
            <span key={st.label} className="flex items-center gap-1">
              <span
                aria-hidden="true"
                className="grid h-4 w-4 place-items-center rounded-full text-[10px] font-extrabold"
                style={{ background: st.bg, color: st.ink }}
              >
                {st.mark}
              </span>
              {t(st.label)}
            </span>
          ))}
        </div>
      </div>
      {error && <p className="mt-2 text-xs text-amber-900">{tx(error)}</p>}
    </div>
  );
}
