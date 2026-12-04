import { test, expect } from "./fixtures";

test("start and destination cannot be the same stop", async ({ page }) => {
  await page.goto("/routes");
  const start = page.getByLabel("Start", { exact: true });
  const destination = page.getByLabel("Destination", { exact: true });
  const current = await destination.inputValue();
  await expect(start.locator(`option[value="${current}"]`)).toBeDisabled();

  const from = await start.inputValue();
  await page
    .getByRole("button", { name: "Swap start and destination" })
    .click();
  await expect(start).toHaveValue(current);
  await expect(destination).toHaveValue(from);
});

test("without the road router the map falls back to straight lines", async ({
  page,
}) => {
  await page.goto("/routes");
  await expect(
    page.getByText("Road distance unavailable", { exact: false }).first(),
  ).toBeVisible();
});

test("road distance is shown when the router answers", async ({ page }) => {
  await page.route("https://router.project-osrm.org/**", (route) =>
    route.fulfill({
      json: {
        code: "Ok",
        routes: [
          {
            distance: 12300,
            duration: 1500,
            geometry: {
              coordinates: [
                [77.59, 13.03],
                [77.68, 12.93],
              ],
            },
          },
        ],
      },
    }),
  );
  await page.goto("/routes");
  await expect(page.getByText("By road:").first()).toContainText("12.3 km");
});
