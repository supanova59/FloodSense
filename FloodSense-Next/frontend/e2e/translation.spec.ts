import type { Page, Route } from "@playwright/test";
import { translate } from "../lib/i18n";
import { test, expect } from "./fixtures";

// Opens every page in Kannada and Hindi and fails on visible English words.
// Words that stay in Latin script on purpose: product and organisation names,
// file formats and units. Street names, landmarks, BBMP location names and
// report notes are data and are marked translate="no", so they are skipped.
const ALLOWED = new Set(
  [
    "FloodSense",
    "BBMP",
    "GBA",
    "IMD",
    "KSNDMC",
    "BESCOM",
    "BWSSB",
    "WhatsApp",
    "Open",
    "Meteo",
    "com",
    "OpenStreetMap",
    "OpenWeatherMap",
    "OSRM",
    "Leaflet",
    "Google",
    "Gemini",
    "KML",
    "JPG",
    "PNG",
    "WebP",
    "CSV",
    "API",
    "PIN",
    "SDG",
    "IST",
  ].map((w) => w.toLowerCase()),
);

const PAGES = [
  "/",
  "/neighbourhood",
  "/risk",
  "/routes",
  "/reports",
  "/operations",
  "/about",
];

/** Open-Meteo response with rain at the first locations, so alerts show. */
async function fakeWeather(route: Route) {
  const url = new URL(route.request().url());
  const count = url.searchParams.get("latitude")!.split(",").length;
  const now = Math.floor(Date.now() / 1000);
  const base = Math.floor(now / 3600) * 3600 - 23 * 3600;
  const time = Array.from({ length: 33 }, (_, i) => base + i * 3600);
  const location = (i: number) => {
    const quarter = i === 0 ? 4.5 : i === 1 ? 2.5 : 0;
    return {
      current: {
        time: now,
        interval: 900,
        temperature_2m: 23.4,
        apparent_temperature: 24.1,
        relative_humidity_2m: 92,
        precipitation: quarter,
        rain: quarter,
        showers: 0,
        weather_code: quarter ? 63 : 3,
        cloud_cover: 100,
        wind_speed_10m: 14,
        wind_gusts_10m: 32,
        is_day: 1,
      },
      hourly: {
        time,
        precipitation: time.map(() => quarter * 3),
        precipitation_probability: time.map(() => (quarter ? 90 : 20)),
      },
    };
  };
  await route.fulfill({
    json: Array.from({ length: count }, (_, i) => location(i)),
  });
}

async function englishLeftovers(page: Page) {
  return page.evaluate(
    (allowed) => {
      const skip =
        '[translate="no"], script, style, pre, option[lang], .leaflet-control-attribution, .leaflet-tile-pane';
      const found = new Set<string>();
      const check = (text: string | null, where: string) => {
        for (const word of text?.match(/[A-Za-z]{3,}/g) ?? [])
          if (!allowed.includes(word.toLowerCase()))
            found.add(`${where}: ${text!.trim().slice(0, 90)}`);
      };
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
      );
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (!el || el.closest(skip)) continue;
        if (!el.checkVisibility() && !el.closest(".sr-only")) continue;
        check(n.textContent, el.tagName.toLowerCase());
      }
      for (const el of document.querySelectorAll<HTMLElement>(
        "[aria-label], [title], [placeholder], img[alt]",
      )) {
        if (el.closest(skip)) continue;
        for (const attr of ["aria-label", "title", "placeholder", "alt"])
          if (el.hasAttribute(attr)) check(el.getAttribute(attr), `@${attr}`);
      }
      return [...found];
    },
    [...ALLOWED],
  );
}

for (const lang of ["kn", "hi"] as const) {
  test.describe(`${lang} interface`, () => {
    test.beforeEach(async ({ page }) => {
      await page.route("https://api.open-meteo.com/**", fakeWeather);
      await page.addInitScript((l) => {
        localStorage.setItem("floodsense-language", l);
        localStorage.setItem("floodsense-data-mode", "live");
      }, lang);
    });

    for (const path of PAGES)
      test(`${path} has no untranslated text`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("lang", lang);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        // Let live weather, alerts and the map settle.
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(500);
        expect(await englishLeftovers(page)).toEqual([]);
      });
  });
}

for (const lang of ["kn", "hi"] as const) {
  const t = (key: string) => translate(lang, key);
  test.describe(`${lang} dialogs and panels`, () => {
    test.use({ firstVisit: true });
    test.beforeEach(async ({ page }) => {
      await page.route("https://api.open-meteo.com/**", fakeWeather);
      await page.addInitScript((l) => {
        localStorage.setItem("floodsense-language", l);
        localStorage.setItem("floodsense-data-mode", "live");
      }, lang);
    });

    test("introduction, alerts, report and sign-in dialogs", async ({
      page,
    }) => {
      await page.goto("/");
      const dialog = page.locator("dialog[open]");
      // First-visit introduction, every step.
      await expect(dialog).toBeVisible();
      for (let step = 0; step < 3; step++) {
        expect(await englishLeftovers(page)).toEqual([]);
        const next = dialog.getByRole("button", {
          name: step < 2 ? t("Next") : t("Get started"),
        });
        await next.click();
      }
      await expect(dialog).toBeHidden();

      // Weather alert panel.
      await page.waitForLoadState("networkidle");
      await page
        .getByRole("button", { name: new RegExp(`^${t("Weather alerts")}`) })
        .click();
      await expect(
        page.getByRole("heading", { name: t("Weather alerts") }),
      ).toBeVisible();
      expect(await englishLeftovers(page)).toEqual([]);
      await page.getByRole("button", { name: t("Close alerts") }).click();

      // Community report dialog.
      await page
        .getByRole("button", { name: t("Report a condition") })
        .first()
        .click();
      await expect(dialog).toBeVisible();
      expect(await englishLeftovers(page)).toEqual([]);
      await dialog.getByRole("button", { name: t("Cancel") }).click();

      // Neighbourhood sign-in dialog (only offered when the service is up).
      await page.goto("/neighbourhood");
      await page.waitForLoadState("networkidle");
      await page
        .getByRole("button", { name: t("Report a condition") })
        .first()
        .click();
      if (await dialog.isVisible()) {
        expect(await englishLeftovers(page)).toEqual([]);
        await dialog
          .getByRole("button", { name: t("Create an account") })
          .last()
          .click();
        expect(await englishLeftovers(page)).toEqual([]);
      }
    });
  });
}
