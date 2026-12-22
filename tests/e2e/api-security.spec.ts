import { expect, test } from "./fixtures";
import { anonClient, apiCreateListing, signedInClient } from "./api";

// Row-level security and DB constraints, exercised directly (bypassing the UI) as an attacker would.
test.describe("API security & data integrity", () => {
  test("anonymous users cannot create, edit or delete listings", async () => {
    const anon = anonClient();

    const rpc = await anon.rpc("create_listing", {
      p_title: "spam", p_kind: "bedspace", p_barangay: "Real", p_lat: 14.2, p_lng: 121.1,
      p_price_monthly: 3000, p_utilities: "all_in", p_amenities: [], p_curfew_time: null,
      p_gender_only: "any", p_move_in_terms: "", p_total_slots: 1, p_available_slots: 1, p_phone: "09171112222",
    });
    expect(rpc.error).not.toBeNull();

    const insert = await anon.from("listings").insert({
      title: "spam", kind: "bedspace", location: "SRID=4326;POINT(121.1 14.2)", price_monthly: 3000,
      total_slots: 1, available_slots: 1,
    });
    expect(insert.error).not.toBeNull();

    // Updates/deletes on seeded listings silently match nothing under RLS
    const { data: seeded } = await anon.from("listings").select("id,available_slots").limit(1).single();
    const upd = await anon.from("listings").update({ available_slots: 0 }).eq("id", seeded!.id).select();
    expect(upd.data ?? []).toHaveLength(0);
    const del = await anon.from("listings").delete().eq("id", seeded!.id).select();
    expect(del.data ?? []).toHaveLength(0);
    const { data: after } = await anon.from("listings").select("available_slots").eq("id", seeded!.id).single();
    expect(after!.available_slots).toBe(seeded!.available_slots);
  });

  test("a landlord cannot edit another landlord's listing or contact", async () => {
    const a = await signedInClient("owner-a");
    const b = await signedInClient("owner-b");
    const id = await apiCreateListing(a.sb);

    const upd = await b.sb.from("listings").update({ price_monthly: 999999, available_slots: 0 }).eq("id", id).select();
    expect(upd.data ?? []).toHaveLength(0);

    const steal = await b.sb.from("listings").update({ owner_id: b.userId }).eq("id", id).select();
    expect(steal.data ?? []).toHaveLength(0);

    const contact = await b.sb.from("listing_contacts").update({ phone: "09999999999" }).eq("listing_id", id).select();
    expect(contact.data ?? []).toHaveLength(0);
    const readContact = await b.sb.from("listing_contacts").select("phone").eq("listing_id", id);
    expect(readContact.data ?? []).toHaveLength(0);

    const { data: still } = await a.sb.from("listings").select("price_monthly,available_slots,owner_id").eq("id", id).single();
    expect(still).toEqual({ price_monthly: 3000, available_slots: 2, owner_id: a.userId });

    // Owner cannot hand their listing to someone else either
    const give = await a.sb.from("listings").update({ owner_id: b.userId }).eq("id", id).select();
    expect(give.error).not.toBeNull();
  });

  test("DB constraints reject impossible slot counts and bad contact data", async () => {
    const { sb } = await signedInClient("constraints");
    const id = await apiCreateListing(sb);

    const over = await sb.from("listings").update({ available_slots: 5 }).eq("id", id);
    expect(over.error?.message).toMatch(/available_lte_total/);
    const negative = await sb.from("listings").update({ available_slots: -1 }).eq("id", id);
    expect(negative.error).not.toBeNull();
    const badAmenity = await sb.from("listings").update({ amenities: ["pool"] }).eq("id", id);
    expect(badAmenity.error?.message).toMatch(/amenities_known/);
    const cheap = await sb.from("listings").update({ price_monthly: 10 }).eq("id", id);
    expect(cheap.error).not.toBeNull();

    await expect(apiCreateListing(sb, { p_phone: "12345" })).rejects.toMatchObject({ message: /phone/ });
    await expect(apiCreateListing(sb, { p_messenger: "<script>" })).rejects.toMatchObject({ message: /messenger/ });
    await expect(apiCreateListing(sb, { p_available_slots: 9 })).rejects.toMatchObject({ message: /available_lte_total/ });
  });

  test("verified badge is server-controlled and cannot be forged off/on by the client", async () => {
    const { sb } = await signedInClient("verified");
    const id = await apiCreateListing(sb);
    await sb.from("listings").update({ verified: false }).eq("id", id);
    const { data } = await sb.from("listings").select("verified").eq("id", id).single();
    expect(data!.verified).toBe(true); // trigger recomputes from the confirmed email
  });

  test("contacts are hidden from bulk reads and unavailable for hidden listings", async () => {
    const { sb } = await signedInClient("hidden");
    const id = await apiCreateListing(sb);
    const anon = anonClient();

    const bulk = await anon.from("listing_contacts").select("phone");
    expect(bulk.data ?? []).toHaveLength(0);
    const reveals = await anon.from("contact_reveals").select("*");
    expect(reveals.data ?? []).toHaveLength(0);

    // Anonymous visitors must verify first; a signed-in tenant can reveal
    const anonReveal = await anon.rpc("get_listing_contact", { p_listing_id: id });
    expect(anonReveal.error).not.toBeNull();
    const tenant = await signedInClient("hidden-tenant");
    const visible = await tenant.sb.rpc("get_listing_contact", { p_listing_id: id });
    expect(visible.data).toEqual([{ phone: "09171112222", messenger: null }]);

    await sb.from("listings").update({ is_active: false }).eq("id", id);
    const hidden = await tenant.sb.rpc("get_listing_contact", { p_listing_id: id });
    expect(hidden.error?.message).toMatch(/VOUCH_LISTING_NOT_FOUND/);
    const detail = await anon.rpc("get_listing", { p_id: id });
    expect(detail.data).toEqual([]);
    const search = await anon.rpc("search_listings", { p_destination: "nuvali" });
    expect((search.data as { id: string }[]).some((l) => l.id === id)).toBe(false);
  });

  test("photos can only be uploaded into the uploader's own folder", async () => {
    const a = await signedInClient("photo-a");
    const b = await signedInClient("photo-b");
    const png = new Blob([Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0))], { type: "image/png" });

    const own = await a.sb.storage.from("listing-photos").upload(`${a.userId}/x/1.png`, png, { contentType: "image/png" });
    expect(own.error).toBeNull();
    const foreign = await b.sb.storage.from("listing-photos").upload(`${a.userId}/x/evil.png`, png, { contentType: "image/png" });
    expect(foreign.error).not.toBeNull();
    const anon = await anonClient().storage.from("listing-photos").upload(`anon/x.png`, png, { contentType: "image/png" });
    expect(anon.error).not.toBeNull();
    const wrongType = await a.sb.storage
      .from("listing-photos")
      .upload(`${a.userId}/x/doc.html`, new Blob(["<h1>x</h1>"], { type: "text/html" }), { contentType: "text/html" });
    expect(wrongType.error).not.toBeNull();
  });
});
