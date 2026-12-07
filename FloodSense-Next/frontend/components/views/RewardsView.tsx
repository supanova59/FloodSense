"use client";
import { Award, CheckCircle2, Gift, Lock, Ticket } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "../../lib/streetApi";
import { relativeTime } from "../../lib/storage";
import AuthDialog, { type User } from "../AuthDialog";
import { useApp } from "../AppProvider";
import Modal from "../Modal";
import { PageHeader } from "../ui";
import { useT } from "../I18n";

type Option = { units: number; points: number; valueInr: number; affordable: boolean };
type Item = { partner: string; name: string; minTier: string; unlocked: boolean; options: Option[] };
type Tier = { id: string; name: string; minVerified: number; rupeesPerUnit: number };
type Summary = {
  points: number;
  verifiedReports: number;
  tier: { id: string; name: string; rupeesPerUnit: number };
  nextTier: { id: string; name: string; reportsNeeded: number } | null;
  unitsAvailable: number;
  pointsToNextUnit: number;
  unitPoints: number;
  pointsPerVerified: number;
  photoBonus: number;
  tiers: Tier[];
  catalogue: Item[];
  history: {
    id: string;
    type: "earn" | "redeem";
    points: number;
    streetName: string | null;
    partner: string | null;
    valueInr: number | null;
    code: string | null;
    createdAt: string;
  }[];
};
type Redemption = { name: string; valueInr: number; points: number; code: string };

const signedInHint = () =>
  typeof document !== "undefined" &&
  document.cookie.split("; ").includes("floodsense_signed_in=1");

const TIER_STYLE: Record<string, string> = {
  starter: "bg-slate-100 text-slate-700",
  bronze: "bg-amber-100 text-amber-900",
  silver: "bg-slate-200 text-slate-800",
  gold: "bg-yellow-100 text-yellow-900",
  platinum: "bg-indigo-100 text-indigo-900",
};
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export default function RewardsView() {
  const { t, locale } = useT();
  const { notify } = useApp();
  const [data, setData] = useState<Summary | null>(null);
  const [state, setState] = useState<"loading" | "signed-out" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState<Redemption | null>(null);

  const load = useCallback(async () => {
    if (!signedInHint()) return setState("signed-out");
    try {
      setData(await api<Summary>("rewards"));
      setState("ready");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setState("signed-out");
      else {
        setError(e instanceof Error ? e.message : "Rewards are unavailable right now.");
        setState("error");
      }
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function redeem(item: Item, option: Option) {
    setBusy(`${item.partner}-${option.units}`);
    try {
      const r = await api<{ redemption: Redemption }>("rewards/redeem", "POST", {
        partner: item.partner,
        units: option.units,
      });
      setDone(r.redemption);
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not redeem this reward.");
    } finally {
      setBusy("");
    }
  }

  const progress = data ? ((data.unitPoints - data.pointsToNextUnit) / data.unitPoints) * 100 : 0;
  return (
    <>
      <PageHeader
        title={t("Rewards")}
        sub={t("Earn points when moderators confirm your reports, then redeem them for simulated vouchers.")}
      />
      <p className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <b>{t("Simulation.")}</b>{" "}
        {t(
          "Redemptions show how a reward scheme could work. No money moves, codes have no value, and the partners named are examples, not sponsors.",
        )}
      </p>

      {state === "loading" && (
        <p role="status" className="text-sm text-slate-600">
          {t("Loading rewards…")}
        </p>
      )}
      {state === "error" && (
        <p role="alert" className="panel p-5 text-sm text-rose-700">
          {t(error)}
        </p>
      )}
      {state === "signed-out" && (
        <section className="panel p-6">
          <h2 className="text-lg font-extrabold">{t("Sign in to collect points")}</h2>
          <p className="mt-2 text-sm text-slate-600">
            {t(
              "Points are tied to your neighbourhood account so moderators can confirm your reports. Report from My neighbourhood after signing in.",
            )}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button className="btn-primary" onClick={() => setAuthOpen(true)}>
              {t("Sign in or register")}
            </button>
            <Link href="/neighbourhood" className="btn-secondary">
              {t("Go to My neighbourhood")}
            </Link>
          </div>
        </section>
      )}

      {data && state === "ready" && (
        <div className="space-y-6">
          <section className="grid gap-4 md:grid-cols-3">
            <div className="panel p-5">
              <p className="text-xs text-slate-600">{t("Points balance")}</p>
              <p className="mt-1 text-3xl font-extrabold">{data.points}</p>
              <p className="mt-1 text-xs text-slate-600">
                {t("{n} rewards ready to redeem", { n: data.unitsAvailable })}
              </p>
            </div>
            <div className="panel p-5">
              <p className="text-xs text-slate-600">{t("Verified reports")}</p>
              <p className="mt-1 text-3xl font-extrabold">{data.verifiedReports}</p>
              <span className={`mt-1 inline-block rounded-md px-2 py-0.5 text-xs font-bold ${TIER_STYLE[data.tier.id]}`}>
                {t("{tier} tier", { tier: t(data.tier.name) })}
              </span>
            </div>
            <div className="panel p-5">
              <p className="text-xs text-slate-600">{t("Next reward")}</p>
              <div
                className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={data.unitPoints}
                aria-valuenow={data.unitPoints - data.pointsToNextUnit}
                aria-label={t("Progress to the next reward")}
              >
                <div className="h-full rounded-full bg-blue-600" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-2 text-xs text-slate-600">
                {t("{n} more points (about {r} verified reports)", {
                  n: data.pointsToNextUnit,
                  r: Math.ceil(data.pointsToNextUnit / data.pointsPerVerified),
                })}
              </p>
              {data.nextTier && (
                <p className="mt-1 text-xs text-slate-600">
                  {t("{n} more verified reports to reach {tier}", {
                    n: data.nextTier.reportsNeeded,
                    tier: t(data.nextTier.name),
                  })}
                </p>
              )}
            </div>
          </section>

          <section className="panel p-5" aria-labelledby="catalogue-title">
            <h2 id="catalogue-title" className="flex items-center gap-2 text-lg font-extrabold">
              <Gift size={18} className="text-blue-700" aria-hidden="true" /> {t("Redeem")}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {t("Every {u} points (3 verified reports) is one reward. Its value grows with your tier.", { u: data.unitPoints })}
            </p>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {data.catalogue.map((item) => (
                <article key={item.partner} className={`rounded-xl border p-4 ${item.unlocked ? "border-slate-200" : "border-dashed border-slate-300 opacity-80"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold">{t(item.name)}</h3>
                    {!item.unlocked && <Lock size={16} className="shrink-0 text-slate-500" aria-label={t("Locked")} />}
                  </div>
                  {!item.unlocked && (
                    <p className="mt-1 text-xs text-slate-600">
                      {t("Unlocks at {tier}", { tier: t(data.tiers.find((x) => x.id === item.minTier)?.name ?? item.minTier) })}
                    </p>
                  )}
                  <ul className="mt-3 space-y-2">
                    {item.options.map((o) => (
                      <li key={o.units} className="flex items-center justify-between gap-2 text-sm">
                        <span>
                          <b>{item.unlocked ? rupees(o.valueInr) : "—"}</b>{" "}
                          <span className="text-xs text-slate-600">· {t("{p} points", { p: o.points })}</span>
                          {o.units > 1 && <span className="ml-1 text-xs text-emerald-700">{t("+10% bundle")}</span>}
                        </span>
                        <button
                          className="btn-secondary !min-h-9 !px-3 text-xs"
                          disabled={!o.affordable || !!busy}
                          onClick={() => void redeem(item, o)}
                        >
                          {busy === `${item.partner}-${o.units}` ? t("Redeeming…") : t("Redeem")}
                        </button>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </section>

          <div className="grid gap-6 xl:grid-cols-[1fr_1.2fr]">
            <section className="panel p-5" aria-labelledby="tiers-title">
              <h2 id="tiers-title" className="flex items-center gap-2 text-lg font-extrabold">
                <Award size={18} className="text-blue-700" aria-hidden="true" /> {t("How points work")}
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                <li>{t("{p} points for each report a moderator confirms.", { p: data.pointsPerVerified })}</li>
                <li>{t("+{p} bonus when the automated check finds photo evidence.", { p: data.photoBonus })}</li>
                <li>{t("Rejected or unreviewed reports earn nothing. Reports expire after 24 hours.")}</li>
              </ul>
              <table className="mt-4 w-full text-left text-sm">
                <thead className="text-xs text-slate-600">
                  <tr>
                    <th className="py-2">{t("Tier")}</th>
                    <th className="py-2">{t("Verified reports")}</th>
                    <th className="py-2">{t("Value per reward")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.tiers.map((tier) => (
                    <tr key={tier.id} className={`border-t border-slate-100 ${tier.id === data.tier.id ? "font-bold" : ""}`}>
                      <td className="py-2">
                        <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${TIER_STYLE[tier.id]}`}>{t(tier.name)}</span>
                      </td>
                      <td className="py-2 tabular-nums">{tier.minVerified}+</td>
                      <td className="py-2 tabular-nums">{tier.rupeesPerUnit ? rupees(tier.rupeesPerUnit) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className="panel p-5" aria-labelledby="history-title">
              <h2 id="history-title" className="text-lg font-extrabold">{t("History")}</h2>
              {!data.history.length && (
                <p className="mt-3 text-sm text-slate-600">
                  {t("No points yet. Submit a report in My neighbourhood; points arrive when a moderator confirms it.")}
                </p>
              )}
              <ul className="mt-2 divide-y divide-slate-100">
                {data.history.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0">
                      {h.type === "earn" ? (
                        <>
                          <CheckCircle2 size={14} className="mr-1 inline text-emerald-700" aria-hidden="true" />
                          {t("Verified report")}{" "}
                          {h.streetName && <span translate="no">· {h.streetName}</span>}
                        </>
                      ) : (
                        <>
                          <Ticket size={14} className="mr-1 inline text-blue-700" aria-hidden="true" />
                          {t(data.catalogue.find((c) => c.partner === h.partner)?.name ?? "Reward")} · {rupees(h.valueInr ?? 0)}{" "}
                          <code className="text-xs" translate="no">{h.code}</code>
                        </>
                      )}
                      <span className="block text-xs text-slate-600">{relativeTime(h.createdAt, Date.now(), locale)}</span>
                    </span>
                    <span className={`shrink-0 font-bold tabular-nums ${h.points > 0 ? "text-emerald-700" : "text-slate-700"}`}>
                      {h.points > 0 ? `+${h.points}` : h.points}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}

      {authOpen && (
        <AuthDialog
          onClose={() => setAuthOpen(false)}
          onSignedIn={(u: User) => {
            setAuthOpen(false);
            notify(t("Signed in as {name}.", { name: u.name }));
            setState("loading");
            void load();
          }}
        />
      )}
      {done && (
        <Modal
          titleId="redeemed-title"
          kicker={t("Simulation")}
          title={t("Reward redeemed")}
          sub={`${t(done.name)} · ${rupees(done.valueInr)}`}
          onClose={() => setDone(null)}
        >
          <p className="text-sm">{t("Your simulated code:")}</p>
          <p className="mt-2 rounded-lg bg-slate-100 p-3 text-center text-lg font-extrabold tracking-wider" translate="no">
            {done.code}
          </p>
          <p className="mt-3 text-xs text-slate-600">
            {t("This code has no value and cannot be used with any partner. {p} points were deducted.", { p: done.points })}
          </p>
          <button className="btn-primary mt-4 w-full justify-center" onClick={() => setDone(null)}>
            {t("Done")}
          </button>
        </Modal>
      )}
    </>
  );
}
