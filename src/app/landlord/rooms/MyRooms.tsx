"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { EmailOtpForm } from "@/components/EmailOtpForm";
import { ErrorNote, VerifiedBadge } from "@/components/ui";
import { getSupabase, photoUrl } from "@/lib/supabase/client";
import { KIND_LABEL, describeError, priceFrom, slotsLabel, type BedPrice, type ListingKind } from "@/lib/types";

type Room = {
  id: string;
  title: string;
  kind: ListingKind;
  barangay: string | null;
  price_monthly: number;
  bed_prices: BedPrice[];
  total_slots: number;
  available_slots: number;
  verified: boolean;
  is_active: boolean;
  flagged: boolean;
  photos: string[];
};

export default function MyRooms() {
  const params = useSearchParams();
  const newId = params.get("new");
  const savedId = params.get("saved");
  const deleted = params.get("deleted") === "1";
  const [state, setState] = useState<"loading" | "signed-out" | "ready">("loading");
  const [email, setEmail] = useState<string | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [views, setViews] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = getSupabase();
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) {
      setState("signed-out");
      return;
    }
    setEmail(auth.user.email ?? null);
    const { data, error } = await sb
      .from("listings")
      .select("id,title,kind,barangay,price_monthly,bed_prices,total_slots,available_slots,verified,is_active,flagged,photos")
      .eq("owner_id", auth.user.id)
      .order("created_at", { ascending: false });
    if (error) setError(describeError("VOUCH-ROOMS-001", error));
    const list = (data ?? []) as Room[];
    setRooms(list);
    if (list.length) {
      const { data: reveals, error: revErr } = await sb
        .from("contact_reveals")
        .select("listing_id")
        .in("listing_id", list.map((r) => r.id));
      if (revErr) console.error("[VOUCH-ROOMS-003]", revErr);
      const counts: Record<string, number> = {};
      (reveals ?? []).forEach((r: { listing_id: string }) => (counts[r.listing_id] = (counts[r.listing_id] ?? 0) + 1));
      setViews(counts);
    }
    setState("ready");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch on mount
    load();
    // Re-fetch whenever the page is shown again (browser back/forward cache, tab switch),
    // so counts and hidden/visible state are never stale.
    const onShow = (e: PageTransitionEvent) => e.persisted && load();
    const onVisible = () => document.visibilityState === "visible" && load();
    window.addEventListener("pageshow", onShow);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("pageshow", onShow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  async function patch(room: Room, change: Partial<Room>) {
    const prev = rooms;
    setRooms((rs) => rs.map((r) => (r.id === room.id ? { ...r, ...change } : r)));
    setSaving(room.id);
    setError(null);
    const { error } = await getSupabase().from("listings").update(change).eq("id", room.id);
    setSaving(null);
    if (error) {
      setRooms(prev);
      setError(describeError("VOUCH-ROOMS-002", error));
    }
  }

  if (state === "loading") {
    return <div className="mx-auto mt-24 h-6 w-40 animate-pulse rounded bg-line" />;
  }

  if (state === "signed-out") {
    return (
      <main className="mx-auto w-full max-w-md px-5 pt-10">
        <Link href="/" className="text-xl font-extrabold tracking-tight">
          Vouch<span className="text-brand">.</span>
        </Link>
        <h1 className="mt-8 text-[26px] font-extrabold tracking-tight">Sign in to My Rooms</h1>
        <p className="mb-6 mt-2 text-muted">Use the email you verified when you posted.</p>
        <EmailOtpForm onVerified={load} nextPath="/landlord/rooms" />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-md px-5 pb-10 pt-6">
      <div className="flex items-center justify-between">
        <Link href="/" className="text-xl font-extrabold tracking-tight">
          Vouch<span className="text-brand">.</span>
        </Link>
        <button
          className="text-sm font-semibold text-muted"
          onClick={async () => {
            await getSupabase().auth.signOut();
            setRooms([]);
            setState("signed-out");
          }}
        >
          Sign out
        </button>
      </div>

      {newId && (
        <div className="pop-in mt-6 rounded-2xl bg-brand p-5 text-white shadow-[0_4px_0_#16A34A]" data-testid="live-banner">
          <p className="text-2xl font-extrabold">You&apos;re live! 🎉</p>
          <p className="mt-1 text-sm text-white/90">Tenants can now see your place on the Calamba map.</p>
        </div>
      )}

      {savedId && !newId && (
        <div className="pop-in mt-6 rounded-2xl bg-brand-soft p-4 font-bold text-brand-dark" data-testid="saved-banner">
          ✓ Changes saved. Tenants see them right away.
        </div>
      )}

      {deleted && (
        <div className="pop-in mt-6 rounded-2xl bg-card p-4 font-bold" data-testid="deleted-banner">
          Listing deleted.
        </div>
      )}

      <h1 className="mt-6 text-[26px] font-extrabold tracking-tight">My Rooms</h1>
      <p className="text-sm text-muted">{email}</p>
      <ErrorNote message={error} />

      <div className="mt-5 flex flex-col gap-3">
        {rooms.length === 0 && (
          <div className="rounded-2xl bg-card p-6 text-center">
            <p className="font-bold">No listings yet</p>
            <Link href="/landlord/new" className="mt-2 inline-block font-bold text-brand-dark">
              Post your first room →
            </Link>
          </div>
        )}
        {rooms.map((r) => (
          <div
            key={r.id}
            data-testid="my-room"
            data-listing-id={r.id}
            className={`rounded-2xl bg-card p-4 shadow-[0_1px_3px_rgb(0_0_0/0.08)] ${r.is_active ? "" : "opacity-60"}`}
          >
            <div className="flex gap-3">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-brand-soft">
                {r.photos[0] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoUrl(r.photos[0])} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{r.title}</p>
                <p className="text-xs text-muted">
                  {KIND_LABEL[r.kind]} · {priceFrom(r)}/mo
                </p>
                <div className="mt-1 flex items-center gap-2">
                  {r.verified && <VerifiedBadge />}
                  {!r.is_active && <span className="text-xs font-bold text-muted">Hidden</span>}
                  {r.flagged && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800" data-testid="under-review">
                      Under review
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted" data-testid="contact-views">
                  👀 {views[r.id] ?? 0} {(views[r.id] ?? 0) === 1 ? "tenant" : "tenants"} viewed your number
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-2xl bg-surface p-2">
              <button
                aria-label="One less available"
                data-testid="slot-minus"
                disabled={r.available_slots <= 0 || saving === r.id}
                onClick={() => patch(r, { available_slots: r.available_slots - 1 })}
                className="tap grid h-14 w-14 place-items-center rounded-2xl bg-card text-3xl font-black shadow-[0_2px_0_#E5E7EB] disabled:opacity-40"
              >
                −
              </button>
              <div className="text-center">
                <p className="text-3xl font-extrabold" data-testid="slot-count">
                  {r.available_slots}
                </p>
                <p className="text-xs font-semibold text-muted" data-testid="slots-label">
                  {slotsLabel(r)}
                </p>
              </div>
              <button
                aria-label="One more available"
                data-testid="slot-plus"
                disabled={r.available_slots >= r.total_slots || saving === r.id}
                onClick={() => patch(r, { available_slots: r.available_slots + 1 })}
                className="tap grid h-14 w-14 place-items-center rounded-2xl bg-brand text-3xl font-black text-white shadow-[0_2px_0_#16A34A] disabled:opacity-40"
              >
                +
              </button>
            </div>

            <div className="mt-3 flex justify-between text-sm">
              <div className="flex gap-4">
                <Link href={`/listing/${r.id}`} className="font-bold text-brand-dark">
                  View listing
                </Link>
                <Link href={`/landlord/rooms/${r.id}/edit`} className="font-bold text-brand-dark" data-testid="edit-listing">
                  Edit
                </Link>
              </div>
              <button className="font-semibold text-muted" onClick={() => patch(r, { is_active: !r.is_active })}>
                {r.is_active ? "Hide listing" : "Show listing"}
              </button>
            </div>
          </div>
        ))}
      </div>

      <Link
        href="/landlord/new"
        className="tap mt-6 block rounded-2xl border-2 border-dashed border-line py-4 text-center font-bold text-muted"
      >
        + Add another room
      </Link>
    </main>
  );
}
