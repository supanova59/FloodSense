import { test, expect } from "./fixtures";

test.use({ firstVisit: true });

test("the introduction shows once on a first visit", async ({ page }) => {
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: "Live or Simulation" });
  const next = () =>
    page.getByRole("dialog").getByRole("button", { name: "Next", exact: true });
  await expect(dialog).toBeVisible();
  await next().click();
  await expect(
    page.getByRole("dialog", { name: "Read the map" }),
  ).toBeVisible();
  await next().click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Get started" })
    .click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
});
