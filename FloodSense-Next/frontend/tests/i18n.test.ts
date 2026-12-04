import assert from "node:assert/strict";
import test from "node:test";
import {
  MESSAGES,
  translate,
  translateDynamic,
  type Language,
} from "../lib/i18n";
import { buildAlert, type LocationWeather } from "../lib/weather";
import { streetOutlook } from "../lib/neighbourhood";
import { resolveTheme } from "../lib/theme";
import { allKeys, literalKeys } from "./i18n-keys";

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
const LANGS = Object.keys(MESSAGES) as Exclude<Language, "en">[];

test("every interface string has a Kannada and Hindi translation", () => {
  const sources = literalKeys();
  for (const lang of LANGS)
    for (const key of allKeys()) {
      const text = MESSAGES[lang][key];
      assert.ok(
        text?.trim(),
        `${lang} is missing "${key}"${sources.has(key) ? ` (${sources.get(key)})` : ""}`,
      );
      assert.equal(placeholders(text), placeholders(key), `${lang}: ${key}`);
    }
});

test("translations have no leftover entries", () => {
  const keys = new Set(allKeys());
  for (const lang of LANGS)
    for (const key of Object.keys(MESSAGES[lang]))
      assert.ok(keys.has(key), `${lang} has an unused entry "${key}"`);
});

test("translate fills placeholders and falls back to English", () => {
  assert.equal(
    translate("en", "Welcome · step {n} of {total}", { n: 2, total: 3 }),
    "Welcome · step 2 of 3",
  );
  assert.match(
    translate("kn", "Welcome · step {n} of {total}", { n: 1, total: 3 }),
    /1 \/ 3/,
  );
  assert.equal(translate("hi", "Not a real key"), "Not a real key");
});

const weather = (over: Partial<LocationWeather>): LocationWeather => ({
  id: "bellandur",
  observedAt: 0,
  tempC: 24,
  feelsLikeC: 25,
  humidity: 90,
  windKmph: 10,
  gustKmph: 20,
  cloudCover: 90,
  weatherCode: 63,
  condition: "Moderate rain",
  isDay: true,
  rateMmHr: 0,
  past3hMm: 0,
  past24hMm: 0,
  next3hPeakMmHr: 0,
  next6hMm: 0,
  next6hProbability: null,
  hourly: [],
  ...over,
});

test("alert text built at runtime is translated, including place names", () => {
  const alert = buildAlert(
    weather({ rateMmHr: 16.2, past24hMm: 70 }),
    "Bellandur",
    true,
  );
  for (const lang of LANGS) {
    const title = translateDynamic(lang, alert.title);
    assert.equal(
      title,
      `${MESSAGES[lang]["Flood warning"]} · ${MESSAGES[lang]["Bellandur"]}`,
    );
    for (const line of [...alert.reasons, alert.advice])
      assert.notEqual(translateDynamic(lang, line), line, `${lang}: ${line}`);
  }
  assert.equal(
    translateDynamic("hi", "Heavy rain: 16.2 mm/hr"),
    "भारी बारिश: 16.2 मिमी/घं",
  );
  assert.equal(translateDynamic("en", alert.title), alert.title);
});

test("street outlooks and unknown text pass through tx()", () => {
  for (const rank of [null, 0, 1, 2, 3])
    for (const type of ["Junction", "Arterial Road"]) {
      const { text } = streetOutlook(type, rank);
      assert.ok(MESSAGES.kn[text], `kn is missing outlook "${text}"`);
    }
  assert.equal(translateDynamic("kn", "Server said no"), "Server said no");
  // Interface templates such as "{high} {when}." must not rewrite other text.
  assert.equal(
    translateDynamic("hi", "Something else happened today."),
    "Something else happened today.",
  );
});

test("theme follows the system only when set to system", () => {
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
});
