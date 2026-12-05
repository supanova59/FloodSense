// Interface text in English, Kannada and Hindi.
//
// The English text is the key: components call t("Refresh") or
// t("Updated {time}", { time }). kn.ts and hi.ts map each English string to
// its translation; anything missing falls back to English, and the i18n unit
// test fails if a string used in the code has no translation.
//
// Text produced at runtime by the data modules (weather alert reasons, street
// outlooks, report errors) is translated with tx(), which also matches the
// templates listed in dynamic.ts (for example "Heavy rain: {mm} mm/hr").
//
// Street names, landmarks, BBMP location names and people's report notes are
// data and stay as written; they are marked translate="no".
// The Kannada and Hindi text has not yet been reviewed by native speakers.
import { DYNAMIC_TEXT } from "./dynamic";
import hi from "./hi";
import kn from "./kn";

export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "kn", name: "ಕನ್ನಡ" },
  { code: "hi", name: "हिन्दी" },
] as const;

export type Language = (typeof LANGUAGES)[number]["code"];
export type Vars = Record<string, string | number>;
export const LANGUAGE_KEY = "floodsense-language";

export const isLanguage = (v: unknown): v is Language =>
  LANGUAGES.some((l) => l.code === v);

export const MESSAGES: Record<
  Exclude<Language, "en">,
  Record<string, string>
> = { kn, hi };

/** BCP 47 locale for dates, times and relative times. */
export const localeFor = (lang: Language) => `${lang}-IN`;

const fill = (text: string, vars?: Vars, map?: (v: string) => string) =>
  vars
    ? text.replace(/\{(\w+)\}/g, (m, name) =>
        name in vars ? (map ? map(String(vars[name])) : String(vars[name])) : m,
      )
    : text;

/** Looks up a fixed string and fills {placeholders}; falls back to English. */
export function translate(lang: Language, key: string, vars?: Vars) {
  const text = lang === "en" ? key : (MESSAGES[lang][key] ?? key);
  return fill(text, vars);
}

type Template = { re: RegExp; names: string[]; key: string };
const templates: Partial<Record<Language, Template[]>> = {};

function templatesFor(lang: Exclude<Language, "en">) {
  if (!templates[lang])
    // Only the runtime templates: interface templates such as "{high} {when}."
    // would match unrelated sentences.
    templates[lang] = DYNAMIC_TEXT.filter(
      (k) => /\{\w+\}/.test(k) && MESSAGES[lang][k],
    )
      .map((key) => {
        const names: string[] = [];
        const pattern = key
          .split(/(\{\w+\})/)
          .map((part) => {
            const m = part.match(/^\{(\w+)\}$/);
            if (m) {
              names.push(m[1]);
              return "(.+?)";
            }
            return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          })
          .join("");
        return { re: new RegExp(`^${pattern}$`), names, key };
      })
      // Most specific first, so "{level} · {place}" is tried last.
      .sort(
        (a, b) =>
          b.key.replace(/\{\w+\}/g, "").length -
          a.key.replace(/\{\w+\}/g, "").length,
      );
  return templates[lang]!;
}

/**
 * Translates text built at runtime: an exact match first, otherwise the first
 * template whose fixed parts match. Captured values (such as place names) are
 * translated too when they have an entry.
 */
export function translateDynamic(lang: Language, text: string): string {
  if (lang === "en" || !text) return text;
  const dict = MESSAGES[lang];
  if (dict[text]) return dict[text];
  for (const { re, names, key } of templatesFor(lang)) {
    const m = text.match(re);
    if (!m) continue;
    const vars = Object.fromEntries(names.map((n, i) => [n, m[i + 1]]));
    return fill(dict[key], vars, (v) => dict[v] ?? v);
  }
  return text;
}
