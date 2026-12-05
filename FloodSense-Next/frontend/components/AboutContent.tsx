"use client";
import Link from "next/link";
import { PageHeader } from "./ui";
import ShowIntroButton from "./ShowIntroButton";
import { useT } from "./I18n";

const SECTIONS = [
  {
    title: "What FloodSense is",
    body: "A student prototype that explores how flood-risk information for Bengaluru could be presented to residents and city teams. It is not an emergency warning service. In an emergency, call 112.",
  },
  {
    title: "Live and Simulation",
    body: "The switch in the header changes the rainfall used for risk scores. Live uses Open-Meteo model rainfall for each location (the current rate and the past 3 hours); if Open-Meteo is unavailable it uses the nearest neighbourhood-service reading. Simulation lets you pick a rainfall scenario and look up to 60 minutes ahead. My neighbourhood always shows live neighbourhood data.",
  },
  {
    title: "Weather alerts",
    body: "Rain advisory, flood watch, flood warning and severe flood warning levels are prototype rules based on IMD rainfall categories, hourly intensity, thunderstorms and gusts. They are not official IMD, KSNDMC or BBMP warnings. Browser notifications are optional and only arrive while FloodSense is open.",
  },
  {
    title: "What is simulated",
    body: "Risk scores use illustrative weights and sample location assumptions. They are not probabilities or validated forecasts. Route times are relative estimates over a six-location demo network, and team assignment in City operations dispatches nobody.",
  },
  {
    title: "Languages",
    body: "The interface is available in English, Kannada and Hindi. Street names, landmarks, BBMP location names and people's report notes are shown as written. The Kannada and Hindi text has not yet been reviewed by native speakers.",
  },
  {
    title: "Data sources",
    body: "Weather data by Open-Meteo.com (CC BY 4.0): model estimates, not rain-gauge readings. Map tiles © OpenStreetMap contributors. Road lines on Route intelligence come from the public OSRM demo router (OpenStreetMap data); only the demo locations' coordinates are sent, and flood avoidance still works at the level of the six demo locations. BBMP reference layers come from team-supplied KML exports whose publication date and licence are unverified; they mark reference locations, not current flooding. Community reports are unverified. Optional category suggestions use Google Gemini.",
  },
];

export default function AboutContent() {
  const { t } = useT();
  return (
    <>
      <PageHeader
        title={t("About this prototype")}
        sub={t("What the data means and what it does not.")}
      />
      <div className="grid max-w-4xl gap-4">
        {SECTIONS.map((s) => (
          <section key={s.title} className="panel panel-pad">
            <h2 className="text-base font-extrabold text-slate-800">
              {t(s.title)}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-700">{t(s.body)}</p>
          </section>
        ))}
        <div>
          <ShowIntroButton />
        </div>
        <p className="text-sm">
          <Link href="/" className="font-semibold text-blue-700 underline">
            {t("Back to the overview")}
          </Link>
        </p>
      </div>
    </>
  );
}
