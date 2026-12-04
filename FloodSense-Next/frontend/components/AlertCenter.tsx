"use client";
import { Bell, BellOff, BellRing, Phone, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  ALERT_LABEL,
  ALERT_RANK,
  shouldNotify,
  type AlertLevel,
  type WeatherAlert,
} from "../lib/weather";

const STORE = "floodsense-alert-history";
const PREF = "floodsense-alert-notifications";

type History = Record<string, { level: AlertLevel; at: number }>;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: notifications may repeat */
  }
}

export const levelStyle: Record<AlertLevel, string> = {
  none: "border-emerald-200 bg-emerald-50 text-emerald-800",
  advisory: "border-sky-200 bg-sky-50 text-sky-800",
  watch: "border-amber-200 bg-amber-50 text-amber-900",
  warning: "border-orange-300 bg-orange-50 text-orange-900",
  severe: "border-rose-300 bg-rose-50 text-rose-900",
};
export const levelDot: Record<AlertLevel, string> = {
  none: "bg-emerald-500",
  advisory: "bg-sky-500",
  watch: "bg-amber-500",
  warning: "bg-orange-500",
  severe: "bg-rose-600",
};

const notificationsSupported = () =>
  typeof window !== "undefined" && "Notification" in window;

function sendBrowserNotification(title: string, body: string, tag: string) {
  if (!notificationsSupported() || Notification.permission !== "granted")
    return false;
  try {
    new Notification(title, { body, tag });
    return true;
  } catch {
    return false; // e.g. Android Chrome requires a service worker
  }
}

/** Header bell: alert list, browser-notification opt-in and de-duplicated delivery. */
export function AlertBell({
  alerts,
  onToast,
}: {
  alerts: WeatherAlert[];
  onToast: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [permission, setPermission] = useState<string>("default");
  const panel = useRef<HTMLDivElement>(null);
  const active = alerts
    .filter((a) => ALERT_RANK[a.level] >= ALERT_RANK.advisory)
    .sort((a, b) => ALERT_RANK[b.level] - ALERT_RANK[a.level]);
  const serious = active.filter((a) => ALERT_RANK[a.level] >= ALERT_RANK.watch);

  useEffect(() => {
    setEnabled(readJson(PREF, false));
    if (notificationsSupported()) setPermission(Notification.permission);
    else setPermission("unsupported");
  }, []);

  // Deliver new or escalated alerts once per level (warnings repeat after 3 h).
  useEffect(() => {
    if (!alerts.length) return;
    const history = readJson<History>(STORE, {});
    const now = Date.now();
    const fresh = alerts.filter((a) =>
      shouldNotify(history[a.id], a.level, now),
    );
    for (const a of alerts)
      if (ALERT_RANK[a.level] < ALERT_RANK.watch) delete history[a.id];
    if (!fresh.length) return writeJson(STORE, history);
    fresh.forEach((a) => (history[a.id] = { level: a.level, at: now }));
    writeJson(STORE, history);
    const top = fresh.sort(
      (a, b) => ALERT_RANK[b.level] - ALERT_RANK[a.level],
    )[0];
    onToast(
      `${top.title}${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ""}`,
    );
    if (enabled)
      fresh.forEach((a) =>
        sendBrowserNotification(
          `FloodSense: ${a.title}`,
          `${a.reasons.join(" · ")}\n${a.advice}`,
          `floodsense-${a.id}`,
        ),
      );
  }, [alerts, enabled, onToast]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent
          ? e.key === "Escape"
          : !panel.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  async function toggleNotifications() {
    if (enabled) {
      setEnabled(false);
      writeJson(PREF, false);
      onToast("Browser alerts turned off.");
      return;
    }
    if (!notificationsSupported()) {
      onToast(
        "This browser does not support notifications. In-app alerts stay on.",
      );
      return;
    }
    const result =
      Notification.permission === "default"
        ? await Notification.requestPermission()
        : Notification.permission;
    setPermission(result);
    if (result !== "granted") {
      onToast(
        "Notifications are blocked for this site. Allow them in your browser settings.",
      );
      return;
    }
    setEnabled(true);
    writeJson(PREF, true);
    // Clear history so current warnings are delivered as browser notifications now.
    writeJson(STORE, {});
    sendBrowserNotification(
      "FloodSense alerts are on",
      "You'll be notified when rainfall reaches watch or warning levels.",
      "floodsense-enabled",
    );
    onToast("Browser alerts are on.");
  }

  const Icon = serious.length ? BellRing : enabled ? Bell : BellOff;
  return (
    <div className="relative" ref={panel}>
      <button
        aria-label={`Weather alerts${active.length ? `: ${active.length} active` : ""}`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`relative flex h-9 w-9 items-center justify-center rounded-full border ${serious.length ? "border-orange-200 bg-orange-50 text-orange-700" : "border-slate-200 bg-white text-slate-600"}`}
      >
        <Icon size={17} />
        {active.length > 0 && (
          <span
            className={`absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white ${levelDot[active[0].level]}`}
          >
            {active.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-[1200] w-[min(92vw,360px)] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-extrabold">Weather alerts</h2>
            <button aria-label="Close alerts" onClick={() => setOpen(false)}>
              <X size={16} className="text-slate-400" />
            </button>
          </div>
          {!active.length && (
            <p className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
              No rain alerts for monitored locations right now.
            </p>
          )}
          <div className="max-h-[50vh] space-y-2 overflow-y-auto">
            {active.map((a) => (
              <article
                key={a.id}
                className={`rounded-xl border p-3 text-xs ${levelStyle[a.level]}`}
              >
                <h3 className="font-bold">{a.title}</h3>
                <p className="mt-1">{a.reasons.join(" · ")}</p>
                <p className="mt-1 opacity-80">{a.advice}</p>
              </article>
            ))}
          </div>
          <div className="mt-4 border-t border-slate-100 pt-3">
            <button
              className="btn-secondary w-full justify-center text-xs"
              onClick={() => void toggleNotifications()}
            >
              {enabled ? <BellOff size={15} /> : <Bell size={15} />}
              {enabled ? "Turn off browser alerts" : "Enable browser alerts"}
            </button>
            <p className="mt-2 text-[10px] leading-4 text-slate-500">
              {permission === "unsupported"
                ? "Browser notifications aren't supported here; alerts appear in the app."
                : permission === "denied"
                  ? "Notifications are blocked in your browser settings for this site."
                  : "Notifies you once when a location reaches watch level or higher, while this page is open."}{" "}
              Not an official warning: follow IMD, KSNDMC and BBMP advisories.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** Prominent banner for the most serious current alert. */
export function AlertBanner({ alerts }: { alerts: WeatherAlert[] }) {
  const [dismissed, setDismissed] = useState("");
  const serious = alerts
    .filter((a) => ALERT_RANK[a.level] >= ALERT_RANK.watch)
    .sort((a, b) => ALERT_RANK[b.level] - ALERT_RANK[a.level]);
  const top = serious[0];
  const signature = serious.map((a) => `${a.id}:${a.level}`).join(",");
  if (!top || dismissed === signature) return null;
  return (
    <div
      role="alert"
      className={`mb-6 flex items-start gap-3 rounded-xl border px-4 py-3 text-[13px] ${levelStyle[top.level]}`}
    >
      <TriangleAlert size={19} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-extrabold">
          {ALERT_LABEL[top.level]}
          {serious.length > 1
            ? ` · ${serious.map((a) => a.title.split(" · ")[1]).join(", ")}`
            : ` · ${top.title.split(" · ")[1]}`}
        </p>
        <p className="mt-1 text-xs">
          {serious.length > 1 ? `${top.title.split(" · ")[1]}: ` : ""}
          {top.reasons.join(" · ")}
        </p>
        <p className="mt-1 text-xs">{top.advice}</p>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
          <a
            className="inline-flex items-center gap-1 underline"
            href="tel:1533"
          >
            <Phone size={12} /> BBMP 1533
          </a>
          <a
            className="inline-flex items-center gap-1 underline"
            href="tel:112"
          >
            <Phone size={12} /> Emergency 112
          </a>
        </p>
      </div>
      <button
        aria-label="Dismiss alert"
        onClick={() => setDismissed(signature)}
      >
        <X size={16} />
      </button>
    </div>
  );
}
