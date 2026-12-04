// Collects every English string the interface can show, for the i18n test:
// t("…") literals in the source, the runtime text in lib/i18n/dynamic.ts and
// the labels exported by the data modules.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { BBMP_LAYERS } from "../lib/bbmp";
import {
  ZONES,
  riskBreakdown,
  scenarioChoices,
  severityLabel,
} from "../lib/demo";
import { DYNAMIC_TEXT } from "../lib/i18n/dynamic";
import { HELPLINES, NEIGHBOURHOODS, SAFETY_TIPS } from "../lib/neighbourhood";
import { ALERT_LABEL, describeWeatherCode } from "../lib/weather";

const ROOT = join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

/** English keys passed to t() as string literals, with the file they came from. */
export function literalKeys() {
  const found = new Map<string, string>();
  for (const file of [
    ...sourceFiles(join(ROOT, "components")),
    ...sourceFiles(join(ROOT, "app")),
  ]) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g))
      found.set(JSON.parse(`"${m[1]}"`), file.slice(ROOT.length + 1));
  }
  return found;
}

/** Labels that the data modules hand to the interface. */
export function dataKeys() {
  const zone = ZONES[0];
  const scenario = { rainfall: 30, minute: 0 };
  const factors = [
    ...riskBreakdown(zone, scenario, []).factors,
    ...riskBreakdown(zone, scenario, [], {
      rateMmHr: 1,
      accumulatedMm: 1,
    }).factors,
  ].map((f) => f.label);
  const weatherCodes = Array.from({ length: 100 }, (_, i) =>
    describeWeatherCode(i),
  );
  return [
    ...ZONES.flatMap((z) => [z.name, z.ground]),
    ...factors,
    ...[0, 50, 90].map(severityLabel),
    ...scenarioChoices.map((c) => c.label),
    ...NEIGHBOURHOODS.flatMap((a) => [
      a.name,
      ...(a.formerBbmpZone ? [a.formerBbmpZone] : []),
      ...a.streets.map((s) => s.streetType),
    ]),
    ...HELPLINES.flatMap((h) => [h.label, h.note]),
    ...Object.values(SAFETY_TIPS).flat(),
    ...BBMP_LAYERS.flatMap((l) => [l.label, l.description]),
    ...Object.values(ALERT_LABEL),
    ...weatherCodes,
  ];
}

export function allKeys() {
  return [
    ...new Set([...literalKeys().keys(), ...DYNAMIC_TEXT, ...dataKeys()]),
  ];
}
