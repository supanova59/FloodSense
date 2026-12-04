"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchWeather,
  type LocationWeather,
  type WeatherPoint,
} from "./weather";

export type LiveWeatherState = {
  data: Record<string, LocationWeather>;
  status: "loading" | "ready" | "error";
  error: string;
  updatedAt: number | null;
  refresh: () => void;
};

/** Polls Open-Meteo for every point; pauses while the tab is hidden and refreshes on return. */
export function useLiveWeather(
  points: WeatherPoint[],
  intervalMs = 10 * 60_000,
): LiveWeatherState {
  const [data, setData] = useState<Record<string, LocationWeather>>({});
  const [status, setStatus] = useState<LiveWeatherState["status"]>("loading");
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const key = points.map((p) => `${p.id}:${p.lat}:${p.lng}`).join("|");
  const pointsRef = useRef(points);
  pointsRef.current = points;
  const controller = useRef<AbortController | null>(null);
  const lastFetch = useRef(0);

  const load = useCallback(async () => {
    if (!pointsRef.current.length) return;
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    lastFetch.current = Date.now();
    try {
      const timeout = setTimeout(() => c.abort(), 15000);
      const result = await fetchWeather(pointsRef.current, c.signal).finally(
        () => clearTimeout(timeout),
      );
      if (c.signal.aborted) return;
      setData(result);
      setUpdatedAt(Date.now());
      setError("");
      setStatus("ready");
    } catch (e) {
      if (controller.current !== c) return;
      setError(
        e instanceof Error && e.name !== "AbortError"
          ? e.message
          : "Weather service did not respond.",
      );
      // Do not keep stale readings labelled as live or generating current alerts.
      setData({});
      setUpdatedAt(null);
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, intervalMs);
    const onVisible = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastFetch.current > intervalMs
      )
        void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      controller.current?.abort();
    };
  }, [key, intervalMs, load]);

  return { data, status, error, updatedAt, refresh: () => void load() };
}
