"use client";
import {
  ExternalLink,
  LifeBuoy,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  BBMP_LAYERS,
  loadBbmpLayer,
  type BbmpLayerId,
  type BbmpPoint,
} from "../lib/bbmp";
import {
  HELPLINES,
  SAFETY_TIPS,
  nearbyBbmpPoints,
  streetOutlook,
  type NeighbourhoodArea,
} from "../lib/neighbourhood";
import { createSessionRepository, reportAge } from "../lib/reports";
import { getZone, type Report } from "../lib/demo";
import { useT } from "./I18n";

const mapsLink = (query: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

const toneStyle = {
  low: "bg-emerald-50 text-emerald-800",
  watch: "bg-amber-50 text-amber-900",
  high: "bg-rose-50 text-rose-800",
};

/** Weather-based outlook line shared by street cards in both modes. */
export function StreetOutlook({
  streetType,
  alertRank,
}: {
  streetType: string;
  alertRank: number | null;
}) {
  const { t } = useT();
  const outlook = streetOutlook(streetType, alertRank);
  return (
    <p
      className={`mt-3 rounded-lg px-3 py-2 text-xs font-semibold ${toneStyle[outlook.tone]}`}
    >
      {t("Weather outlook: {text}", { text: t(outlook.text) })}
    </p>
  );
}

/** Opens the street in Google Maps in a new tab. */
export function StreetMapLink({ query }: { query: string }) {
  const { t } = useT();
  return (
    <a
      className="inline-flex min-h-11 shrink-0 items-center gap-1 font-semibold text-blue-700"
      href={mapsLink(`${query}, Bengaluru`)}
      target="_blank"
      rel="noreferrer"
    >
      {t("Map")} <ExternalLink size={12} aria-hidden="true" />
    </a>
  );
}

/** Street list used when the backend is unavailable: names, landmarks and a weather-based outlook. */
export function OfflineStreets({
  area,
  alertRank,
}: {
  area: NeighbourhoodArea;
  alertRank: number | null;
}) {
  const { t } = useT();
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {area.streets.map((s) => {
        const outlook = streetOutlook(s.streetType, alertRank);
        return (
          <article
            key={s.name}
            className="rounded-xl border border-slate-200 p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-semibold" translate="no">
                {s.name}
              </h3>
              <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                {t(s.streetType)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500" translate="no">
              {s.landmark}
            </p>
            <p
              className={`mt-3 rounded-lg px-3 py-2 text-xs font-semibold ${toneStyle[outlook.tone]}`}
            >
              {t("Weather outlook: {text}", { text: t(outlook.text) })}
            </p>
            <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
              <span>
                {t("Moderated reports unavailable · street condition unknown")}
              </span>
              <a
                className="inline-flex items-center gap-1 font-semibold text-blue-700"
                href={mapsLink(`${s.landmark}, ${area.name}, Bengaluru`)}
                target="_blank"
                rel="noreferrer"
              >
                {t("Map")} <ExternalLink size={12} aria-hidden="true" />
              </a>
            </div>
          </article>
        );
      })}
    </div>
  );
}

/** Community reports saved in this browser (shared with the Community reports view). */
export function LocalReports({
  zone,
  onOpenReports,
}: {
  zone?: string;
  onOpenReports?: () => void;
}) {
  const { t, locale } = useT();
  const [rows, setRows] = useState<Report[] | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    createSessionRepository(window.sessionStorage)
      .list()
      .then(setRows)
      .catch(() => setRows([]));
  }, []);
  const nearby = zone && rows ? rows.filter((r) => r.zone === zone) : [];
  return (
    <>
      <p className="mt-1 text-xs text-slate-500">
        {zone
          ? t(
              "Observations near {place} from Community reports (unverified, this browser).",
              { place: t(getZone(zone).name) },
            )
          : t("This area is not yet covered by Community reports.")}
      </p>
      {rows === null && (
        <p className="mt-4 text-sm text-slate-500">{t("Loading…")}</p>
      )}
      {rows !== null && !nearby.length && (
        <p className="mt-4 text-sm text-slate-500">
          {t("No observations for this area yet.")}
        </p>
      )}
      {nearby.map((r) => (
        <article key={r.id} className="mt-4 border-t border-slate-100 pt-4">
          <h3 className="text-sm font-bold">
            {t("{cm} cm water", { cm: r.cm })}
            {r.blocked ? ` · ${t("drain blocked")}` : ""}
          </h3>
          <p className="mt-1 text-sm text-slate-600" translate="no">
            {r.note}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {r.source === "sample"
              ? t("Sample entry")
              : t("Community · unverified")}{" "}
            · {reportAge(r, now, locale)}
          </p>
        </article>
      ))}
      {onOpenReports && (
        <button className="btn-secondary mt-4 text-xs" onClick={onOpenReports}>
          {t("Add an observation")}
        </button>
      )}
    </>
  );
}

/** Helplines, nearby BBMP flood-prone locations and safety guidance for the selected area. */
export default function NeighbourhoodGuide({
  area,
  areaName,
  alertRank,
}: {
  area?: NeighbourhoodArea;
  areaName: string;
  alertRank: number;
}) {
  const { t } = useT();
  const [layers, setLayers] = useState<
    Partial<Record<BbmpLayerId, BbmpPoint[]>>
  >({});
  const [layerError, setLayerError] = useState(false);
  useEffect(() => {
    let alive = true;
    Promise.all(
      BBMP_LAYERS.map((l) =>
        loadBbmpLayer(l.id).then((pts) => [l.id, pts] as const),
      ),
    )
      .then((entries) => alive && setLayers(Object.fromEntries(entries)))
      .catch(() => alive && setLayerError(true));
    return () => {
      alive = false;
    };
  }, []);
  const nearby = useMemo(
    () => (area ? nearbyBbmpPoints(area, layers, 2.5) : []),
    [area, layers],
  );
  const counts = BBMP_LAYERS.map((l) => ({
    ...l,
    n: nearby.filter((p) => p.layer === l.id).length,
  }));
  const tips =
    alertRank >= 3
      ? SAFETY_TIPS.flood
      : alertRank >= 1
        ? SAFETY_TIPS.rain
        : SAFETY_TIPS.calm;
  return (
    <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
      <section className="panel p-5" aria-label={t("Area profile")}>
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-800">
          <MapPin size={18} className="text-blue-600" aria-hidden="true" />{" "}
          {t("{place} flood profile", { place: t(areaName) })}
        </h2>
        {area ? (
          <>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-slate-500">{t("PIN code")}</dt>
                <dd className="mt-1 font-bold">{area.pincode}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-slate-500">{t("Former BBMP zone")}</dt>
                <dd className="mt-1 font-bold">
                  {area.formerBbmpZone ? t(area.formerBbmpZone) : "—"}
                </dd>
              </div>
              <div className="col-span-2 rounded-lg bg-slate-50 p-3 sm:col-span-1">
                <dt className="text-slate-500">{t("Nearby water bodies")}</dt>
                <dd className="mt-1 font-bold" translate="no">
                  {area.waterBodies}
                </dd>
              </div>
            </dl>
            <h3 className="mt-5 text-sm font-bold text-slate-700">
              {t("BBMP-listed locations within 2.5 km")}
            </h3>
            {layerError ? (
              <p className="mt-2 text-xs text-slate-500">
                {t("BBMP reference layers could not be loaded.")}
              </p>
            ) : (
              <>
                <div className="mt-2 flex flex-wrap gap-2">
                  {counts.map((c) => (
                    <span
                      key={c.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-semibold"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: c.color }}
                      />
                      {c.n} {t(c.label)}
                    </span>
                  ))}
                </div>
                <ul className="mt-3 divide-y divide-slate-100 text-xs">
                  {nearby.slice(0, 6).map((p) => (
                    <li
                      key={`${p.layer}-${p.id}`}
                      className="flex items-center justify-between gap-3 py-2"
                    >
                      <span>
                        <b className="text-slate-700" translate="no">
                          {p.name}
                        </b>
                        <span className="text-slate-500">
                          {" "}
                          ·{" "}
                          {t(
                            BBMP_LAYERS.find((l) => l.id === p.layer)?.label ??
                              "",
                          )}
                          {p.ward && (
                            <>
                              {" "}
                              · {t("ward")} <span translate="no">{p.ward}</span>
                            </>
                          )}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-slate-500">
                        {p.km.toFixed(1)} km
                      </span>
                    </li>
                  ))}
                  {!nearby.length && Object.keys(layers).length > 0 && (
                    <li className="py-2 text-slate-500">
                      {t("None listed nearby.")}
                    </li>
                  )}
                </ul>
                <p className="mt-2 text-xs text-slate-500">
                  {t(
                    "From the BBMP reference layers shown on the Risk explorer map. Reference locations, not current flooding.",
                  )}
                </p>
              </>
            )}
          </>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            {t("No reference profile for this area yet.")}
          </p>
        )}
        <h3 className="mt-5 flex items-center gap-2 text-sm font-bold text-slate-700">
          <ShieldCheck
            size={16}
            className="text-emerald-600"
            aria-hidden="true"
          />
          {alertRank >= 3
            ? t("Flood safety now")
            : alertRank >= 1
              ? t("Rain safety")
              : t("Be prepared")}
        </h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs text-slate-600">
          {tips.map((tip) => (
            <li key={tip}>{t(tip)}</li>
          ))}
        </ul>
      </section>
      <section className="panel p-5" aria-label={t("Emergency helplines")}>
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-800">
          <LifeBuoy size={18} className="text-rose-600" aria-hidden="true" />{" "}
          {t("Emergency & civic helplines")}
        </h2>
        <ul className="mt-3 divide-y divide-slate-100">
          {HELPLINES.map((h) => (
            <li
              key={h.label}
              className="flex items-center justify-between gap-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-700">{t(h.label)}</p>
                <p className="text-xs text-slate-500">{t(h.note)}</p>
              </div>
              <a
                href={`tel:${h.dial}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-50"
              >
                <Phone size={12} aria-hidden="true" /> {h.number}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs leading-4 text-slate-500">
          {t(
            "Numbers as published by the civic bodies for Bengaluru rains; BBMP is transitioning to the Greater Bengaluru Authority, so check official channels if a line does not connect. Official forecasts: IMD Bengaluru and KSNDMC's Bengaluru Megha Sandesha app.",
          )}
        </p>
      </section>
    </div>
  );
}
