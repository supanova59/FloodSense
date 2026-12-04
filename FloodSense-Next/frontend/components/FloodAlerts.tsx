"use client";
import { useEffect, useRef, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { getZone } from "../lib/demo";
import { readStored, writeStored } from "../lib/storage";
import { useApp } from "./AppProvider";

// Opt-in alerts for one location. They are checked in the browser against
// Live readings (refreshed every 5 minutes) while FloodSense is open; there is
// no server push yet, so nothing arrives when the app is closed.

const AREA_KEY = "floodsense-alert-area";
const LAST_KEY = "floodsense-alert-last";
const HIGH = 65;

const canNotify = () =>
  typeof window !== "undefined" && "Notification" in window;

async function showSystemNotification(title: string, body: string) {
  if (!canNotify() || Notification.permission !== "granted") return;
  const options = {
    body,
    icon: "/app-icon/192",
    tag: "floodsense-alert",
    data: { url: "/" },
  };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration)
      return void (await registration.showNotification(title, options));
    new Notification(title, options);
  } catch {
    // Some browsers only allow notifications from a service worker.
  }
}

/** Shared watched-area state, kept in localStorage and synced across tabs. */
function useAlertArea() {
  const [area, setAreaState] = useState<string | null>(null);
  useEffect(() => {
    setAreaState(readStored(AREA_KEY) || null);
    const sync = (e: StorageEvent) =>
      e.key === AREA_KEY && setAreaState(e.newValue || null);
    const local = () => setAreaState(readStored(AREA_KEY) || null);
    window.addEventListener("storage", sync);
    window.addEventListener("floodsense-alert-area", local);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("floodsense-alert-area", local);
    };
  }, []);
  const setArea = (id: string | null) => {
    writeStored(AREA_KEY, id ?? "");
    writeStored(LAST_KEY, "");
    window.dispatchEvent(new Event("floodsense-alert-area"));
  };
  return [area, setArea] as const;
}

/** Watches the chosen location and raises an alert when it turns high risk. */
export function AlertWatcher() {
  const { mode, live, risks, notify } = useApp();
  const [area] = useAlertArea();
  const announced = useRef<string | null>(null);
  useEffect(() => {
    if (!area || mode !== "live" || live.status !== "ready") return;
    const risk = risks[area];
    if (typeof risk !== "number") return;
    const stamp = `${area}:high`;
    if (risk < HIGH) {
      announced.current = null;
      writeStored(LAST_KEY, "");
      return;
    }
    if (announced.current === stamp || readStored(LAST_KEY) === stamp) return;
    announced.current = stamp;
    writeStored(LAST_KEY, stamp);
    const name = getZone(area).name;
    const message = `${name} is now high risk (${risk}/100) on the latest Live reading.`;
    notify(message);
    void showSystemNotification(
      `FloodSense: ${name} high risk`,
      `${message} Prototype alert, not an official warning.`,
    );
  }, [area, mode, live.status, live.updatedAt, risks, notify]);
  return null;
}

/** Button to turn alerts on or off for the given location. */
export function AlertToggle({ area }: { area: string }) {
  const { mode } = useApp();
  const [watched, setWatched] = useAlertArea();
  const [denied, setDenied] = useState(false);
  const name = getZone(area).name;
  const on = watched === area;

  async function toggle() {
    if (on) return setWatched(null);
    setWatched(area);
    if (canNotify() && Notification.permission === "default") {
      const result = await Notification.requestPermission().catch(
        () => "denied",
      );
      setDenied(result !== "granted");
    } else {
      setDenied(canNotify() && Notification.permission === "denied");
    }
  }

  return (
    <div className="mt-5 rounded-xl border border-slate-200 p-3">
      <button
        type="button"
        aria-pressed={on}
        onClick={() => void toggle()}
        className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold ${on ? "bg-blue-50 text-blue-800" : "btn-secondary"}`}
      >
        {on ? (
          <BellOff size={16} aria-hidden="true" />
        ) : (
          <Bell size={16} aria-hidden="true" />
        )}
        {on ? `Stop alerts for ${name}` : `Alert me if ${name} turns high risk`}
      </button>
      <p className="mt-2 text-xs leading-5 text-slate-600">
        {on && watched
          ? `Alerts are on for ${name}. `
          : watched
            ? `Alerts are on for ${getZone(watched).name}; choosing this location moves them here. `
            : ""}
        Checked against Live readings every 5 minutes while FloodSense is open
        {mode !== "live" ? " (switch to Live to start checking)" : ""}. A
        prototype alert, not an official warning.
        {denied &&
          " Browser notifications are blocked, so alerts appear in the page only."}
      </p>
    </div>
  );
}
