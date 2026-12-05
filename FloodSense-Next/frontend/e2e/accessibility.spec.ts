import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./fixtures";

const PAGES = [
  "/",
  "/neighbourhood",
  "/risk",
  "/routes",
  "/reports",
  "/operations",
  "/about",
];

for (const path of PAGES) {
  for (const theme of ["light", "dark"] as const) {
    test(`${path} has no WCAG 2.2 AA violations (${theme})`, async ({
      page,
    }) => {
      await page.addInitScript(
        (t) => localStorage.setItem("floodsense-theme", t),
        theme,
      );
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        results.violations.map(
          (v) =>
            `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join(", ")})`,
        ),
      ).toEqual([]);
    });
  }
}
