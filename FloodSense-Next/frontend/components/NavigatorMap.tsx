"use client";
import { useEffect, useRef, useState } from "react";
import type { Assessment, LatLng, RouteCandidate } from "../lib/navigator";
import { DEEP_CM, WET_CM } from "../lib/navigator";
import { useT } from "./I18n";
import { labelZoomButtons } from "./mapLabels";

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export const depthColour = (cm: number) =>
  cm >= DEEP_CM ? "#b91c1c" : cm >= 15 ? "#ea580c" : cm >= WET_CM ? "#f59e0b" : "#0ea5e9";

/** Routes, water hotspots (with depth popups) and the driver's position. */
export default function NavigatorMap({
  routes,
  assessments,
  activeId,
  from,
  to,
  position,
  onSelectRoute,
}: {
  routes: RouteCandidate[];
  assessments: Record<string, Assessment>;
  activeId: string | null;
  from: LatLng | null;
  to: LatLng | null;
  position: LatLng | null;
  onSelectRoute: (id: string) => void;
}) {
  const { t, tx } = useT();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const routeLayer = useRef<import("leaflet").LayerGroup | null>(null);
  const posLayer = useRef<import("leaflet").LayerGroup | null>(null);
  const select = useRef(onSelectRoute);
  select.current = onSelectRoute;
  const [ready, setReady] = useState(false);
  const fitted = useRef("");

  useEffect(() => {
    let map: import("leaflet").Map | null = null;
    let disposed = false;
    (async () => {
      const L = await import("leaflet");
      if (disposed || !container.current) return;
      map = L.map(container.current, { zoomControl: false }).setView([12.95, 77.62], 12);
      L.control.zoom({ position: "bottomright" }).addTo(map);
      labelZoomButtons(container.current, t);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        maxZoom: 19,
      }).addTo(map);
      routeLayer.current = L.layerGroup().addTo(map);
      posLayer.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setReady(true);
    })();
    return () => {
      disposed = true;
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await import("leaflet");
      const map = mapRef.current,
        group = routeLayer.current;
      if (cancelled || !map || !group) return;
      group.clearLayers();
      // Alternatives first (grey), then the active route on top (blue).
      const ordered = [...routes].sort((a) => (a.id === activeId ? 1 : -1));
      for (const r of ordered) {
        const active = r.id === activeId;
        const a = assessments[r.id];
        L.polyline(r.coords, {
          color: active ? "#1d4ed8" : "#64748b",
          weight: active ? 7 : 5,
          opacity: active ? 0.9 : 0.55,
          dashArray: active ? undefined : "8 8",
        })
          .bindTooltip(
            `${Math.round(r.minutes)} ${t("min")} · ${r.km.toFixed(1)} km${a ? ` · ${t("max water {cm} cm", { cm: a.maxDepthCm })}` : ""}`,
            { sticky: true },
          )
          .on("click", () => select.current(r.id))
          .addTo(group);
        if (!a) continue;
        for (const h of a.hotspots) {
          if (!active && h.depthCm < WET_CM) continue;
          const colour = depthColour(h.depthCm);
          const source =
            h.source === "report"
              ? t("Reported by a resident (confirmed by a moderator)")
              : h.source === "simulated"
                ? t("Simulated")
                : t("Estimated from rainfall and flood-prone locations");
          // Popup compares this spot's water with the other routes' worst spot.
          const others = routes
            .filter((o) => o.id !== r.id && assessments[o.id])
            .map((o) => `${t("Other route")}: ${t("max {cm} cm", { cm: assessments[o.id].maxDepthCm })}, ${Math.round(o.minutes)} ${t("min")}`)
            .join("<br>");
          L.circleMarker([h.lat, h.lng], {
            radius: Math.min(16, 6 + h.depthCm / 4),
            color: "#fff",
            weight: 2,
            fillColor: colour,
            fillOpacity: 0.95,
          })
            .bindPopup(
              `<div style="font:13px system-ui;min-width:190px"><b style="color:${colour}">${t("About {cm} cm of water", { cm: h.depthCm })}</b><br>${h.label ? `<span translate="no">${esc(h.label)}</span><br>` : ""}<span style="color:#475569">${esc(source)}</span><br>${t("Rain here: {mm} mm/hr", { mm: h.rainMmHr.toFixed(1) })}${others ? `<hr style="margin:6px 0">${others}` : ""}</div>`,
            )
            .addTo(group);
        }
      }
      const pin = (p: LatLng, label: string, colour: string) =>
        L.marker([p.lat, p.lng], {
          icon: L.divIcon({
            className: "",
            html: `<div style="width:22px;height:22px;border-radius:50%;background:${colour};border:4px solid #fff;box-shadow:0 2px 8px #0005"></div>`,
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          }),
          title: label,
        }).addTo(group);
      if (from) pin(from, t("Start"), "#059669");
      if (to) pin(to, t("Destination"), "#dc2626");
      const key = routes.map((r) => r.id).join();
      if (routes.length && fitted.current !== key) {
        fitted.current = key;
        map.fitBounds(L.latLngBounds(routes.flatMap((r) => r.coords)), { padding: [40, 40], animate: false });
      } else if (!routes.length && from && to) {
        map.fitBounds(L.latLngBounds([[from.lat, from.lng], [to.lat, to.lng]]), { padding: [60, 60], animate: false });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [routes, assessments, activeId, from, to, ready, t]);

  useEffect(() => {
    (async () => {
      const L = await import("leaflet");
      const group = posLayer.current;
      if (!group) return;
      group.clearLayers();
      if (!position) return;
      L.circleMarker([position.lat, position.lng], {
        radius: 9,
        color: "#fff",
        weight: 3,
        fillColor: "#2563eb",
        fillOpacity: 1,
      })
        .bindTooltip(t("You are here"))
        .addTo(group);
    })();
  }, [position, ready, t]);

  return (
    <div className="relative h-[420px] w-full overflow-hidden rounded-xl bg-[#e5edf1] lg:h-[560px]">
      <div
        ref={container}
        className="h-full w-full"
        role="region"
        aria-label={t("Map of routes and water on the road")}
      />
      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-white/95 px-3 py-2 text-xs text-slate-700 shadow-sm">
        {[
          [5, "Under 10 cm"],
          [WET_CM, "10–15 cm"],
          [15, "15–30 cm"],
          [DEEP_CM, "30 cm or more"],
        ].map(([cm, label]) => (
          <span key={label} className="flex items-center gap-1">
            <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ background: depthColour(cm as number) }} />
            {tx(label as string)}
          </span>
        ))}
      </div>
    </div>
  );
}
