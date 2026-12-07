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
import { useT } from "./I18n";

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
// Darker shades so white count text keeps 4.5:1 contrast.
const levelBadge: Record<AlertLevel, string> = {
  none: "bg-emerald-700",
  advisory: "bg-sky-700",
  watch: "bg-amber-800",
  warning: "bg-orange-700",
  severe: "bg-rose-700",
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
    return;
  const options = { body, tag, icon: "/app-icon/192", data: { url: "/" } };
  // Android Chrome only shows notifications through a service worker.
  void (async () => {
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration) await registration.showNotification(title, options);
      else new Notification(title, options);
    } catch {
      /* notifications unavailable: in-app alerts still show */
    }
  })();
}

/** Header bell: alert list, browser-notification opt-in and de-duplicated delivery. */
export function AlertBell({
  alerts,
  onToast,
  realtimeStatus = "off",
}: {
  alerts: WeatherAlert[];
  onToast: (message: string) => void;
  realtimeStatus?: "off" | "connecting" | "connected" | "unavailable";
}) {
  const { t, tx } = useT();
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
      tx(top.title) +
        (fresh.length > 1
          ? ` ${t("(+{n} more)", { n: fresh.length - 1 })}`
          : ""),
    );
    if (enabled)
      fresh.forEach((a) =>
        sendBrowserNotification(
          `FloodSense: ${tx(a.title)}`,
          `${a.reasons.map(tx).join(" · ")}\n${tx(a.advice)}`,
          `floodsense-${a.id}`,
        ),
      );
  }, [alerts, enabled, onToast, t, tx]);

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
      onToast(t("Browser alerts turned off."));
      return;
    }
    if (!notificationsSupported()) {
      onToast(
        t(
          "This browser does not support notifications. In-app alerts stay on.",
        ),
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
        t(
          "Notifications are blocked for this site. Allow them in your browser settings.",
        ),
      );
      return;
    }
    setEnabled(true);
    writeJson(PREF, true);
    // Clear history so current warnings are delivered as browser notifications now.
    writeJson(STORE, {});
    sendBrowserNotification(
      t("FloodSense alerts are on"),
      t("You'll be notified when rainfall reaches watch or warning levels."),
      "floodsense-enabled",
    );
    onToast(t("Browser alerts are on."));
  }

  const Icon = serious.length ? BellRing : enabled ? Bell : BellOff;
  return (
    <div className="relative" ref={panel}>
      <button
        aria-label={
          active.length
            ? t("Weather alerts: {n} active", { n: active.length })
            : t("Weather alerts")
        }
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${serious.length ? "border-orange-200 bg-orange-50 text-orange-800" : "border-slate-200 bg-white text-slate-700"}`}
      >
        <Icon size={17} aria-hidden="true" />
        {active.length > 0 && (
          <span
            aria-hidden="true"
            className={`absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold text-white ${levelBadge[active[0].level]}`}
          >
            {active.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-[1200] w-[min(92vw,360px)] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-extrabold">{t("Weather alerts")}</h2>
            <button
              aria-label={t("Close alerts")}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
              onClick={() => setOpen(false)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          {!active.length && (
            <p className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
              {t("No rain alerts for monitored locations right now.")}
            </p>
          )}
          <div className="max-h-[50vh] space-y-2 overflow-y-auto">
            {active.map((a) => (
              <article
                key={a.id}
                className={`rounded-xl border p-3 text-xs ${levelStyle[a.level]}`}
              >
                <h3 className="font-bold">{tx(a.title)}</h3>
                <p className="mt-1">{a.reasons.map(tx).join(" · ")}</p>
                <p className="mt-1">{tx(a.advice)}</p>
              </article>
            ))}
          </div>
          <p className="mt-3 flex items-center gap-2 text-xs text-slate-600">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${realtimeStatus === "connected" ? "bg-emerald-600" : realtimeStatus === "off" ? "bg-slate-400" : "bg-amber-500"}`}
            />
            {realtimeStatus === "connected"
              ? t("Live alert channel connected: the server pushes level changes instantly.")
              : realtimeStatus === "off"
                ? t("Live alert channel not configured; this page checks the weather every 10 minutes.")
                : t("Live alert channel reconnecting; this page checks the weather every 10 minutes.")}
          </p>
          <div className="mt-4 border-t border-slate-100 pt-3">
            <button
              className="btn-secondary w-full justify-center text-xs"
              onClick={() => void toggleNotifications()}
            >
              {enabled ? (
                <BellOff size={15} aria-hidden="true" />
              ) : (
                <Bell size={15} aria-hidden="true" />
              )}
              {enabled
                ? t("Turn off browser alerts")
                : t("Enable browser alerts")}
            </button>
            <p className="mt-2 text-xs leading-5 text-slate-600">
              {permission === "unsupported"
                ? t(
                    "Browser notifications aren't supported here; alerts appear in the app.",
                  )
                : permission === "denied"
                  ? t(
                      "Notifications are blocked in your browser settings for this site.",
                    )
                  : t(
                      "Notifies you once when a location reaches watch level or higher, while this page is open.",
                    )}{" "}
              {t(
                "Not an official warning: follow IMD, KSNDMC and BBMP advisories.",
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** Prominent banner for the most serious current alert. */
export function AlertBanner({ alerts }: { alerts: WeatherAlert[] }) {
  const { t, tx } = useT();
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
      className={`mb-5 flex items-start gap-3 rounded-xl border px-4 py-3 text-[13px] ${levelStyle[top.level]}`}
    >
      <TriangleAlert size={19} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-extrabold">
          {t(ALERT_LABEL[top.level])}
          {serious.length > 1
            ? ` · ${serious.map((a) => t(a.title.split(" · ")[1])).join(", ")}`
            : ` · ${t(top.title.split(" · ")[1])}`}
        </p>
        <p className="mt-1 text-xs">
          {serious.length > 1 ? `${t(top.title.split(" · ")[1])}: ` : ""}
          {top.reasons.map(tx).join(" · ")}
        </p>
        <p className="mt-1 text-xs">{tx(top.advice)}</p>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
          <a
            className="inline-flex items-center gap-1 underline"
            href="tel:1533"
          >
            <Phone size={12} aria-hidden="true" /> BBMP 1533
          </a>
          <a
            className="inline-flex items-center gap-1 underline"
            href="tel:112"
          >
            <Phone size={12} aria-hidden="true" /> {t("Emergency")} 112
          </a>
        </p>
      </div>
      <button
        aria-label={t("Dismiss alert")}
        className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/50"
        onClick={() => setDismissed(signature)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
