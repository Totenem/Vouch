"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { EmailOtpForm } from "@/components/EmailOtpForm";
import { PinPicker } from "@/components/map";
import { Stepper } from "@/components/Stepper";
import { ChoiceCard, ErrorNote, Pill, PrimaryButton, WizardShell } from "@/components/ui";
import { normalizeMessenger, normalizePhone } from "@/lib/contact";
import { resizeImage } from "@/lib/images";
import { getSupabase } from "@/lib/supabase/client";
import {
  AMENITY_LABEL,
  BARANGAYS,
  CALAMBA_CENTER,
  KIND_LABEL,
  UTILITIES_LABEL,
  describeError,
  type GenderRule,
  type ListingKind,
  type Utilities,
} from "@/lib/types";

const TOTAL_STEPS = 4;
const MIN_PHOTOS = 2;
const MAX_PHOTOS = 4;
const AMENITY_CHOICES = ["wifi", "free_water", "cooking", "visitors", "aircon"];
const MOVE_IN_CHOICES = [
  "1 month advance, 1 month deposit",
  "1 month advance",
  "2 months deposit, 1 month advance",
];

type Draft = {
  lat: number;
  lng: number;
  barangay: string | null;
  kind: ListingKind | null;
  total: number;
  available: number;
  price: string;
  utilities: Utilities;
  amenities: string[];
  curfew: string | null;
  gender: GenderRule;
  moveIn: string;
  phone: string;
  messenger: string;
};

function nearestBarangay(lat: number, lng: number): string {
  let best = BARANGAYS[0];
  let bestD = Infinity;
  for (const b of BARANGAYS) {
    const d = (b.lat - lat) ** 2 + (b.lng - lng) ** 2;
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best.name;
}

const INITIAL_DRAFT: Draft = {
  lat: CALAMBA_CENTER.lat,
  lng: CALAMBA_CENTER.lng,
  barangay: null,
  kind: null,
  total: 4,
  available: 2,
  price: "",
  utilities: "water_included",
  amenities: [],
  curfew: null,
  gender: "any",
  moveIn: MOVE_IN_CHOICES[0],
  phone: "",
  messenger: "",
};

export default function LandlordWizard() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [d, setD] = useState<Draft>(INITIAL_DRAFT);
  const set = (p: Partial<Draft>) => setD((cur) => ({ ...cur, ...p }));
  const [photos, setPhotos] = useState<{ file: File; preview: string }[]>([]);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    getSupabase()
      .auth.getUser()
      .then(({ data }) => setUserEmail(data.user?.email ?? null));
  }, []);

  const onPin = useCallback((p: { lat: number; lng: number }) => setD((cur) => ({ ...cur, ...p, barangay: null })), []);

  const back = step === 1 ? () => router.push("/") : () => setStep((s) => s - 1);
  const price = Number(d.price);
  const priceValid = Number.isInteger(price) && price >= 500 && price <= 200000;
  const phone = normalizePhone(d.phone);
  const messenger = normalizeMessenger(d.messenger);

  async function publish() {
    setPublishing(true);
    setError(null);
    const sb = getSupabase();
    try {
      const { data: auth } = await sb.auth.getUser();
      if (!auth.user) throw new Error("Please verify your email first");
      const barangay = d.barangay ?? nearestBarangay(d.lat, d.lng);
      const { data: listingId, error: createErr } = await sb.rpc("create_listing", {
        p_title: `${KIND_LABEL[d.kind!]} in ${barangay}`,
        p_kind: d.kind,
        p_barangay: barangay,
        p_lat: d.lat,
        p_lng: d.lng,
        p_price_monthly: price,
        p_utilities: d.utilities,
        p_amenities: d.amenities,
        p_curfew_time: d.curfew,
        p_gender_only: d.gender,
        p_move_in_terms: d.moveIn,
        p_total_slots: d.total,
        p_available_slots: d.available,
        p_phone: phone,
        p_messenger: messenger || null,
      });
      if (createErr) throw Object.assign(createErr, { vouchCode: "VOUCH-LST-001" });

      const paths: string[] = [];
      for (const [i, p] of photos.entries()) {
        const blob = await resizeImage(p.file);
        const path = `${auth.user.id}/${listingId}/${i + 1}-${Date.now()}.jpg`;
        const { error: upErr } = await sb.storage
          .from("listing-photos")
          .upload(path, blob, { contentType: "image/jpeg", upsert: false });
        if (upErr) throw Object.assign(upErr, { vouchCode: "VOUCH-LST-002" });
        paths.push(path);
      }
      if (paths.length) {
        const { error: photoErr } = await sb.from("listings").update({ photos: paths }).eq("id", listingId);
        if (photoErr) throw Object.assign(photoErr, { vouchCode: "VOUCH-LST-003" });
      }
      // Next.js keeps this route's state alive after navigating away, so start fresh for the next listing.
      photos.forEach((p) => URL.revokeObjectURL(p.preview));
      setPhotos([]);
      setD(INITIAL_DRAFT);
      setStep(1);
      setPublishing(false);
      router.push(`/landlord/rooms?new=${listingId}`);
    } catch (err) {
      const code = (err as { vouchCode?: string }).vouchCode ?? "VOUCH-LST-000";
      setError(describeError(code, err));
      setPublishing(false);
    }
  }

  // ── Screen 1: pin ────────────────────────────────────────────────
  if (step === 1) {
    return (
      <WizardShell
        step={1}
        total={TOTAL_STEPS}
        onBack={back}
        title="Tap your pin on the Calamba map"
        subtitle="Drag the pin or tap the map. Tenants see distance, not your exact address."
        footer={
          <PrimaryButton testId="next" onClick={() => setStep(2)}>
            Continue
          </PrimaryButton>
        }
      >
        <div className="h-[44dvh] overflow-hidden rounded-2xl border-2 border-line">
          <PinPicker value={{ lat: d.lat, lng: d.lng }} onChange={onPin} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Pill
            active={false}
            onClick={() => {
              if (!navigator.geolocation) return setError("Location isn't available on this device (VOUCH-GEO-001)");
              setLocating(true);
              navigator.geolocation.getCurrentPosition(
                (pos) => {
                  setLocating(false);
                  onPin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                },
                (e) => {
                  setLocating(false);
                  setError(describeError("VOUCH-GEO-002", e));
                },
                { enableHighAccuracy: true, timeout: 8000 },
              );
            }}
          >
            {locating ? "Locating…" : "📍 Use my location"}
          </Pill>
          {BARANGAYS.map((b) => (
            <Pill
              key={b.name}
              active={d.barangay === b.name}
              onClick={() => set({ lat: b.lat, lng: b.lng, barangay: b.name })}
            >
              {b.name}
            </Pill>
          ))}
        </div>
        <ErrorNote message={error} />
      </WizardShell>
    );
  }

  // ── Screen 2: what + slots ───────────────────────────────────────
  if (step === 2) {
    const unitLabel = d.kind === "bedspace" ? "beds" : "units";
    return (
      <WizardShell
        step={2}
        total={TOTAL_STEPS}
        onBack={back}
        title="What are you renting out?"
        footer={
          <PrimaryButton testId="next" disabled={!d.kind} onClick={() => setStep(3)}>
            Continue
          </PrimaryButton>
        }
      >
        <div className="flex flex-col gap-3">
          {(
            [
              ["bedspace", "🛏️", "Bedspace", "Shared room, rent per bed"],
              ["solo_room", "🚪", "Solo Room", "Private room"],
              ["apartment", "🏠", "Apartment", "Whole unit"],
            ] as const
          ).map(([k, icon, title, sub]) => (
            <ChoiceCard
              key={k}
              testId={`listing-kind-${k}`}
              icon={icon}
              title={title}
              sub={sub}
              selected={d.kind === k}
              onClick={() =>
                set(k === "bedspace" ? { kind: k, total: d.kind === "bedspace" ? d.total : 4, available: d.kind === "bedspace" ? d.available : 2 } : { kind: k, total: 1, available: 1 })
              }
            />
          ))}
        </div>
        {d.kind && (
          <div className="pop-in mt-6 flex flex-col gap-3">
            <Stepper
              label={`Total ${unitLabel}`}
              testId="total-slots"
              value={d.total}
              min={1}
              max={50}
              onChange={(n) => set({ total: n, available: Math.min(d.available, n) })}
            />
            <Stepper
              label="Available now"
              testId="available-slots"
              value={d.available}
              min={0}
              max={d.total}
              onChange={(n) => set({ available: n })}
            />
          </div>
        )}
      </WizardShell>
    );
  }

  // ── Screen 3: price + rules ──────────────────────────────────────
  if (step === 3) {
    const toggleAmenity = (a: string) =>
      set({ amenities: d.amenities.includes(a) ? d.amenities.filter((x) => x !== a) : [...d.amenities, a] });
    return (
      <WizardShell
        step={3}
        total={TOTAL_STEPS}
        onBack={back}
        title="All-in price & house rules"
        footer={
          <PrimaryButton testId="next" disabled={!priceValid} onClick={() => setStep(4)}>
            Continue
          </PrimaryButton>
        }
      >
        <label className="block text-sm font-bold" htmlFor="price">
          Monthly rent {d.kind === "bedspace" ? "per bed" : ""}
        </label>
        <div className="mt-2 flex items-center rounded-2xl border-2 border-line bg-card px-4 focus-within:border-brand">
          <span className="text-2xl font-extrabold text-muted">₱</span>
          <input
            id="price"
            inputMode="numeric"
            placeholder="3,000"
            value={d.price}
            onChange={(e) => set({ price: e.target.value.replace(/\D/g, "").slice(0, 6) })}
            className="w-full bg-transparent px-2 py-3.5 text-2xl font-extrabold outline-none"
          />
        </div>
        {d.price && !priceValid && <p className="mt-1 text-xs text-red-600">Enter ₱500 to ₱200,000</p>}

        <p className="mt-6 text-sm font-bold">Utilities</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(UTILITIES_LABEL) as Utilities[]).map((u) => (
            <Pill key={u} active={d.utilities === u} onClick={() => set({ utilities: u })}>
              {UTILITIES_LABEL[u]}
            </Pill>
          ))}
        </div>

        <p className="mt-6 text-sm font-bold">House rules & amenities</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {AMENITY_CHOICES.map((a) => (
            <Pill key={a} active={d.amenities.includes(a)} onClick={() => toggleAmenity(a)}>
              {AMENITY_LABEL[a]}
            </Pill>
          ))}
          <Pill active={d.curfew === null} onClick={() => set({ curfew: d.curfew === null ? "22:00" : null })}>
            No Curfew
          </Pill>
        </div>
        {d.curfew !== null && (
          <label className="mt-3 flex items-center gap-3 text-sm font-bold">
            Curfew time
            <input
              type="time"
              value={d.curfew}
              onChange={(e) => set({ curfew: e.target.value || "22:00" })}
              className="rounded-xl border-2 border-line bg-card px-3 py-2"
            />
          </label>
        )}

        <p className="mt-6 text-sm font-bold">Who can rent?</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {(
            [
              ["any", "Anyone"],
              ["male", "Male Only"],
              ["female", "Female Only"],
            ] as const
          ).map(([g, label]) => (
            <Pill key={g} active={d.gender === g} onClick={() => set({ gender: g })}>
              {label}
            </Pill>
          ))}
        </div>

        <p className="mt-6 text-sm font-bold">Move-in terms</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {MOVE_IN_CHOICES.map((m) => (
            <Pill key={m} active={d.moveIn === m} onClick={() => set({ moveIn: m })}>
              {m}
            </Pill>
          ))}
        </div>
      </WizardShell>
    );
  }

  // ── Screen 4: photos + verify ────────────────────────────────────
  const enoughPhotos = photos.length >= MIN_PHOTOS;
  const contactValid = phone !== null && messenger !== null;
  const inputCls =
    "mt-2 w-full rounded-2xl border-2 border-line bg-card px-4 py-3 text-[16px] outline-none focus:border-brand";
  return (
    <WizardShell step={4} total={TOTAL_STEPS} onBack={back} title="Photos, contact & verify email">
      <p className="text-sm font-bold">Add 2–4 photos</p>
      <div className="h-2" />
      <div className="grid grid-cols-4 gap-2">
        {photos.map((p, i) => (
          <div key={p.preview} className="relative aspect-square overflow-hidden rounded-xl bg-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.preview} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
            <button
              type="button"
              aria-label={`Remove photo ${i + 1}`}
              onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))}
              className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-xs text-white"
            >
              ✕
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <label className="tap grid aspect-square cursor-pointer place-items-center rounded-xl border-2 border-dashed border-line bg-card text-3xl text-muted">
            +
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              data-testid="photo-input"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []).slice(0, MAX_PHOTOS - photos.length);
                setPhotos((ps) => [...ps, ...files.map((file) => ({ file, preview: URL.createObjectURL(file) }))]);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">
        {photos.length}/{MAX_PHOTOS} photos{!enoughPhotos && ` · add at least ${MIN_PHOTOS}`}
      </p>

      <div className="mt-6">
        <label className="block text-sm font-bold" htmlFor="phone">
          Mobile number for tenants
        </label>
        <input
          id="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="0917 123 4567"
          value={d.phone}
          onChange={(e) => set({ phone: e.target.value })}
          className={inputCls}
        />
        {d.phone && !phone && <p className="mt-1 text-xs text-red-600">Enter an 11-digit PH mobile like 0917 123 4567</p>}
        <label className="mt-4 block text-sm font-bold" htmlFor="messenger">
          Messenger username <span className="font-normal text-muted">(optional)</span>
        </label>
        <input
          id="messenger"
          placeholder="m.me/yourname"
          autoCapitalize="none"
          value={d.messenger}
          onChange={(e) => set({ messenger: e.target.value })}
          className={inputCls}
        />
        {messenger === null && <p className="mt-1 text-xs text-red-600">Paste your m.me link or Facebook username</p>}
        <p className="mt-2 text-xs text-muted">Only shown to tenants who tap &ldquo;Show contact&rdquo; on your listing.</p>
      </div>

      <div className="mt-6 border-t border-line pt-6">
        {!enoughPhotos || !contactValid ? (
          <p className="text-sm text-muted">
            {!enoughPhotos ? "Add at least 2 photos" : "Add your mobile number"} to continue to email verification.
          </p>
        ) : userEmail ? (
          <>
            <p className="text-sm">
              Posting as <strong>{userEmail}</strong>
            </p>
            <div className="mt-4">
              <PrimaryButton testId="publish" disabled={publishing} onClick={publish}>
                {publishing ? "Publishing…" : "Go live"}
              </PrimaryButton>
            </div>
          </>
        ) : (
          <EmailOtpForm submitLabel="Send verification code" onVerified={publish} />
        )}
        <ErrorNote message={error} />
        {publishing && <p className="mt-3 text-center text-sm text-muted">Uploading photos and publishing…</p>}
      </div>
    </WizardShell>
  );
}
