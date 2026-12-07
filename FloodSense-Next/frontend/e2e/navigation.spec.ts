import { test, expect } from "./fixtures";

const PAGES = [
  ["/", "City overview"],
  ["/neighbourhood", "My neighbourhood"],
  ["/risk", "Risk explorer"],
  ["/routes", "Route intelligence"],
  ["/reports", "Community reports"],
  ["/operations", "City operations"],
  ["/navigate", "Navigator"],
  ["/rewards", "Rewards"],
  ["/about", "About this prototype"],
] as const;

for (const [path, title] of PAGES) {
  test(`${path} shows its heading`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  });
}

test("sidebar links navigate and mark the current page", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  if (isMobile) await page.getByRole("button", { name: "Open menu" }).click();
  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  await nav.getByRole("link", { name: "Risk explorer" }).click();
  await expect(page).toHaveURL(/\/risk$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Risk explorer",
  );
  if (isMobile) await page.getByRole("button", { name: "Open menu" }).click();
  await expect(
    nav.getByRole("link", { name: "Risk explorer" }),
  ).toHaveAttribute("aria-current", "page");
});

test("data mode choice survives a reload", async ({ page }) => {
  await page.goto("/risk");
  const modes = page.getByRole("radiogroup", { name: "Data shown" });
  await modes.getByRole("radio", { name: "Live" }).click();
  await expect(modes.getByRole("radio", { name: "Live" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.reload();
  await expect(modes.getByRole("radio", { name: "Live" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

test("the old /streets address redirects to My neighbourhood", async ({
  page,
}) => {
  await page.goto("/streets");
  await expect(page).toHaveURL(/\/neighbourhood$/);
});
