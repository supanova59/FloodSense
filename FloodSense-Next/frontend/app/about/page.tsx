import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "../../components/ui";
import ShowIntroButton from "../../components/ShowIntroButton";

export const metadata: Metadata = { title: "About this prototype" };

const sections = [
  {
    title: "What FloodSense is",
    body: "A student prototype that explores how flood-risk information for Bengaluru could be presented to residents and city teams. It is not an emergency warning service. In an emergency, call 112.",
  },
  {
    title: "Live and Simulation",
    body: "The switch in the header changes the rainfall used for risk scores. Live uses the latest provider rainfall from the neighbourhood service and assumes that rate has held for the past 30 minutes (or uses no rainfall if the reading is unavailable). Simulation lets you pick a rainfall scenario and look up to 60 minutes ahead. My neighbourhood always shows the neighbourhood service.",
  },
  {
    title: "What is simulated",
    body: "Risk scores use illustrative weights and sample location assumptions. They are not probabilities or validated forecasts. Route times are relative estimates over a six-location demo network, and team assignment in City operations dispatches nobody.",
  },
  {
    title: "Languages",
    body: "Navigation, page titles, the data-mode switch, the prototype notice and the introduction are available in Kannada and Hindi. Detailed explanations remain in English. These translations have not yet been reviewed by native speakers.",
  },
  {
    title: "Data sources",
    body: "Map tiles © OpenStreetMap contributors. Road lines on Route intelligence come from the public OSRM demo router (OpenStreetMap data); only the demo locations' coordinates are sent, and flood avoidance still works at the level of the six demo locations. BBMP reference layers come from team-supplied KML exports whose publication date and licence are unverified; they mark reference locations, not current flooding. Community reports are unverified. Optional category suggestions use Google Gemini.",
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHeader
        title="About this prototype"
        sub="What the data means and what it does not."
      />
      <div className="grid max-w-4xl gap-4">
        {sections.map((s) => (
          <section key={s.title} className="panel panel-pad">
            <h2 className="text-base font-extrabold text-slate-800">
              {s.title}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-700">{s.body}</p>
          </section>
        ))}
        <div>
          <ShowIntroButton />
        </div>
        <p className="text-sm">
          <Link href="/" className="font-semibold text-blue-700 underline">
            Back to the overview
          </Link>
        </p>
      </div>
    </>
  );
}
