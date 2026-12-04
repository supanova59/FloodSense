"use client";
import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { useT } from "./I18n";

/** Registers the service worker (production builds only) so the app can be
 * installed and opened offline. */
export function useServiceWorker() {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    )
      return;
    const register = () =>
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
}

/** Notice shown while the device has no connection. */
export function OfflineNotice() {
  const { t } = useT();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  if (!offline) return null;
  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 md:px-9"
    >
      <WifiOff size={15} aria-hidden="true" className="shrink-0" />
      {t(
        "You are offline. Pages and the last area readings this device loaded are shown; new reports and sign-in need a connection.",
      )}
    </div>
  );
}
