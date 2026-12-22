import { expect, test } from "./fixtures";
import { createBedspaceListing, verifyEmailInline } from "./helpers";

test.describe("tenant map & detail: buttons and edge cases", () => {
  test("onboarding back button keeps choices; max budget means no price cap", async ({ page }) => {
    await page.goto("/start");
    await page.getByTestId("dest-uplb").click();
    await page.getByTestId("kind-unit").click();
    await expect(page.getByTestId("progress")).toHaveAttribute("data-step", "3");
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByTestId("kind-unit")).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByTestId("dest-uplb")).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/$/);

    // Fast "tap then Back" must not bounce forward once the auto-advance timer fires
    await page.goto("/start");
    await page.getByTestId("dest-nuvali").click();
    await expect(page.getByTestId("progress")).toHaveAttribute("data-step", "2");
    await page.getByTestId("kind-bedspace").click();
    await page.getByRole("button", { name: "Back" }).click();
    await page.waitForTimeout(400);
    await expect(page.getByTestId("progress")).not.toHaveAttribute("data-step", "3");

    await page.goto("/start");
    await page.getByTestId("dest-manila").click();
    await page.getByTestId("kind-bedspace").click();
    await page.getByLabel("Monthly budget").fill("20000");
    await expect(page.getByTestId("budget-value")).toHaveText("₱20,000+");
    await page.getByLabel("Monthly budget").fill("1500");
    await expect(page.getByTestId("budget-value")).toHaveText("₱1,500");
    await page.getByRole("button", { name: "Heavy Traffic" }).click();
    await page.getByTestId("show-map").click();
    await expect(page).toHaveURL(/dest=manila&kind=bedspace&budget=1500&traffic=heavy/);
  });

  test("kind filter chips and the empty state's Show everything button", async ({ page }) => {
    await page.goto("/map?dest=nuvali&traffic=normal&kind=all&budget=20000");
    const results = page.getByTestId("results");
    await expect(results).toHaveAttribute("data-results", "nuvali-normal");
    // Other specs add/hide listings in parallel, so compare by kind rather than exact counts.
    const kindsOf = () => page.getByTestId("listing-card").locator("p.text-xs.text-muted").allTextContents();

    await page.getByRole("button", { name: "Bedspace", exact: true }).click();
    await expect(results).toHaveAttribute("data-query", "nuvali|normal|bedspace|20000");
    const kinds = await page.getByTestId("listing-card").locator("p.text-xs.text-muted").allTextContents();
    expect(kinds.every((k) => k.startsWith("Bedspace"))).toBe(true);

    await page.getByRole("button", { name: "Room/Apt", exact: true }).click();
    await expect(results).toHaveAttribute("data-query", "nuvali|normal|unit|20000");
    const units = await page.getByTestId("listing-card").locator("p.text-xs.text-muted").allTextContents();
    expect(units.length).toBeGreaterThan(0);
    expect(units.some((k) => k.startsWith("Bedspace"))).toBe(false);

    await page.getByRole("button", { name: "All", exact: true }).click();
    await expect(results).toHaveAttribute("data-query", "nuvali|normal|all|20000");
    const mixed = await kindsOf();
    expect(mixed.some((k) => k.startsWith("Bedspace"))).toBe(true);
    expect(mixed.some((k) => !k.startsWith("Bedspace"))).toBe(true);

    // Budget below every listing → empty state → Show everything
    await page.goto("/map?dest=nuvali&traffic=normal&kind=bedspace&budget=1500");
    await expect(page.getByText("No places match yet")).toBeVisible();
    await expect(page.getByTestId("listing-card")).toHaveCount(0);
    await page.getByRole("button", { name: "Show everything" }).click();
    await expect(page).toHaveURL(/budget=20000/);
    await expect(page).toHaveURL(/kind=all/);
    await expect(results).toHaveAttribute("data-query", "nuvali|normal|all|20000");
    expect((await kindsOf()).length).toBeGreaterThan(0);
  });

  test("bad URL params fall back to safe defaults instead of erroring", async ({ page }) => {
    await page.goto("/map?dest=atlantis&traffic=warp&kind=castle&budget=-5");
    await expect(page.getByTestId("commute-map")).toHaveAttribute("data-zones", "nuvali-normal");
    await expect(page.getByTestId("results")).toHaveAttribute("data-results", "nuvali-normal");
    await expect(page.getByTestId("error-note")).toHaveCount(0);
    await expect(page.getByTestId("listing-card").first()).toBeVisible();

    await page.goto("/map");
    await expect(page.getByTestId("results")).toHaveAttribute("data-results", "nuvali-normal");
  });

  test("tapping a map pin highlights its listing card", async ({ page }) => {
    await page.goto("/map?dest=nuvali&traffic=normal&kind=all&budget=20000");
    await expect(page.getByTestId("results")).toHaveAttribute("data-results", "nuvali-normal");
    // pick a price pin that is actually inside the visible map
    const mapBox = (await page.getByTestId("commute-map").boundingBox())!;
    const pins = page.locator(".vouch-pin").filter({ hasText: "₱" });
    let clicked = false;
    for (let i = 0; i < (await pins.count()) && !clicked; i++) {
      const b = await pins.nth(i).locator("span").boundingBox();
      if (b && b.y > mapBox.y + 20 && b.y + b.height < mapBox.y + mapBox.height - 40 && b.x > mapBox.x && b.x + b.width < mapBox.x + mapBox.width) {
        await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
        clicked = true;
      }
    }
    expect(clicked).toBe(true);
    await expect(page.locator('[data-testid="listing-card"][data-selected="true"]')).toHaveCount(1);
  });

  test("detail page: unknown and malformed ids, no-Messenger listing, back link keeps context", async ({ page }) => {
    await page.goto("/listing/00000000-0000-0000-0000-000000000000");
    await expect(page.getByText("This place isn't available anymore")).toBeVisible();
    await page.goto("/listing/not-a-uuid");
    await expect(page.getByText("This place isn't available anymore")).toBeVisible();
    await expect(page.getByTestId("error-note")).toHaveCount(0);

    // Seeded bedspaces have a phone but no Messenger
    await page.goto("/map?dest=uplb&traffic=heavy&kind=bedspace&budget=20000");
    await page.getByTestId("listing-link").first().click();
    await expect(page).toHaveURL(/dest=uplb&traffic=heavy/);
    await expect(page.getByText(/To UPLB \/ Los Baños · Heavy Traffic/)).toBeVisible();
    await page.getByTestId("show-contact").click();
    await verifyEmailInline(page.getByTestId("verify-to-contact"));
    await expect(page.getByTestId("contact-call")).toBeVisible();
    await expect(page.getByTestId("contact-messenger")).toHaveCount(0);

    await page.getByRole("link", { name: "Back to map" }).click();
    await expect(page).toHaveURL(/\/map\?dest=uplb&traffic=heavy/);
  });

  test("detail page: a failed load says so and Try again recovers", async ({ page }) => {
    await page.goto("/map?dest=nuvali&traffic=normal&kind=all&budget=20000");
    const href = await page.getByTestId("listing-link").first().getAttribute("href");
    let fail = true;
    await page.route("**/rpc/get_listing", (route) => (fail ? route.abort() : route.continue()));
    await page.goto(href!);
    await expect(page.getByTestId("detail-load-error")).toBeVisible();
    await expect(page.getByTestId("error-note")).toContainText("VOUCH-DETAIL-001");
    await expect(page.getByText("This place isn't available anymore")).toHaveCount(0);
    fail = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByTestId("listing-detail")).toBeVisible();
  });

  test("browser back/forward between map and detail keeps the map working (preserved route state)", async ({
    page,
  }) => {
    await page.goto("/map?dest=tagaytay&traffic=traffic&kind=all&budget=20000");
    const map = page.getByTestId("commute-map");
    await expect(map).toHaveAttribute("data-zones", "tagaytay-traffic");
    await page.getByTestId("listing-link").first().click();
    await expect(page.getByTestId("listing-detail")).toBeVisible();

    await page.goBack();
    await expect(map).toHaveAttribute("data-zones", "tagaytay-traffic");
    await expect(map.locator("path.zone-orange")).toHaveCount(1);
    await expect(map.locator(".vouch-pin span").filter({ hasText: "₱" }).first()).toBeVisible();
    await page.getByTestId("traffic-heavy").click();
    await expect(map).toHaveAttribute("data-zones", "tagaytay-heavy");

    await page.goForward();
    await expect(page.getByTestId("listing-detail")).toBeVisible();
    await page.goBack();
    await expect(map.locator("path.zone-green")).toHaveCount(1);
  });

  test("My Rooms: slots to 0 shows full, + disabled at max, hide/show removes from map and detail", async ({
    page,
    browser,
  }) => {
    const { id } = await createBedspaceListing(page, { barangay: "Crossing", total: 2, available: 1 });
    const room = page.locator(`[data-testid="my-room"][data-listing-id="${id}"]`);
    const minus = room.getByTestId("slot-minus");
    const plus = room.getByTestId("slot-plus");

    await plus.click();
    await expect(room.getByTestId("slot-count")).toHaveText("2");
    await expect(plus).toBeDisabled();
    await minus.click();
    await minus.click();
    await expect(room.getByTestId("slot-count")).toHaveText("0");
    await expect(room.getByTestId("slots-label")).toHaveText("0 of 2 beds open");
    await expect(minus).toBeDisabled();

    // persisted (reload), and tenants see it as full
    await expect(minus).toBeDisabled();
    await page.waitForLoadState("networkidle");
    await page.reload();
    await expect(room.getByTestId("slot-count")).toHaveText("0");
    const tenant = await (await browser.newContext()).newPage();
    await tenant.goto(`/listing/${id}`);
    await expect(tenant.getByTestId("slots-label")).toHaveText("0 of 2 beds open");
    await expect(tenant.getByTestId("show-contact")).toHaveText(/full now/);

    // Hide → gone from map + detail (wait for the save itself, not just the optimistic UI)
    const hidden = page.waitForResponse((r) => r.url().includes("/rest/v1/listings") && r.request().method() === "PATCH");
    await room.getByRole("button", { name: "Hide listing" }).click();
    await expect(room.getByText("Hidden")).toBeVisible();
    expect((await hidden).ok()).toBe(true);
    await tenant.reload();
    await expect(tenant.getByText("This place isn't available anymore")).toBeVisible();
    await expect(tenant.getByTestId("detail-load-error")).toHaveCount(0);
    await tenant.goto("/map?dest=nuvali&traffic=normal&kind=all&budget=20000");
    await expect(tenant.getByTestId("results")).toHaveAttribute("data-results", "nuvali-normal");
    await expect(tenant.locator(`[data-listing-id="${id}"]`)).toHaveCount(0);

    // Owner can still open their hidden listing, and Back shows fresh state (no stale cached data)
    await page.goto(`/listing/${id}`);
    await expect(page.getByTestId("listing-detail")).toBeVisible();
    await page.goBack();
    await expect(room.getByText("Hidden")).toBeVisible();

    // Show again → back on the map
    const shown = page.waitForResponse((r) => r.url().includes("/rest/v1/listings") && r.request().method() === "PATCH");
    await room.getByRole("button", { name: "Show listing" }).click();
    await expect(room.getByText("Hidden")).toHaveCount(0);
    expect((await shown).ok()).toBe(true);
    await tenant.reload();
    await expect(tenant.locator(`[data-listing-id="${id}"]`)).toHaveCount(1);
  });
});
