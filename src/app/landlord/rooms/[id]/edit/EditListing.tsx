"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { EmailOtpForm } from "@/components/EmailOtpForm";
import {
  ContactFields,
  LocationField,
  MIN_PHOTOS,
  PhotoGrid,
  PricingFields,
  RulesFields,
  fromBedPrices,
  headlinePrice,
  pricingProblem,
  toBedPrices,
  type BedPriceRow,
  type Rules,
  type Spot,
} from "@/components/ListingFields";
import { Stepper } from "@/components/Stepper";
import { ErrorNote, PrimaryButton } from "@/components/ui";
import { normalizeMessenger, normalizePhone } from "@/lib/contact";
import { resizeImage } from "@/lib/images";
import { getSupabase, photoUrl } from "@/lib/supabase/client";
import {
  KIND_LABEL,
  describeError,
  nearestBarangay,
  type BedPrice,
  type GenderRule,
  type ListingKind,
  type Utilities,
} from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Photo = { saved: string } | { file: File; preview: string };

type Form = Rules & {
  price: string;
  bedPrices: BedPriceRow[];
  spot: Spot;
  total: number;
  available: number;
  phone: string;
  messenger: string;
};

type Loaded = {
  title: string;
  kind: ListingKind;
  photos: string[];
  flagged: boolean;
  barangay: string | null;
  lat: number;
  lng: number;
};

const sameSpot = (a: Spot, b: { lat: number; lng: number }) =>
  Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lng - b.lng) < 1e-7;

export default function EditListing() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [state, setState] = useState<"loading" | "signed-out" | "missing" | "load-error" | "ready">("loading");
  const [listing, setListing] = useState<Loaded | null>(null);
  const [f, setF] = useState<Form | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [movingPin, setMovingPin] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const set = (p: Partial<Form>) => {
    setF((cur) => (cur ? { ...cur, ...p } : cur));
    setDirty(true);
  };

  // Only the newest load may fill the form: a slower, older response must never
  // overwrite what the landlord has typed since (seen with React's double effect run).
  const loadSeq = useRef(0);
  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    const stale = () => seq !== loadSeq.current;
    setError(null);
    if (!UUID.test(id)) return setState("missing");
    const sb = getSupabase();
    const { data: auth } = await sb.auth.getUser();
    if (stale()) return;
    if (!auth.user) return setState("signed-out");
    const [{ data: row, error: rowErr }, { data: contact, error: contactErr }, { data: geo, error: geoErr }] = await Promise.all([
      sb
        .from("listings")
        .select(
          "title,kind,barangay,price_monthly,bed_prices,utilities,amenities,curfew_time,gender_only,move_in_terms,total_slots,available_slots,photos,flagged",
        )
        .eq("id", id)
        .eq("owner_id", auth.user.id)
        .maybeSingle(),
      sb.from("listing_contacts").select("phone,messenger").eq("listing_id", id).maybeSingle(),
      // lat/lng come from the RPC: the table stores a PostGIS point.
      sb.rpc("get_listing", { p_id: id }),
    ]);
    if (stale()) return;
    if (rowErr || contactErr || geoErr) {
      setError(describeError("VOUCH-EDIT-001", rowErr ?? contactErr ?? geoErr));
      return setState("load-error");
    }
    const point = ((geo as { lat: number; lng: number }[] | null) ?? [])[0];
    if (!row || !point) return setState("missing");
    setListing({
      title: row.title,
      kind: row.kind,
      photos: row.photos,
      flagged: row.flagged,
      barangay: row.barangay,
      lat: point.lat,
      lng: point.lng,
    });
    setMovingPin(false);
    setConfirmDelete(false);
    setF({
      price: String(row.price_monthly),
      bedPrices: fromBedPrices(row.bed_prices as BedPrice[]),
      spot: { lat: point.lat, lng: point.lng, barangay: row.barangay },
      utilities: row.utilities as Utilities,
      amenities: row.amenities,
      curfew: row.curfew_time ? String(row.curfew_time).slice(0, 5) : null,
      gender: row.gender_only as GenderRule,
      moveIn: row.move_in_terms,
      total: row.total_slots,
      available: row.available_slots,
      phone: contact?.phone ?? "",
      messenger: contact?.messenger ?? "",
    });
    setPhotos(row.photos.map((p: string) => ({ saved: p })));
    setDirty(false);
    setState("ready");
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- (re)load from the database whenever this page is shown
    load();
  }, [load]);

  if (state === "loading") return <div className="mx-auto mt-24 h-6 w-40 animate-pulse rounded bg-line" />;

  const header = (
    <div className="flex items-center justify-between">
      <Link href="/landlord/rooms" className="text-sm font-bold text-brand-dark" data-testid="back-to-rooms">
        ← My Rooms
      </Link>
    </div>
  );

  if (state === "signed-out") {
    return (
      <main className="mx-auto w-full max-w-md px-5 pt-6">
        {header}
        <h1 className="mt-8 text-[26px] font-extrabold tracking-tight">Sign in to edit</h1>
        <p className="mb-6 mt-2 text-muted">Use the email you verified when you posted.</p>
        <EmailOtpForm onVerified={load} nextPath={`/landlord/rooms/${id}/edit`} />
      </main>
    );
  }

  if (state === "missing" || state === "load-error" || !f || !listing) {
    return (
      <main className="mx-auto w-full max-w-md px-5 pt-6">
        {header}
        {state === "load-error" ? (
          <div className="mt-10 text-center" data-testid="edit-load-error">
            <p className="text-lg font-bold">Couldn&apos;t load this listing</p>
            <ErrorNote message={error} />
            <button className="mt-4 font-bold text-brand-dark" onClick={() => load()}>
              Try again
            </button>
          </div>
        ) : (
          <div className="mt-10 text-center" data-testid="edit-missing">
            <p className="text-lg font-bold">This listing isn&apos;t yours to edit</p>
            <p className="mt-1 text-sm text-muted">It may have been deleted, or it belongs to another account.</p>
          </div>
        )}
      </main>
    );
  }

  const phone = normalizePhone(f.phone);
  const messenger = normalizeMessenger(f.messenger);
  const problem = pricingProblem(f.price, f.bedPrices) ?? (photos.length < MIN_PHOTOS
      ? `Keep at least ${MIN_PHOTOS} photos`
      : !phone
        ? "Add a valid mobile number"
        : messenger === null
          ? "Fix the Messenger username"
          : null);
  const unitLabel = listing.kind === "bedspace" ? "beds" : "units";

  async function save() {
    if (!f || !listing || problem || !phone || messenger === null) return;
    setSaving(true);
    setError(null);
    const sb = getSupabase();
    const uploaded: string[] = [];
    try {
      const { data: auth } = await sb.auth.getUser();
      if (!auth.user) throw Object.assign(new Error("Your session ended. Sign in again."), { vouchCode: "VOUCH-EDIT-002" });

      const paths: string[] = [];
      for (const [i, p] of photos.entries()) {
        if ("saved" in p) {
          paths.push(p.saved);
          continue;
        }
        const blob = await resizeImage(p.file);
        const path = `${auth.user.id}/${id}/${i + 1}-${Date.now()}.jpg`;
        const { error: upErr } = await sb.storage.from("listing-photos").upload(path, blob, { contentType: "image/jpeg" });
        if (upErr) throw Object.assign(upErr, { vouchCode: "VOUCH-EDIT-003" });
        uploaded.push(path);
        paths.push(path);
      }

      // Moving the pin updates the point, the barangay and (if it was auto-named) the title.
      const moved = !sameSpot(f.spot, listing);
      const barangay = f.spot.barangay ?? nearestBarangay(f.spot.lat, f.spot.lng);
      const autoTitle = listing.title === `${KIND_LABEL[listing.kind]} in ${listing.barangay}`;
      const place = moved
        ? {
            location: `SRID=4326;POINT(${f.spot.lng} ${f.spot.lat})`,
            barangay,
            ...(autoTitle ? { title: `${KIND_LABEL[listing.kind]} in ${barangay}` } : {}),
          }
        : {};

      const { data: updated, error: updErr } = await sb
        .from("listings")
        .update({
          ...place,
          price_monthly: headlinePrice(f.price, f.bedPrices),
          bed_prices: listing.kind === "bedspace" ? toBedPrices(f.bedPrices) : [],
          utilities: f.utilities,
          amenities: f.amenities,
          curfew_time: f.curfew,
          gender_only: f.gender,
          move_in_terms: f.moveIn,
          total_slots: f.total,
          available_slots: Math.min(f.available, f.total),
          photos: paths,
        })
        .eq("id", id)
        .select("id");
      if (updErr) throw Object.assign(updErr, { vouchCode: "VOUCH-EDIT-004" });
      // RLS turns an update of someone else's row into "0 rows", not an error.
      if (!updated?.length) throw Object.assign(new Error("Listing not found for this account"), { vouchCode: "VOUCH-EDIT-005" });

      const { error: contactErr } = await sb
        .from("listing_contacts")
        .upsert(
          { listing_id: id, phone, messenger: messenger || null, updated_at: new Date().toISOString() },
          { onConflict: "listing_id" },
        );
      if (contactErr) throw Object.assign(contactErr, { vouchCode: "VOUCH-EDIT-006" });

      // Old photo files are removed only after the listing stops pointing at them.
      const removed = listing.photos.filter((p) => !paths.includes(p));
      if (removed.length) {
        // Storage reports success even when RLS lets it delete nothing, so compare counts too.
        const { data: gone, error: rmErr } = await sb.storage.from("listing-photos").remove(removed);
        if (rmErr || (gone?.length ?? 0) < removed.length)
          console.error("[VOUCH-EDIT-007] old photos not removed", { requested: removed, deleted: gone, error: rmErr });
      }

      photos.forEach((p) => "preview" in p && URL.revokeObjectURL(p.preview));
      setDirty(false);
      setSaving(false);
      router.push(`/landlord/rooms?saved=${id}`);
    } catch (err) {
      if (uploaded.length) {
        const { error: cleanupErr } = await sb.storage.from("listing-photos").remove(uploaded);
        if (cleanupErr) console.error("[VOUCH-EDIT-008] orphaned uploads not removed", cleanupErr);
      }
      const code = (err as { vouchCode?: string }).vouchCode ?? "VOUCH-EDIT-000";
      setError(describeError(code, err));
      setSaving(false);
    }
  }

  async function deleteListing() {
    if (!listing) return;
    setDeleting(true);
    setError(null);
    const sb = getSupabase();
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) {
      setDeleting(false);
      return setError(describeError("VOUCH-EDIT-002", new Error("Your session ended. Sign in again.")));
    }
    const { data: gone, error: delErr } = await sb.from("listings").delete().eq("id", id).select("id");
    if (delErr || !gone?.length) {
      setDeleting(false);
      setConfirmDelete(false);
      // RLS refuses (0 rows) when the listing is under review, or isn't ours.
      return setError(
        delErr
          ? describeError("VOUCH-EDIT-010", delErr)
          : `This listing couldn't be deleted${listing.flagged ? " while it's under review" : ""}. Email philippinesvouch@gmail.com if you need help. (VOUCH-EDIT-011)`,
      );
    }
    // Listing is gone; now clear its photo folder (best effort, logged if anything is left).
    const folder = `${auth.user.id}/${id}`;
    const { data: files, error: listErr } = await sb.storage.from("listing-photos").list(folder);
    const paths = [...new Set([...listing.photos, ...(files ?? []).map((f) => `${folder}/${f.name}`)])];
    if (paths.length) {
      const { data: removed, error: rmErr } = await sb.storage.from("listing-photos").remove(paths);
      if (listErr || rmErr || (removed?.length ?? 0) < paths.length)
        console.error("[VOUCH-EDIT-012] photos left after delete", { paths, removed, listErr, rmErr });
    }
    photos.forEach((p) => "preview" in p && URL.revokeObjectURL(p.preview));
    setDeleting(false);
    router.push("/landlord/rooms?deleted=1");
  }

  return (
    <main className="mx-auto w-full max-w-md px-5 pb-32 pt-6">
      {header}
      <h1 className="mt-6 text-[26px] font-extrabold tracking-tight">Edit listing</h1>
      <p className="text-sm text-muted">
        {listing.title} · {KIND_LABEL[listing.kind]}
      </p>

      <section className="mt-6">
        <p className="text-sm font-bold">Location</p>
        <div className="mt-2 flex items-center justify-between rounded-2xl bg-card p-3 shadow-[0_1px_3px_rgb(0_0_0/0.08)]">
          <span className="font-semibold" data-testid="location-label">
            📍 {f.spot.barangay ?? nearestBarangay(f.spot.lat, f.spot.lng)}, Calamba
          </span>
          <button type="button" className="text-sm font-bold text-brand-dark" data-testid="move-pin" onClick={() => setMovingPin((m) => !m)}>
            {movingPin ? "Done" : "Move pin"}
          </button>
        </div>
        {movingPin && (
          <div className="mt-3">
            <LocationField value={f.spot} onChange={(spot) => set({ spot })} heightClass="h-64" />
          </div>
        )}
      </section>

      <section className="mt-6">
        <PricingFields price={f.price} rows={f.bedPrices} bedspace={listing.kind === "bedspace"} onChange={set} />
      </section>

      <section className="mt-6 flex flex-col gap-3">
        <Stepper
          label={`Total ${unitLabel}`}
          testId="total-slots"
          value={f.total}
          min={1}
          max={50}
          onChange={(n) => set({ total: n, available: Math.min(f.available, n) })}
        />
        <Stepper
          label="Available now"
          testId="available-slots"
          value={f.available}
          min={0}
          max={f.total}
          onChange={(n) => set({ available: n })}
        />
      </section>

      <RulesFields value={f} onChange={set} />

      <section className="mt-8">
        <p className="mb-2 text-sm font-bold">Photos</p>
        <PhotoGrid
          items={photos.map((p) => ("saved" in p ? { key: p.saved, src: photoUrl(p.saved) } : { key: p.preview, src: p.preview }))}
          onRemove={(i) => {
            setPhotos((ps) => ps.filter((_, j) => j !== i));
            setDirty(true);
          }}
          onAdd={(files) => {
            setPhotos((ps) => [...ps, ...files.map((file) => ({ file, preview: URL.createObjectURL(file) }))]);
            setDirty(true);
          }}
        />
      </section>

      <section className="mt-8">
        <ContactFields phone={f.phone} messenger={f.messenger} onChange={set} />
      </section>

      <section className="mt-10 border-t border-line pt-6" data-testid="delete-section">
        {listing.flagged ? (
          <p className="text-sm text-muted">
            Listings under review can&apos;t be deleted. Questions? Email{" "}
            <a className="font-bold" href="mailto:philippinesvouch@gmail.com">
              philippinesvouch@gmail.com
            </a>
            .
          </p>
        ) : confirmDelete ? (
          <div className="rounded-2xl bg-red-50 p-4" data-testid="confirm-delete">
            <p className="font-bold text-red-800">Delete this listing for good?</p>
            <p className="mt-1 text-sm text-red-800">Photos, contact details and view counts are removed. This can&apos;t be undone.</p>
            <div className="mt-3 flex gap-3">
              <button
                type="button"
                className="tap flex-1 rounded-2xl bg-red-600 py-3 font-bold text-white disabled:opacity-50"
                data-testid="delete-confirm"
                disabled={deleting}
                onClick={deleteListing}
              >
                {deleting ? "Deleting…" : "Delete"}
              </button>
              <button
                type="button"
                className="tap flex-1 rounded-2xl bg-card py-3 font-bold"
                data-testid="delete-cancel"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
              >
                Keep it
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="text-sm font-bold text-red-600" data-testid="delete-listing" onClick={() => setConfirmDelete(true)}>
            Delete listing
          </button>
        )}
      </section>

      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-surface/95 px-5 pb-6 pt-3 backdrop-blur">
        <div className="mx-auto max-w-md">
          <ErrorNote message={error} />
          {problem && dirty && (
            <p className="mb-2 text-center text-sm text-muted" data-testid="save-blocked">
              {problem}
            </p>
          )}
          <PrimaryButton testId="save-listing" disabled={!dirty || !!problem || saving} onClick={save}>
            {saving ? "Saving…" : dirty ? "Save changes" : "No changes"}
          </PrimaryButton>
        </div>
      </div>
    </main>
  );
}
