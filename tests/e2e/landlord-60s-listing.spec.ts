import { expect, test } from "@playwright/test";
import { createBedspaceListing } from "./helpers";

test("landlord posts a Canlubang bedspace in 4 steps, verifies email OTP, and goes live with Verified badge", async ({
  page,
}) => {
  const started = Date.now();
  const { id } = await createBedspaceListing(page, { barangay: "Canlubang", total: 4, available: 2 });
  test.info().annotations.push({ type: "wizard-duration-ms", description: String(Date.now() - started) });

  // My Rooms shows it
  const mine = page.locator(`[data-testid="my-room"][data-listing-id="${id}"]`);
  await expect(mine.getByTestId("slots-label")).toHaveText("2 of 4 beds open");
  await expect(mine.getByTestId("verified-badge")).toBeVisible();

  // Tenant map shows it, verified, with the chosen rules
  await page.goto("/map?dest=canlubang&traffic=normal&kind=all&budget=20000");
  const card = page.locator(`[data-testid="listing-card"][data-listing-id="${id}"]`);
  await expect(card).toBeVisible();
  await expect(card.getByTestId("verified-badge")).toBeVisible();
  await expect(card.getByTestId("slots-label")).toHaveText("2 of 4 beds open");
  await expect(card).toContainText("WiFi");
  await expect(card).toContainText("Allowed Magluto");
  await expect(card).toContainText("₱2,800");
  await expect(card.getByTestId("zone-badge")).toHaveAttribute("data-zone", "green");
  await expect(card.locator("img")).toHaveAttribute("src", /listing-photos/);
});
