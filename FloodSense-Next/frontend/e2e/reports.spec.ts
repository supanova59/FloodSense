import { test, expect } from "./fixtures";

test("a report saved in the browser appears at the top of the feed", async ({
  page,
}) => {
  await page.goto("/reports");
  const status = page.getByRole("status").filter({ hasText: /reports ·/ });
  await expect(status).toContainText("stored in this browser tab only");
  const before = Number((await status.textContent())!.match(/\d+/)![0]);

  await page
    .getByRole("button", { name: "Report a condition" })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Location").selectOption("whitefield");
  await dialog.getByText("Knee").click();
  await dialog.getByLabel("Storm drain appears blocked").check();
  await dialog
    .getByLabel("What did you see? (optional)")
    .fill("Water across the service road near the junction.");
  // Saving first runs the automated check; without the neighbourhood
  // service it falls back to rule checks in the browser.
  await dialog.getByRole("button", { name: "Check and save" }).click();

  await expect(dialog).toBeHidden();
  await expect(status).toContainText(`${before + 1} reports`);
  await expect(page.getByRole("article").first()).toContainText(
    "Water across the service road near the junction.",
  );
  await expect(page.getByRole("article").first()).toContainText(
    /Likely genuine|Needs review|Suspicious/,
  );
});

test("the feed can be sorted by depth", async ({ page }) => {
  await page.goto("/reports");
  await page.getByLabel("Sort reports").selectOption("deepest");
  const depths = await page
    .getByRole("article")
    .locator("text=/\\d+ cm/")
    .allTextContents();
  const values = depths.map((d) => Number(d.match(/\d+/)![0]));
  expect(values).toEqual([...values].sort((a, b) => b - a));
});
