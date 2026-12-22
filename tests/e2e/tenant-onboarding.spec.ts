import { expect, test } from "@playwright/test";

test("tenant goes through 3 Duolingo-style screens and lands on the zoned map", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("cta-tenant").click();

  const progress = page.getByTestId("progress");

  // Screen 1 — destination
  await expect(page.getByRole("heading", { name: "Where do you usually go?" })).toBeVisible();
  await expect(progress).toHaveAttribute("data-step", "1");
  await page.getByTestId("dest-nuvali").click();

  // Screen 2 — what they're looking for
  await expect(page.getByRole("heading", { name: "What are you looking for?" })).toBeVisible();
  await expect(progress).toHaveAttribute("data-step", "2");
  await page.getByTestId("kind-bedspace").click();

  // Screen 3 — budget & traffic
  await expect(page.getByRole("heading", { name: "Monthly budget & traffic check?" })).toBeVisible();
  await expect(progress).toHaveAttribute("data-step", "3");
  await page.getByLabel("Monthly budget").fill("6000");
  await expect(page.getByTestId("budget-value")).toHaveText("₱6,000");
  await page.getByRole("button", { name: "Traffic", exact: true }).click();
  await page.getByTestId("show-map").click();

  // Map with all three zone layers painted
  await expect(page).toHaveURL(/\/map\?dest=nuvali&kind=bedspace&budget=6000&traffic=traffic/);
  const map = page.getByTestId("commute-map");
  await expect(map).toHaveAttribute("data-zones", "nuvali-traffic");
  for (const zone of ["green", "orange", "red"]) {
    await expect(map.locator(`path.zone-${zone}`)).toHaveCount(1);
  }
  await expect(page.getByTestId("listing-card").first()).toBeVisible();
});
