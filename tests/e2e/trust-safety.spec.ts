import { anonClient, apiCreateListing, signedInClient } from "./api";
import { expect, test } from "./fixtures";
import { createBedspaceListing, verifyEmailInline } from "./helpers";

test.describe("trust & safety", () => {
  test("tenant must verify once to see numbers; 'Not now' backs out; stays signed in afterwards", async ({ page }) => {
    const landlord = await signedInClient("ts-landlord");
    const a = await apiCreateListing(landlord.sb, { p_phone: "09170000101" });
    const b = await apiCreateListing(landlord.sb, { p_phone: "09170000102" });

    await page.goto(`/listing/${a}`);
    await page.getByTestId("show-contact").click();
    await expect(page.getByTestId("verify-to-contact")).toBeVisible();
    await expect(page.getByTestId("contact-phone")).toHaveCount(0);
    await page.getByRole("button", { name: "Not now" }).click();
    await expect(page.getByTestId("show-contact")).toBeVisible();

    await page.getByTestId("show-contact").click();
    await verifyEmailInline(page.getByTestId("verify-to-contact"));
    await expect(page.getByTestId("contact-phone")).toHaveText("0917 000 0101");

    // Next listing: already verified, reveals in one tap
    await page.goto(`/listing/${b}`);
    await page.getByTestId("show-contact").click();
    await expect(page.getByTestId("contact-phone")).toHaveText("0917 000 0102");
    await expect(page.getByTestId("verify-to-contact")).toHaveCount(0);
  });

  test("daily limit: 20 new numbers per tenant; re-opening one already seen is free", async () => {
    const landlord = await signedInClient("rl-landlord");
    const ids = await Promise.all(Array.from({ length: 21 }, () => apiCreateListing(landlord.sb)));
    const tenant = await signedInClient("rl-tenant");

    for (const id of ids.slice(0, 20)) {
      const r = await tenant.sb.rpc("get_listing_contact", { p_listing_id: id });
      expect(r.error, `reveal ${id}`).toBeNull();
    }
    const again = await tenant.sb.rpc("get_listing_contact", { p_listing_id: ids[0] });
    expect(again.error).toBeNull();
    const over = await tenant.sb.rpc("get_listing_contact", { p_listing_id: ids[20] });
    expect(over.error?.message).toMatch(/VOUCH_RATE_LIMITED/);

    // limits are per tenant, not global
    const other = await signedInClient("rl-tenant2");
    expect((await other.sb.rpc("get_listing_contact", { p_listing_id: ids[20] })).error).toBeNull();
  });

  test("rate-limit message is friendly in the UI", async ({ page }) => {
    test.setTimeout(120_000);
    const landlord = await signedInClient("rl-ui-landlord");
    const ids = await Promise.all(Array.from({ length: 21 }, () => apiCreateListing(landlord.sb)));

    await page.goto(`/listing/${ids[20]}`);
    await page.getByTestId("show-contact").click();
    await verifyEmailInline(page.getByTestId("verify-to-contact"), "rl-ui");
    await expect(page.getByTestId("contact-phone")).toBeVisible();
    // use up the rest of today's quota (1 + 19 = 20) through the UI as the same tenant
    for (const id of ids.slice(0, 19)) {
      await page.goto(`/listing/${id}`);
      await page.getByTestId("show-contact").click();
      await expect(page.getByTestId("contact-phone")).toBeVisible();
    }
    await page.goto(`/listing/${ids[19]}`);
    await page.getByTestId("show-contact").click();
    await expect(page.getByTestId("error-note")).toContainText("today's limit");
    await expect(page.getByTestId("error-note")).toContainText("VOUCH-CONTACT-001");
  });

  test("owner viewing own listing: no reveal, no report, link to My Rooms", async ({ page }) => {
    const { id } = await createBedspaceListing(page, { barangay: "Turbina" });
    await page.goto(`/listing/${id}`);
    await expect(page.getByTestId("owner-note")).toContainText("This is your listing");
    await expect(page.getByTestId("report-link")).toHaveCount(0);
    await expect(page.getByTestId("show-contact")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Manage in My Rooms" })).toBeVisible();
  });

  test("report flow: verify, reason required, submit, duplicate blocked, close button", async ({ page }) => {
    const landlord = await signedInClient("rep-landlord");
    const id = await apiCreateListing(landlord.sb);

    await page.goto(`/listing/${id}`);
    await page.getByTestId("report-link").click();
    const sheet = page.getByTestId("report-sheet");
    await expect(sheet.getByText("Verify your email so we know reports come from real people")).toBeVisible();
    await verifyEmailInline(sheet, "reporter");

    const submit = sheet.getByTestId("submit-report");
    await expect(submit).toBeDisabled();
    await sheet.getByRole("button", { name: "Asked for a reservation fee" }).click();
    await expect(submit).toBeEnabled();
    await sheet.getByLabel(/Details/).fill("x".repeat(600));
    await expect(sheet.getByLabel(/Details/)).toHaveValue("x".repeat(500));
    await expect(sheet.getByText("500/500")).toBeVisible();
    await sheet.getByLabel(/Details/).fill("Asked for ₱1,000 GCash before viewing");
    await submit.click();
    await expect(sheet.getByTestId("report-done")).toBeVisible();
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toHaveCount(0);

    // Second report by the same person is refused with a clear message
    await page.getByTestId("report-link").click();
    await page.getByRole("button", { name: "Already taken" }).click();
    await page.getByTestId("submit-report").click();
    await expect(page.getByTestId("error-note")).toContainText("You already reported this listing");
    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.getByTestId("report-sheet")).toHaveCount(0);

    // Tapping the backdrop also closes the sheet
    await page.getByTestId("report-link").click();
    await page.getByTestId("report-sheet").click({ position: { x: 10, y: 10 } });
    await expect(page.getByTestId("report-sheet")).toHaveCount(0);
  });

  test("3 reporters auto-hide a listing; owner sees Under review and cannot clear it", async ({ page }) => {
    const owner = await createBedspaceListing(page, { barangay: "Bucal" });
    const anon = anonClient();

    // page session is the owner; API clients act as the 3 reporters
    const reporters = await Promise.all([1, 2, 3].map((n) => signedInClient(`flag-${n}`)));
    for (const [i, r] of reporters.entries()) {
      const { error } = await r.sb.from("listing_reports").insert({ listing_id: owner.id, reason: "reservation_fee" });
      expect(error, `report ${i + 1}`).toBeNull();
      const visible = (await anon.rpc("get_listing", { p_id: owner.id })).data as unknown[];
      expect(visible.length, `visible after ${i + 1} reports`).toBe(i < 2 ? 1 : 0);
    }

    // Hidden from search + detail + contact
    const search = (await anon.rpc("search_listings", { p_destination: "nuvali" })).data as { id: string }[];
    expect(search.some((l) => l.id === owner.id)).toBe(false);
    const reveal = await reporters[0].sb.rpc("get_listing_contact", { p_listing_id: owner.id });
    expect(reveal.error?.message).toMatch(/VOUCH_LISTING_NOT_FOUND/);

    // Owner UI
    await page.goto("/landlord/rooms");
    const room = page.locator(`[data-testid="my-room"][data-listing-id="${owner.id}"]`);
    await expect(room.getByTestId("under-review")).toBeVisible();
    await page.goto(`/listing/${owner.id}`);
    await expect(page.getByTestId("owner-note")).toContainText("hidden while we review");
    // (owner can't unflag: covered at the API level in the next test)
  });

  test("API: owners can't report themselves or unflag; reports are private; details capped", async () => {
    const owner = await signedInClient("api-own");
    const id = await apiCreateListing(owner.sb);

    const self = await owner.sb.from("listing_reports").insert({ listing_id: id, reason: "other" });
    expect(self.error).not.toBeNull();

    const r1 = await signedInClient("api-r1");
    const long = await r1.sb.from("listing_reports").insert({ listing_id: id, reason: "other", details: "x".repeat(501) });
    expect(long.error).not.toBeNull();
    const spoof = await r1.sb.from("listing_reports").insert({ listing_id: id, reason: "other", reporter_id: owner.userId });
    expect(spoof.error).not.toBeNull();

    for (const tag of ["api-r2", "api-r3"]) {
      const r = await signedInClient(tag);
      expect((await r.sb.from("listing_reports").insert({ listing_id: id, reason: "fake_photos" })).error).toBeNull();
    }
    expect((await r1.sb.from("listing_reports").insert({ listing_id: id, reason: "fake_photos" })).error).toBeNull();

    // r1 sees only their own report; owner sees none
    expect(((await r1.sb.from("listing_reports").select("id")).data ?? []).length).toBe(1);
    expect(((await owner.sb.from("listing_reports").select("id")).data ?? []).length).toBe(0);

    // flagged, and the owner cannot clear it (nor create a pre-flagged listing trick)
    const before = await owner.sb.from("listings").select("flagged").eq("id", id).single();
    expect(before.data!.flagged).toBe(true);
    await owner.sb.from("listings").update({ flagged: false, is_active: true }).eq("id", id);
    const after = await owner.sb.from("listings").select("flagged").eq("id", id).single();
    expect(after.data!.flagged).toBe(true);
  });
});
