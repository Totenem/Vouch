import { anonClient, apiCreateListing, flagListing, signedInClient } from "./api";
import { expect, test } from "./fixtures";
import { createBedspaceListing, fillBedPrices } from "./helpers";

const room = (page: import("@playwright/test").Page, id: string) =>
  page.locator(`[data-testid="my-room"][data-listing-id="${id}"]`);

test.describe("per-bed pricing", () => {
  test("landlord prices upper and lower bunks; tenants see 'from' and the breakdown", async ({ page, browser }) => {
    const { id } = await createBedspaceListing(page, {
      barangay: "Real",
      bedPrices: [
        ["Upper bunk", "2800"],
        ["Lower bunk", "3200"],
      ],
    });
    await expect(room(page, id)).toContainText("from ₱2,800/mo");

    // The cheapest bed decides whether it fits a budget
    const { data: fits } = await anonClient().rpc("search_listings", { p_destination: "nuvali", p_max_price: 3000 });
    expect((fits as { id: string }[]).map((l) => l.id)).toContain(id);

    const tenant = await (await browser.newContext()).newPage();
    await tenant.goto("/map?dest=nuvali&traffic=normal&kind=bedspace&budget=20000");
    await expect(tenant.locator(`[data-testid="listing-card"][data-listing-id="${id}"]`)).toContainText("from ₱2,800");
    await tenant.goto(`/listing/${id}`);
    const rows = tenant.getByTestId("bed-price");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveText(/Upper bunk\s*₱2,800/);
    await expect(rows.nth(1)).toHaveText(/Lower bunk\s*₱3,200/);
  });

  test("bed type form: validation, 4-row cap, back to one price, cleared for solo rooms", async ({ page }) => {
    await page.goto("/landlord/new");
    await page.getByRole("button", { name: "Crossing", exact: true }).click();
    await page.getByTestId("next").click();
    await page.getByTestId("listing-kind-bedspace").click();
    await page.getByTestId("next").click();

    const next = page.getByTestId("next");
    await fillBedPrices(page, [
      ["Upper bunk", "2500"],
      ["Upper bunk", "3000"],
    ]);
    await expect(page.getByText("Each bed type needs a different name")).toBeVisible();
    await expect(next).toBeDisabled();

    await page.getByLabel("Bed type 2", { exact: true }).fill("Lower bunk");
    await page.getByLabel("Price for bed type 2").fill("100");
    await expect(page.getByText("Enter ₱500 to ₱200,000 for every bed type")).toBeVisible();
    await page.getByLabel("Price for bed type 2").fill("3000");
    await expect(next).toBeEnabled();

    await page.getByRole("button", { name: "+ Add bed type" }).click();
    await expect(page.getByText("Name every bed type")).toBeVisible();
    await expect(next).toBeDisabled();
    await page.getByRole("button", { name: "+ Add bed type" }).click();
    await expect(page.getByRole("button", { name: "+ Add bed type" })).toHaveCount(0);
    await page.getByRole("button", { name: "Remove bed type 4" }).click();
    await page.getByRole("button", { name: "Remove bed type 3" }).click();
    await expect(next).toBeEnabled();

    await page.getByTestId("single-price").click();
    await expect(page.getByLabel(/Monthly rent/)).toHaveValue("2500");

    // Switching to a solo room drops bed types entirely
    await page.getByTestId("bed-prices-toggle").click();
    await page.getByRole("button", { name: /Back/ }).click();
    await page.getByTestId("listing-kind-solo_room").click();
    await page.getByTestId("next").click();
    await expect(page.getByTestId("bed-prices")).toHaveCount(0);
    await expect(page.getByTestId("bed-prices-toggle")).toHaveCount(0);
  });

  test("API: invalid bed prices are rejected and the headline price follows the cheapest bed", async () => {
    const { sb } = await signedInClient("bedprice");
    const id = await apiCreateListing(sb, {
      p_bed_prices: [
        { label: "Upper", price: 2600 },
        { label: "Lower", price: 3100 },
      ],
      p_price_monthly: 9999,
    });
    const read = async () => (await sb.from("listings").select("price_monthly,bed_prices").eq("id", id).single()).data!;
    expect((await read()).price_monthly).toBe(2600);

    for (const bad of [
      [{ label: "Only one", price: 3000 }],
      [{ label: "A", price: 100 }, { label: "B", price: 3000 }],
      [{ label: "A", price: 3000.5 }, { label: "B", price: 3000 }],
      [{ label: "Same", price: 3000 }, { label: "same ", price: 3200 }],
      [{ label: "", price: 3000 }, { label: "B", price: 3000 }],
      [{ label: "A", price: "3000" }, { label: "B", price: 3000 }],
      [{ label: "A", price: 3000, extra: 1 }, { label: "B", price: 3000 }],
      [1, 2, 3, 4, 5].map((n) => ({ label: `Bed ${n}`, price: 3000 })),
      { label: "not an array", price: 3000 },
    ]) {
      const { error } = await sb.from("listings").update({ bed_prices: bad }).eq("id", id);
      expect(error, JSON.stringify(bad)).not.toBeNull();
    }

    await sb.from("listings").update({ bed_prices: [{ label: "A", price: 2000 }, { label: "B", price: 4000 }] }).eq("id", id);
    expect((await read()).price_monthly).toBe(2000);

    // Bed types are only for bedspaces
    const solo = await apiCreateListing(sb, { p_kind: "solo_room", p_total_slots: 1, p_available_slots: 1 });
    const { error } = await sb.from("listings").update({ bed_prices: [{ label: "A", price: 2000 }, { label: "B", price: 4000 }] }).eq("id", solo);
    expect(error).not.toBeNull();
  });
});

test.describe("edit: bed pricing and moving the pin", () => {
  test("switch a listing to per-bed prices and move it to another barangay", async ({ page, browser }) => {
    const { id } = await createBedspaceListing(page, { barangay: "Canlubang", price: "3000" });
    await page.goto(`/landlord/rooms/${id}/edit`);
    await expect(page.getByTestId("location-label")).toHaveText(/Canlubang, Calamba/);

    await fillBedPrices(page, [
      ["Near window", "3300"],
      ["Near door", "2900"],
    ]);
    await page.getByTestId("move-pin").click();
    await page.getByRole("button", { name: "Pansol", exact: true }).click();
    await expect(page.getByTestId("location-label")).toHaveText(/Pansol, Calamba/);
    await page.getByTestId("save-listing").click();

    await expect(page.getByTestId("saved-banner")).toBeVisible();
    await expect(room(page, id)).toContainText("Bedspace in Pansol");
    await expect(room(page, id)).toContainText("from ₱2,900/mo");

    const { data } = await anonClient().rpc("get_listing", { p_id: id });
    const l = (data as { lat: number; lng: number; barangay: string; price_monthly: number }[])[0];
    expect(l.barangay).toBe("Pansol");
    expect(l.lat).toBeCloseTo(14.177, 4);
    expect(l.lng).toBeCloseTo(121.196, 4);
    expect(l.price_monthly).toBe(2900);

    const tenant = await (await browser.newContext()).newPage();
    await tenant.goto(`/listing/${id}`);
    await expect(tenant.getByTestId("listing-detail")).toContainText("Pansol, Calamba");
    await expect(tenant.getByTestId("bed-price")).toHaveCount(2);

    // …and back to one price
    await page.goto(`/landlord/rooms/${id}/edit`);
    await page.getByTestId("single-price").click();
    await expect(page.getByLabel(/Monthly rent/)).toHaveValue("2900");
    await page.getByTestId("save-listing").click();
    await expect(room(page, id)).toContainText("₱2,900/mo");
    await expect(room(page, id)).not.toContainText("from");
  });
});

test.describe("deleting a listing", () => {
  test("cancel keeps it; confirm removes the listing, its contact and its photos", async ({ page }) => {
    const { id } = await createBedspaceListing(page, { barangay: "Bucal" });
    const { data: before } = await anonClient().from("listings").select("photos").eq("id", id).single();
    const photos = before!.photos as string[];
    expect(photos).toHaveLength(2);

    await page.goto(`/landlord/rooms/${id}/edit`);
    await page.getByTestId("delete-listing").click();
    await expect(page.getByTestId("confirm-delete")).toBeVisible();
    await page.getByTestId("delete-cancel").click();
    await expect(page.getByTestId("confirm-delete")).toHaveCount(0);

    await page.getByTestId("delete-listing").click();
    await page.getByTestId("delete-confirm").click();
    await expect(page).toHaveURL(/\/landlord\/rooms\?deleted=1/);
    await expect(page.getByTestId("deleted-banner")).toBeVisible();
    await expect(room(page, id)).toHaveCount(0);

    await page.goto(`/listing/${id}`);
    await expect(page.getByText(/isn.t available anymore/)).toBeVisible();
    for (const p of photos) {
      const res = await page.request.get(`/supabase/storage/v1/object/public/listing-photos/${p}`);
      expect(res.ok(), p).toBe(false);
    }
  });

  test("a listing under review can't be deleted (UI and API)", async ({ page }) => {
    const { id } = await createBedspaceListing(page, { barangay: "Turbina" });
    await flagListing(id);

    await page.goto(`/landlord/rooms/${id}/edit`);
    await expect(page.getByTestId("delete-section")).toContainText("Listings under review can't be deleted");
    await expect(page.getByTestId("delete-listing")).toHaveCount(0);

  });

  test("API: the owner's delete of a flagged listing matches nothing; unflagged deletes work", async () => {
    const owner = await signedInClient("del-owner");
    const flagged = await apiCreateListing(owner.sb);
    await flagListing(flagged);
    const del = await owner.sb.from("listings").delete().eq("id", flagged).select("id");
    expect(del.data ?? []).toHaveLength(0);
    expect((await owner.sb.from("listings").select("id").eq("id", flagged)).data).toHaveLength(1);

    const fine = await apiCreateListing(owner.sb);
    const ok = await owner.sb.from("listings").delete().eq("id", fine).select("id");
    expect(ok.data).toHaveLength(1);
    // contact goes with it (cascade)
    expect((await owner.sb.from("listing_contacts").select("listing_id").eq("listing_id", fine)).data).toEqual([]);
  });
});
