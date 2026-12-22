"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { EmailOtpForm } from "@/components/EmailOtpForm";
import {
  ContactFields,
  MIN_PHOTOS,
  PhotoGrid,
  PriceInput,
  RulesFields,
  priceIsValid,
  type Rules,
} from "@/components/ListingFields";
import { Stepper } from "@/components/Stepper";
import { ErrorNote, PrimaryButton } from "@/components/ui";
import { normalizeMessenger, normalizePhone } from "@/lib/contact";
import { resizeImage } from "@/lib/images";
import { getSupabase, photoUrl } from "@/lib/supabase/client";
import { KIND_LABEL, describeError, type GenderRule, type ListingKind, type Utilities } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Photo = { saved: string } | { file: File; preview: string };

type Form = Rules & {
  price: string;
  total: number;
  available: number;
  phone: string;
  messenger: string;
};

type Loaded = { title: string; kind: ListingKind; photos: string[] };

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
    const [{ data: row, error: rowErr }, { data: contact, error: contactErr }] = await Promise.all([
      sb
        .from("listings")
        .select("title,kind,price_monthly,utilities,amenities,curfew_time,gender_only,move_in_terms,total_slots,available_slots,photos")
        .eq("id", id)
        .eq("owner_id", auth.user.id)
        .maybeSingle(),
      sb.from("listing_contacts").select("phone,messenger").eq("listing_id", id).maybeSingle(),
    ]);
    if (stale()) return;
    if (rowErr || contactErr) {
      setError(describeError("VOUCH-EDIT-001", rowErr ?? contactErr));
      return setState("load-error");
    }
    if (!row) return setState("missing");
    setListing({ title: row.title, kind: row.kind, photos: row.photos });
    setF({
      price: String(row.price_monthly),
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
  const problem = !priceIsValid(f.price)
    ? "Enter a monthly rent from ₱500 to ₱200,000"
    : photos.length < MIN_PHOTOS
      ? `Keep at least ${MIN_PHOTOS} photos`
      : !phone
        ? "Add a valid mobile number"
        : messenger === null
          ? "Fix the Messenger username"
          : null;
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

      const { data: updated, error: updErr } = await sb
        .from("listings")
        .update({
          price_monthly: Number(f.price),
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

  return (
    <main className="mx-auto w-full max-w-md px-5 pb-32 pt-6">
      {header}
      <h1 className="mt-6 text-[26px] font-extrabold tracking-tight">Edit listing</h1>
      <p className="text-sm text-muted">
        {listing.title} · {KIND_LABEL[listing.kind]}
      </p>

      <section className="mt-6">
        <PriceInput value={f.price} onChange={(price) => set({ price })} perBed={listing.kind === "bedspace"} />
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
