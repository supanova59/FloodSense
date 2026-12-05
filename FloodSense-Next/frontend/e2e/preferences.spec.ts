import { test, expect } from "./fixtures";

const openSidebar = async (
  page: import("@playwright/test").Page,
  isMobile: boolean,
) => {
  if (isMobile)
    await page.getByRole("button", { name: /menu|ಮೆನು|मेनू/ }).click();
};

test("dark theme is applied and remembered", async ({ page, isMobile }) => {
  await page.goto("/");
  await openSidebar(page, isMobile);
  await page
    .getByRole("radiogroup", { name: "Appearance" })
    .getByRole("radio", { name: "Dark" })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("interface language switches to Kannada and Hindi", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await openSidebar(page, isMobile);
  await page.getByLabel("Language").selectOption("kn");
  await expect(page.locator("html")).toHaveAttribute("lang", "kn");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "ನಗರದ ಅವಲೋಕನ",
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "kn");
  await openSidebar(page, isMobile);
  await page.getByLabel("ಭಾಷೆ").selectOption("hi");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "शहर का अवलोकन",
  );
});
