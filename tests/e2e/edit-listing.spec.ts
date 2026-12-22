import { anonClient, apiCreateListing, signedInClient } from "./api";
import { expect, test } from "./fixtures";
import { PNG, createBedspaceListing, setStepper, verifyEmailInline } from "./helpers";

const png = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });
const room = (page: import("@playwright/test").Page, id: string) =>
  page.locator(`[data-testid="my-room"][data-listing-id="${id}"]`);

test("landlord edits price, rules and contact; tenants see the changes", async ({ page, browser }) => {
  const { id } = await createBedspaceListing(page, { barangay: "Crossing", price: "2800", phone: "0917 123 4567" });

  await room(page, id).getByTestId("edit-listing").click();
  await expect(page).toHaveURL(new RegExp(`/landlord/rooms/${id}/edit$`));

  // Form starts from what was published
  await expect(page.getByLabel(/Monthly rent/)).toHaveValue("2800");
  await expect(page.getByLabel("Mobile number for tenants")).toHaveValue("09171234567");
  await expect(page.getByRole("button", { name: "WiFi", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("photo-thumb")).toHaveCount(2);
  await expect(page.getByTestId("save-listing")).toBeDisabled();
  await expect(page.getByTestId("save-listing")).toHaveText(/No changes/i);

  await page.getByLabel(/Monthly rent/).fill("3500");
  await page.getByRole("button", { name: "Free Water", exact: true }).click();
  await page.getByRole("button", { name: "Allowed Magluto", exact: true }).click();
  await page.getByRole("button", { name: "No Curfew", exact: true }).click(); // turns a 10 PM curfew on
  await page.getByRole("button", { name: "Female Only", exact: true }).click();
  await page.getByLabel("Mobile number for tenants").fill("+63 918 222 3333");
  await page.getByLabel(/Messenger username/).fill("m.me/new.handle");
  await page.getByTestId("save-listing").click();

  await expect(page).toHaveURL(new RegExp(`/landlord/rooms\\?saved=${id}`));
  await expect(page.getByTestId("saved-banner")).toBeVisible();
  await expect(room(page, id)).toContainText("₱3,500/mo");

  // A tenant sees the new details and the new number
  const tenant = await (await browser.newContext()).newPage();
  await tenant.goto(`/listing/${id}`);
  const detail = tenant.getByTestId("listing-detail");
  await expect(detail).toContainText("₱3,500");
  await expect(detail).toContainText("Free Water");
  await expect(detail).toContainText("Female Only");
  await expect(detail).toContainText("Curfew 10 PM");
  await expect(detail).not.toContainText("Allowed Magluto");
  await tenant.getByTestId("show-contact").click();
  await verifyEmailInline(tenant.getByTestId("verify-to-contact"));
  await expect(tenant.getByTestId("contact-phone")).toHaveText("0918 222 3333");
  await expect(tenant.getByTestId("contact-messenger")).toHaveAttribute("href", "https://m.me/new.handle");
});

test("photos: can't drop below 2, swaps are saved, and removed files are deleted", async ({ page }) => {
  const { id } = await createBedspaceListing(page, { barangay: "Real" });
  const { data: before } = await anonClient().from("listings").select("photos").eq("id", id).single();
  const removedPath = (before!.photos as string[])[0];

  await page.goto(`/landlord/rooms/${id}/edit`);
  await expect(page.getByTestId("photo-thumb")).toHaveCount(2);
  await page.getByRole("button", { name: "Remove photo 1" }).click();
  await expect(page.getByTestId("photo-thumb")).toHaveCount(1);
  await expect(page.getByTestId("save-blocked")).toHaveText("Keep at least 2 photos");
  await expect(page.getByTestId("save-listing")).toBeDisabled();

  await page.getByTestId("photo-input").setInputFiles([png("a.png"), png("b.png")]);
  await expect(page.getByTestId("photo-thumb")).toHaveCount(3);
  await page.getByTestId("save-listing").click();
  await expect(page.getByTestId("saved-banner")).toBeVisible();

  const { data: after } = await anonClient().from("listings").select("photos").eq("id", id).single();
  const paths = after!.photos as string[];
  expect(paths).toHaveLength(3);
  expect(paths).not.toContain(removedPath);

  await page.goto(`/listing/${id}`);
  await expect(page.getByTestId("gallery").locator("img")).toHaveCount(3);

  // The removed photo is gone from storage, not just unlinked
  const gone = await page.request.get(`/supabase/storage/v1/object/public/listing-photos/${removedPath}`);
  expect(gone.ok()).toBe(false);
  const kept = await page.request.get(`/supabase/storage/v1/object/public/listing-photos/${paths[2]}`);
  expect(kept.ok()).toBe(true);
});

test("form guards: bad price blocks save, lowering total clamps available", async ({ page }) => {
  const { id } = await createBedspaceListing(page, { barangay: "Bucal", total: 4, available: 3 });
  await page.goto(`/landlord/rooms/${id}/edit`);

  await page.getByLabel(/Monthly rent/).fill("100");
  await expect(page.getByTestId("save-blocked")).toHaveText(/₱500 to ₱200,000/);
  await expect(page.getByTestId("save-listing")).toBeDisabled();
  await page.getByLabel(/Monthly rent/).fill("4200");

  await page.getByLabel("Mobile number for tenants").fill("12345");
  await expect(page.getByTestId("save-blocked")).toHaveText("Add a valid mobile number");
  await page.getByLabel("Mobile number for tenants").fill("09171234567");

  await setStepper(page, "total-slots", 2);
  await expect(page.getByTestId("available-slots-value")).toHaveText("2");
  await page.getByTestId("save-listing").click();

  await expect(page.getByTestId("saved-banner")).toBeVisible();
  await expect(room(page, id).getByTestId("slots-label")).toHaveText("2 of 2 beds open");
  await expect(room(page, id)).toContainText("₱4,200/mo");
});

test("owner reaches edit from their listing page; going back and returning shows saved data", async ({ page }) => {
  const { id } = await createBedspaceListing(page, { barangay: "Pansol", price: "3000" });
  await page.goto(`/listing/${id}`);
  await page.getByTestId("owner-edit").click();
  await expect(page).toHaveURL(new RegExp(`/landlord/rooms/${id}/edit$`));

  // Unsaved typing must not survive leaving the page (Next keeps route state alive)
  await page.getByLabel(/Monthly rent/).fill("9999");
  await page.getByTestId("back-to-rooms").click();
  await expect(room(page, id)).toContainText("₱3,000/mo");
  await room(page, id).getByTestId("edit-listing").click();
  await expect(page.getByLabel(/Monthly rent/)).toHaveValue("3000");
  await expect(page.getByTestId("save-listing")).toBeDisabled();
});

test("signed-out, malformed and someone else's listing can't be edited", async ({ browser }) => {
  const owner = await signedInClient("owner");
  const id = await apiCreateListing(owner.sb, { p_price_monthly: 3100 });

  const page = await (await browser.newContext()).newPage();
  await page.goto("/landlord/rooms/not-a-uuid/edit");
  await expect(page.getByTestId("edit-missing")).toBeVisible();

  await page.goto(`/landlord/rooms/${id}/edit`);
  await expect(page.getByRole("heading", { name: "Sign in to edit" })).toBeVisible();
  await verifyEmailInline(page, "intruder");
  await expect(page.getByTestId("edit-missing")).toBeVisible();
  await expect(page.getByLabel(/Monthly rent/)).toHaveCount(0);
});

test("API: another account can't change a listing, its contact, or its photos", async ({ request }) => {
  const owner = await signedInClient("owner");
  const id = await apiCreateListing(owner.sb, { p_price_monthly: 3100, p_phone: "09170000001" });
  const intruder = await signedInClient("intruder");

  const { data: rows, error } = await intruder.sb.from("listings").update({ price_monthly: 501 }).eq("id", id).select("id");
  expect(error).toBeNull();
  expect(rows).toEqual([]);

  const { error: contactErr } = await intruder.sb
    .from("listing_contacts")
    .upsert({ listing_id: id, phone: "09179999999" }, { onConflict: "listing_id" });
  expect(contactErr).not.toBeNull();

  const { data: listing } = await anonClient().from("listings").select("price_monthly").eq("id", id).single();
  expect(listing!.price_monthly).toBe(3100);
  const { data: contact } = await owner.sb.from("listing_contacts").select("phone").eq("listing_id", id).single();
  expect(contact!.phone).toBe("09170000001");

  // Owner's photo folder is off-limits to others
  const path = `${owner.userId}/${id}/1-test.jpg`;
  const up = await owner.sb.storage.from("listing-photos").upload(path, PNG, { contentType: "image/jpeg" });
  expect(up.error).toBeNull();
  await intruder.sb.storage.from("listing-photos").remove([path]);
  const still = await request.get(`/supabase/storage/v1/object/public/listing-photos/${path}`);
  expect(still.ok()).toBe(true);
  const hijack = await intruder.sb.storage.from("listing-photos").upload(path.replace("1-test", "2-evil"), PNG, {
    contentType: "image/jpeg",
  });
  expect(hijack.error).not.toBeNull();
});
