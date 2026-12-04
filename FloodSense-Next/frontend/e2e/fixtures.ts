import { test as base, expect } from "@playwright/test";

/** Pages start in Simulation mode with the introduction already seen.
 * Requests to other sites (map tiles, routing) are blocked so results do
 * not depend on the network. Set `firstVisit` to keep the introduction. */
export const test = base.extend<{ firstVisit: boolean }>({
  firstVisit: [false, { option: true }],
  page: async ({ page, firstVisit, baseURL }, use) => {
    const origin = new URL(baseURL!).origin;
    await page.route(
      (url) => url.origin !== origin,
      (route) => route.abort(),
    );
    await page.addInitScript((seen) => {
      if (sessionStorage.getItem("e2e-ready")) return;
      sessionStorage.setItem("e2e-ready", "1");
      localStorage.setItem("floodsense-data-mode", "simulation");
      if (seen) localStorage.setItem("floodsense-intro-done", "1");
    }, !firstVisit);
    await use(page);
  },
});

export { expect };
