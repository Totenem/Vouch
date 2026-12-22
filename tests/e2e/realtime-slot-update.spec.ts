import { expect, test } from "@playwright/test";
import { createBedspaceListing } from "./helpers";

test("landlord taps − and tenants see 1 of 4 beds open after reload", async ({ page, browser }) => {
  const { id } = await createBedspaceListing(page, { barangay: "Real", total: 4, available: 2 });

  const mine = page.locator(`[data-testid="my-room"][data-listing-id="${id}"]`);
  await expect(mine.getByTestId("slot-count")).toHaveText("2");

  const saved = page.waitForResponse(
    (r) => r.url().includes("/rest/v1/listings") && r.request().method() === "PATCH",
  );
  await mine.getByTestId("slot-minus").click();
  expect((await saved).ok()).toBe(true);
  await expect(mine.getByTestId("slot-count")).toHaveText("1");
  await expect(mine.getByTestId("slots-label")).toHaveText("1 of 4 beds open");

  // A separate tenant (fresh browser context, not signed in)
  const tenant = await (await browser.newContext()).newPage();
  await tenant.goto("/map?dest=nuvali&traffic=normal&kind=all&budget=20000");
  const card = tenant.locator(`[data-testid="listing-card"][data-listing-id="${id}"]`);
  await expect(card.getByTestId("slots-label")).toHaveText("1 of 4 beds open");

  // And + brings it back after a reload
  await mine.getByTestId("slot-plus").click();
  await expect(mine.getByTestId("slot-count")).toHaveText("2");
  await expect
    .poll(async () => {
      await tenant.reload();
      return card.getByTestId("slots-label").textContent();
    })
    .toBe("2 of 4 beds open");
});
