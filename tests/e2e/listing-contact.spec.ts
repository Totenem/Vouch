import { expect, test } from "./fixtures";
import { createBedspaceListing, verifyEmailInline } from "./helpers";

const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";

test("tenant opens a listing, reveals the landlord's contact, and the landlord sees the view", async ({
  page,
  browser,
}) => {
  const { id } = await createBedspaceListing(page, {
    barangay: "Turbina",
    phone: "+63 917 555 0123",
    messenger: "https://m.me/vouch.landlord",
  });

  // Phone numbers are not readable in bulk through the public API
  const leaked = await page.request.get(`/supabase/rest/v1/listing_contacts?select=phone`, {
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
  });
  expect(leaked.ok()).toBe(true);
  expect(await leaked.json()).toEqual([]);

  // Tenant: map card → detail page
  const tenant = await (await browser.newContext()).newPage();
  await tenant.goto("/map?dest=nuvali&traffic=normal&kind=all&budget=20000");
  await tenant.locator(`[data-testid="listing-card"][data-listing-id="${id}"]`).getByTestId("listing-link").click();
  await expect(tenant).toHaveURL(new RegExp(`/listing/${id}\\?dest=nuvali&traffic=normal`));

  const detail = tenant.getByTestId("listing-detail");
  await expect(detail.getByTestId("slots-label")).toHaveText("2 of 4 beds open");
  await expect(detail.getByTestId("verified-badge")).toBeVisible();
  await expect(detail.getByTestId("gallery").locator("img")).toHaveCount(2);
  await expect(tenant.getByTestId("safety-note")).toBeVisible();
  await expect(tenant.getByTestId("contact-phone")).toHaveCount(0);

  await tenant.getByTestId("show-contact").click();
  await verifyEmailInline(tenant.getByTestId("verify-to-contact"));
  await expect(tenant.getByTestId("contact-phone")).toHaveText("0917 555 0123");
  await expect(tenant.getByTestId("contact-call")).toHaveAttribute("href", "tel:09175550123");
  await expect(tenant.getByTestId("contact-sms")).toHaveAttribute("href", /^sms:09175550123\?body=/);
  await expect(tenant.getByTestId("contact-messenger")).toHaveAttribute("href", "https://m.me/vouch.landlord");

  // Landlord sees the interest on My Rooms
  await page.reload();
  await expect(
    page.locator(`[data-testid="my-room"][data-listing-id="${id}"]`).getByTestId("contact-views"),
  ).toHaveText(/1 tenant viewed your number/);
});
