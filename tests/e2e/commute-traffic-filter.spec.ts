import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** Waits until both the map polygons and the listing results reflect `key`, then tallies badges. */
async function settle(page: Page, key: string) {
  await expect(page.getByTestId("commute-map")).toHaveAttribute("data-zones", key);
  await expect(page.getByTestId("results")).toHaveAttribute("data-results", key);
  const zones = await page
    .getByTestId("listing-card")
    .getByTestId("zone-badge")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-zone")));
  return {
    total: zones.length,
    green: zones.filter((z) => z === "green").length,
    orange: zones.filter((z) => z === "orange").length,
    red: zones.filter((z) => z === "red").length,
  };
}

test("switching destination and traffic swaps zone polygons and listing badges", async ({ page }) => {
  await page.goto("/map?dest=nuvali&traffic=normal&kind=all&budget=20000");
  const map = page.getByTestId("commute-map");

  const normal = await settle(page, "nuvali-normal");
  expect(normal.total).toBeGreaterThan(0);
  expect(normal.green).toBeGreaterThan(0);

  // Normal → Traffic → Heavy Traffic: zones shrink
  await page.getByTestId("traffic-traffic").click();
  await expect(page).toHaveURL(/traffic=traffic/);
  const traffic = await settle(page, "nuvali-traffic");
  expect(traffic.green).toBeLessThanOrEqual(normal.green);

  await page.getByTestId("traffic-heavy").click();
  const heavy = await settle(page, "nuvali-heavy");
  expect(heavy.green).toBeLessThan(normal.green);
  expect(heavy.red).toBeGreaterThan(normal.red);
  for (const zone of ["green", "orange", "red"]) {
    await expect(map.locator(`path.zone-${zone}`)).toHaveCount(1);
  }

  // Destinations
  await page.getByTestId("map-dest-tagaytay").click();
  await settle(page, "tagaytay-heavy");
  await expect(map.locator("path.zone-green")).toHaveCount(1);

  // Manila / Alabang on heavy traffic: everything in Calamba is 60+ mins
  await page.getByTestId("map-dest-manila").click();
  const manilaHeavy = await settle(page, "manila-heavy");
  expect(manilaHeavy.red).toBe(manilaHeavy.total);

  // Back to normal: Manila is reachable within the hour (orange) from parts of Calamba
  await page.getByTestId("traffic-normal").click();
  const manilaNormal = await settle(page, "manila-normal");
  expect(manilaNormal.orange).toBeGreaterThan(0);
});
