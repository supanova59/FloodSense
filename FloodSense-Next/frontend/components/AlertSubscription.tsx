"use client";
import { BellRing, Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { LIVE_AREAS } from "../lib/areas";
import { api } from "../lib/streetApi";
import { useApp } from "./AppProvider";
import { useT } from "./I18n";

type Prefs = {
  email: boolean;
  areas: string[];
  minLevel: "watch" | "warning" | "severe";
  emailConfigured: boolean;
};
const LEVELS = [
  { value: "watch", label: "Flood watch" },
  { value: "warning", label: "Flood warning" },
  { value: "severe", label: "Severe flood warning" },
] as const;

/** Email alert settings for signed-in residents, plus a test alert for moderators. */
export default function AlertSubscription({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useT();
  const { notify, liveArea } = useApp();
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [testLevel, setTestLevel] = useState<"watch" | "warning" | "severe">("warning");

  useEffect(() => {
    api<Prefs>("alerts/prefs")
      .then(setPrefs)
      .catch(() => setError("Alert settings are unavailable right now."));
  }, []);

  async function save(next: Prefs) {
    setBusy(true);
    setError("");
    try {
      setPrefs(await api<Prefs>("alerts/prefs", "PUT", next));
      notify(t("Alert settings saved."));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save alert settings.");
    } finally {
      setBusy(false);
    }
  }

  async function sendTest(email: boolean) {
    setBusy(true);
    try {
      const r = await api<{ emailed: number }>("alerts/simulate", "POST", {
        areaSlug: liveArea,
        level: testLevel,
        email,
      });
      notify(
        email
          ? r.emailed
            ? t("Test alert sent and emailed to you.")
            : t("Test alert sent. The email was not delivered; check the email settings on the server.")
          : t("Test alert sent to everyone watching this area."),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send a test alert.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel p-5" aria-labelledby="alert-sub-title">
      <h2 id="alert-sub-title" className="flex items-center gap-2 text-lg font-extrabold">
        <Mail size={18} className="text-blue-700" aria-hidden="true" />
        {t("Email weather alerts")}
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        {t(
          "The server checks rainfall for every area every 10 minutes. Open pages get alerts instantly; email reaches you even when FloodSense is closed.",
        )}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {t(error)}
        </p>
      )}
      {prefs && (
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save(prefs);
          }}
        >
          {!prefs.emailConfigured && (
            <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
              {t(
                "Email delivery is not set up on the server yet, so settings are saved but no emails are sent.",
              )}
            </p>
          )}
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={prefs.email}
              onChange={(e) => setPrefs({ ...prefs, email: e.target.checked })}
            />
            {t("Email me when rainfall reaches the level below")}
          </label>
          <fieldset disabled={!prefs.email} className="space-y-3 disabled:opacity-60">
            <legend className="field-label">{t("Areas")}</legend>
            <div className="flex flex-wrap gap-2">
              {LIVE_AREAS.map((a) => {
                const on = prefs.areas.includes(a.id);
                return (
                  <label
                    key={a.id}
                    className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${on ? "border-blue-600 bg-blue-50" : "border-slate-200"}`}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() =>
                        setPrefs({
                          ...prefs,
                          areas: on
                            ? prefs.areas.filter((x) => x !== a.id)
                            : [...prefs.areas, a.id],
                        })
                      }
                    />
                    {t(a.name)}
                  </label>
                );
              })}
            </div>
            <label htmlFor="alert-level" className="field-label">
              {t("Lowest level to email")}
            </label>
            <select
              id="alert-level"
              className="field max-w-xs"
              value={prefs.minLevel}
              onChange={(e) =>
                setPrefs({ ...prefs, minLevel: e.target.value as Prefs["minLevel"] })
              }
            >
              {LEVELS.map((l) => (
                <option key={l.value} value={l.value}>
                  {t(l.label)}
                </option>
              ))}
            </select>
          </fieldset>
          <button className="btn-primary" disabled={busy || (prefs.email && !prefs.areas.length)}>
            {t("Save alert settings")}
          </button>
        </form>
      )}
      {isAdmin && (
        <div className="mt-5 border-t border-slate-200 pt-4">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <BellRing size={16} aria-hidden="true" /> {t("Moderator: send a test alert")}
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            {t("Labelled as a test. Uses the area selected above.")}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select
              aria-label={t("Test alert level")}
              className="field max-w-[200px]"
              value={testLevel}
              onChange={(e) => setTestLevel(e.target.value as typeof testLevel)}
            >
              {LEVELS.map((l) => (
                <option key={l.value} value={l.value}>
                  {t(l.label)}
                </option>
              ))}
            </select>
            <button className="btn-secondary" disabled={busy} onClick={() => void sendTest(false)}>
              {t("Push to open pages")}
            </button>
            <button className="btn-secondary" disabled={busy} onClick={() => void sendTest(true)}>
              {t("Push and email me")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
