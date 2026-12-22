import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const png = (n: number) => ({ name: `p${n}.png`, mimeType: "image/png", buffer: PNG });

async function toStep3(page: Page) {
  await page.goto("/landlord/new");
  await page.getByRole("button", { name: "Bucal", exact: true }).click();
  await page.getByTestId("next").click();
  await page.getByTestId("listing-kind-bedspace").click();
  await page.getByTestId("next").click();
  await expect(page.getByTestId("progress")).toHaveAttribute("data-step", "3");
}

test.describe("landlord wizard: validation & edge cases", () => {
  test("step 1: back goes home, barangay chip moves the pin", async ({ page }) => {
    await page.goto("/landlord/new");
    const map = page.getByTestId("pin-map");
    await page.getByRole("button", { name: "Pansol", exact: true }).click();
    await expect(page.getByRole("button", { name: "Pansol", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(map).toHaveAttribute("data-lat", "14.1770");
    await page.getByRole("button", { name: "Real", exact: true }).click();
    await expect(map).toHaveAttribute("data-lng", "121.1585");
    await expect(page.getByRole("button", { name: "Pansol", exact: true })).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("step 2: Continue needs a kind; steppers respect limits; kind switch resets slots", async ({ page }) => {
    await page.goto("/landlord/new");
    await page.getByTestId("next").click();
    await expect(page.getByTestId("next")).toBeDisabled();
    await expect(page.getByTestId("total-slots")).toHaveCount(0);

    await page.getByTestId("listing-kind-bedspace").click();
    await expect(page.getByTestId("next")).toBeEnabled();
    const total = page.getByTestId("total-slots-value");
    const avail = page.getByTestId("available-slots-value");
    await expect(total).toHaveText("4");
    await expect(avail).toHaveText("2");

    // available can never exceed total
    await page.getByRole("button", { name: "Increase Available now" }).click();
    await page.getByRole("button", { name: "Increase Available now" }).click();
    await expect(avail).toHaveText("4");
    await expect(page.getByRole("button", { name: "Increase Available now" })).toBeDisabled();
    // shrinking total clamps available
    await page.getByRole("button", { name: "Decrease Total beds" }).click();
    await expect(total).toHaveText("3");
    await expect(avail).toHaveText("3");
    // floor at 0 available, 1 total
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Decrease Available now" }).click();
    await expect(avail).toHaveText("0");
    await expect(page.getByRole("button", { name: "Decrease Available now" })).toBeDisabled();
    await page.getByRole("button", { name: "Decrease Total beds" }).click();
    await page.getByRole("button", { name: "Decrease Total beds" }).click();
    await expect(total).toHaveText("1");
    await expect(page.getByRole("button", { name: "Decrease Total beds" })).toBeDisabled();

    // Solo room → 1 unit / 1 available, label switches to units
    await page.getByTestId("listing-kind-solo_room").click();
    await expect(page.getByTestId("total-slots")).toContainText("Total units");
    await expect(total).toHaveText("1");
    await expect(avail).toHaveText("1");
    // Back to bedspace → bedspace defaults again
    await page.getByTestId("listing-kind-bedspace").click();
    await expect(total).toHaveText("4");
    await expect(avail).toHaveText("2");
  });

  test("step 3: price must be ₱500–₱200,000 digits only; curfew & gender toggles", async ({ page }) => {
    await toStep3(page);
    const price = page.getByLabel(/Monthly rent/);
    const next = page.getByTestId("next");

    await expect(next).toBeDisabled();
    await price.fill("abc");
    await expect(price).toHaveValue("");
    await price.fill("499");
    await expect(page.getByText("Enter ₱500 to ₱200,000")).toBeVisible();
    await expect(next).toBeDisabled();
    await price.fill("200001");
    await expect(next).toBeDisabled();
    await price.fill("1234567"); // capped to 6 digits
    await expect(price).toHaveValue("123456");
    await price.fill("3,500");
    await expect(price).toHaveValue("3500");
    await expect(next).toBeEnabled();

    // No Curfew on by default; turning it off reveals a time picker
    const noCurfew = page.getByRole("button", { name: "No Curfew", exact: true });
    await expect(noCurfew).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Curfew time")).toHaveCount(0);
    await noCurfew.click();
    await expect(page.getByLabel("Curfew time")).toHaveValue("22:00");
    await noCurfew.click();
    await expect(page.getByLabel("Curfew time")).toHaveCount(0);

    // Gender is single-select; amenities are multi-select toggles
    await page.getByRole("button", { name: "Female Only", exact: true }).click();
    await expect(page.getByRole("button", { name: "Anyone", exact: true })).toHaveAttribute("aria-pressed", "false");
    const wifi = page.getByRole("button", { name: "WiFi", exact: true });
    await wifi.click();
    await expect(wifi).toHaveAttribute("aria-pressed", "true");
    await wifi.click();
    await expect(wifi).toHaveAttribute("aria-pressed", "false");
  });

  test("back button keeps every answer", async ({ page }) => {
    await toStep3(page);
    await page.getByLabel(/Monthly rent/).fill("4200");
    await page.getByRole("button", { name: "Aircon", exact: true }).click();
    await page.getByTestId("next").click();
    await page.getByLabel("Mobile number for tenants").fill("09171234567");

    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByLabel(/Monthly rent/)).toHaveValue("4200");
    await expect(page.getByRole("button", { name: "Aircon", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByTestId("listing-kind-bedspace")).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("button", { name: "Bucal", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("next").click();
    await page.getByTestId("next").click();
    await page.getByTestId("next").click();
    await expect(page.getByLabel("Mobile number for tenants")).toHaveValue("09171234567");
  });

  test("step 4: photos 2–4 with remove; phone & Messenger validation gate email", async ({ page }) => {
    await toStep3(page);
    await page.getByLabel(/Monthly rent/).fill("3000");
    await page.getByTestId("next").click();

    const email = page.getByLabel("Email address");
    await expect(email).toHaveCount(0);
    await expect(page.getByText("Add at least 2 photos to continue")).toBeVisible();

    // more than 4 selected → only 4 kept, add tile disappears
    await page.getByTestId("photo-input").setInputFiles([png(1), png(2), png(3), png(4), png(5)]);
    await expect(page.getByText("4/4 photos")).toBeVisible();
    await expect(page.getByTestId("photo-input")).toHaveCount(0);
    // remove down to 1 → blocked again
    for (const n of [4, 3, 2]) await page.getByRole("button", { name: `Remove photo ${n}` }).click();
    await expect(page.getByText("1/4 photos · add at least 2")).toBeVisible();
    await page.getByTestId("photo-input").setInputFiles([png(6)]);
    await expect(page.getByText("2/4 photos")).toBeVisible();

    // phone required and validated
    await expect(page.getByText("Add your mobile number to continue")).toBeVisible();
    const phone = page.getByLabel("Mobile number for tenants");
    for (const bad of ["12345", "0817 123 4567", "0917 123 45678"]) {
      await phone.fill(bad);
      await expect(page.getByText("Enter an 11-digit PH mobile")).toBeVisible();
      await expect(email).toHaveCount(0);
    }
    for (const good of ["+63 917 123 4567", "0917-123-4567", "9171234567"]) {
      await phone.fill(good);
      await expect(page.getByText("Enter an 11-digit PH mobile")).toHaveCount(0);
      await expect(email).toBeVisible();
    }

    // Messenger optional but must be valid if given
    const messenger = page.getByLabel(/Messenger username/);
    await messenger.fill("ab");
    await expect(page.getByText("Paste your m.me link or Facebook username")).toBeVisible();
    await expect(email).toHaveCount(0);
    for (const good of ["https://m.me/juan.delacruz", "facebook.com/juan.delacruz", "@juan.delacruz", ""]) {
      await messenger.fill(good);
      await expect(email).toBeVisible();
    }
  });
});
