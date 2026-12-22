import { anonClient, apiCreateListing, flagListing, makeAdmin, signedInClient } from "./api";
import { expect, test } from "./fixtures";
import { verifyEmailInline } from "./helpers";

const visibleToPublic = async (id: string) =>
  (((await anonClient().rpc("get_listing", { p_id: id })).data as unknown[]) ?? []).length === 1;

test("admin reviews a reported listing: restore, re-report, hide now, then confirm", async ({ page }) => {
  const owner = await signedInClient("adm-owner");
  const id = await apiCreateListing(owner.sb, { p_title: "Admin review bedspace" });
  await flagListing(id);
  expect(await visibleToPublic(id)).toBe(false);

  const admin = await signedInClient("admin");
  await makeAdmin(admin.userId);
  await page.goto("/admin");
  await verifyEmailInline(page, "admin", admin.email);

  const row = page.locator(`[data-testid="admin-row"][data-listing-id="${id}"]`);
  await expect(row.getByTestId("open-reports")).toHaveText("3 open reports");
  await expect(row.getByTestId("row-hidden")).toBeVisible();
  await expect(row.getByTestId("admin-report")).toHaveCount(3);
  await expect(row).toContainText("Asked for a reservation fee");
  await expect(row).toContainText(owner.email);
  await expect(row).toContainText("0917 111 2222");
  await expect(row.getByTestId("admin-hide")).toHaveCount(0); // already hidden

  // 1. Reports were wrong → restore
  await row.getByTestId("admin-restore").click();
  await expect(page.getByTestId("admin-done")).toContainText("Restored");
  await expect(row).toHaveCount(0);
  expect(await visibleToPublic(id)).toBe(true);

  // 2. One new report doesn't re-hide it (old, dismissed reports no longer count)
  const tenant = await signedInClient("adm-r4");
  await tenant.sb.from("listing_reports").insert({ listing_id: id, reason: "fake_photos", details: "Same photos as another listing" });
  expect(await visibleToPublic(id)).toBe(true);
  await page.reload();
  await expect(row.getByTestId("open-reports")).toHaveText("1 open report");
  await expect(row).toContainText("Same photos as another listing");

  // 3. Admin hides it right away
  await row.getByTestId("admin-hide").click();
  await expect(row.getByTestId("row-hidden")).toBeVisible();
  expect(await visibleToPublic(id)).toBe(false);

  // 4. Confirmed: stays hidden and inactive, reports closed, owner can't undo or delete it
  await row.getByTestId("admin-confirm").click();
  await expect(page.getByTestId("admin-done")).toContainText("kept hidden");
  await expect(row).toHaveCount(0);
  await owner.sb.from("listings").update({ flagged: false, is_active: true }).eq("id", id);
  const { data: after } = await owner.sb.from("listings").select("flagged").eq("id", id).single();
  expect(after!.flagged).toBe(true);
  expect((await owner.sb.from("listings").delete().eq("id", id).select("id")).data ?? []).toHaveLength(0);
  expect(await visibleToPublic(id)).toBe(false);
});

test("non-admins are refused, in the UI and the API, and can't make themselves admin", async ({ page }) => {
  const user = await signedInClient("not-admin");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Admin sign in" })).toBeVisible();
  await verifyEmailInline(page, "not-admin", user.email);
  await expect(page.getByTestId("admin-denied")).toBeVisible();

  // user_metadata is user-editable; it must not grant anything
  await user.sb.auth.updateUser({ data: { role: "admin" } });
  await user.sb.auth.refreshSession();
  const list = await user.sb.rpc("admin_list_reports");
  expect(list.error?.message).toContain("VOUCH_ADMIN_ONLY");
  const other = await signedInClient("adm-victim");
  const target = await apiCreateListing(other.sb);
  const act = await user.sb.rpc("admin_resolve_listing", { p_listing_id: target, p_action: "hide" });
  expect(act.error?.message).toContain("VOUCH_ADMIN_ONLY");
  expect(await visibleToPublic(target)).toBe(true);

  const anon = anonClient();
  expect((await anon.rpc("admin_list_reports")).error).not.toBeNull();
  expect((await anon.rpc("admin_resolve_listing", { p_listing_id: target, p_action: "hide" })).error).not.toBeNull();

  // Report resolution columns can't be written by reporters either
  const reporter = await signedInClient("adm-rep");
  await reporter.sb.from("listing_reports").insert({ listing_id: target, reason: "other" });
  const sneaky = await reporter.sb.from("listing_reports").update({ resolution: "dismissed", resolved_at: new Date().toISOString() }).eq("listing_id", target).select("id");
  expect(sneaky.data ?? []).toHaveLength(0);
});

test("admin API rejects unknown actions and missing listings", async () => {
  const admin = await signedInClient("admin-api");
  await makeAdmin(admin.userId);
  const bad = await admin.sb.rpc("admin_resolve_listing", { p_listing_id: crypto.randomUUID(), p_action: "restore" });
  expect(bad.error?.message).toContain("VOUCH_LISTING_NOT_FOUND");
  const owner = await signedInClient("adm-own2");
  const id = await apiCreateListing(owner.sb);
  const weird = await admin.sb.rpc("admin_resolve_listing", { p_listing_id: id, p_action: "delete-everything" });
  expect(weird.error?.message).toContain("VOUCH_BAD_ACTION");
});
