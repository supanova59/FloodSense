"use client";
// Real-time weather alerts pushed by the backend over Socket.IO.
// The backend checks every area every few minutes and emits "weatherAlert"
// whenever an area's level changes; this hook keeps the latest per area.
import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { ALERT_RANK, type AlertLevel, type WeatherAlert } from "./weather";

export type ServerAlert = {
  areaSlug: string;
  areaName: string;
  level: AlertLevel;
  title: string;
  reasons: string[];
  advice: string;
  simulated?: boolean;
  timestamp: string;
};
export type RealtimeStatus = "off" | "connecting" | "connected" | "unavailable";

const LEVELS = new Set(Object.keys(ALERT_RANK));
const str = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");

/** Validates a pushed alert; returns null for anything malformed. */
export function parseServerAlert(value: unknown): ServerAlert | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (!/^[a-z0-9-]{1,80}$/.test(str(v.areaSlug)) || !LEVELS.has(v.level as string)) return null;
  return {
    areaSlug: str(v.areaSlug),
    areaName: str(v.areaName, 80),
    level: v.level as AlertLevel,
    title: str(v.title, 160),
    reasons: Array.isArray(v.reasons) ? v.reasons.map((r) => str(r, 200)).filter(Boolean).slice(0, 6) : [],
    advice: str(v.advice, 300),
    simulated: v.simulated === true,
    timestamp: str(v.timestamp, 40),
  };
}

/** Merges server alerts into the client's own alerts; the higher level wins per place. */
export function mergeAlerts(client: WeatherAlert[], server: ServerAlert[]): WeatherAlert[] {
  const byId = new Map(client.map((a) => [a.id, a]));
  for (const s of server) {
    if (s.level === "none") continue;
    const existing = byId.get(s.areaSlug);
    if (!existing || ALERT_RANK[s.level] > ALERT_RANK[existing.level])
      byId.set(s.areaSlug, { id: s.areaSlug, level: s.level, title: s.title, reasons: s.reasons, advice: s.advice });
  }
  return [...byId.values()];
}

export function useRealtimeAlerts(url = process.env.NEXT_PUBLIC_STREET_SOCKET_URL) {
  const [alerts, setAlerts] = useState<Record<string, ServerAlert>>({});
  const [status, setStatus] = useState<RealtimeStatus>(url ? "connecting" : "off");
  useEffect(() => {
    if (!url) return;
    // Websocket first, long-polling as a fallback for networks that block it.
    const socket = io(url, { transports: ["websocket", "polling"], reconnectionDelayMax: 30000 });
    const apply = (value: unknown) => {
      const a = parseServerAlert(value);
      if (a) setAlerts((all) => ({ ...all, [a.areaSlug]: a }));
    };
    socket.on("connect", () => setStatus("connected"));
    socket.on("disconnect", () => setStatus("connecting"));
    socket.on("connect_error", () => setStatus("unavailable"));
    socket.on("weatherSnapshot", (list: unknown) => Array.isArray(list) && list.forEach(apply));
    socket.on("weatherAlert", apply);
    return () => {
      socket.disconnect();
    };
  }, [url]);
  return { alerts: Object.values(alerts), status };
}
