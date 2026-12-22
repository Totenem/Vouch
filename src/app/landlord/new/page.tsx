"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { EmailOtpForm } from "@/components/EmailOtpForm";
import {
  ContactFields,
  MIN_PHOTOS,
  MOVE_IN_CHOICES,
  PhotoGrid,
  PriceInput,
  RulesFields,
  priceIsValid,
} from "@/components/ListingFields";
import { PinPicker } from "@/components/map";
import { Stepper } from "@/components/Stepper";
import { ChoiceCard, ErrorNote, Pill, PrimaryButton, WizardShell } from "@/components/ui";
import { normalizeMessenger, normalizePhone } from "@/lib/contact";
import { resizeImage } from "@/lib/images";
import { getSupabase } from "@/lib/supabase/client";
import {
  BARANGAYS,
  CALAMBA_CENTER,
  KIND_LABEL,
  describeError,
  type GenderRule,
  type ListingKind,
  type Utilities,
} from "@/lib/types";

const TOTAL_STEPS = 4;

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
  const priceValid = priceIsValid(d.price);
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
        <PriceInput value={d.price} onChange={(price) => set({ price })} perBed={d.kind === "bedspace"} />
        <RulesFields value={d} onChange={set} />
      </WizardShell>
    );
  }

  // ── Screen 4: photos + verify ────────────────────────────────────
  const enoughPhotos = photos.length >= MIN_PHOTOS;
  const contactValid = phone !== null && messenger !== null;
  return (
    <WizardShell step={4} total={TOTAL_STEPS} onBack={back} title="Photos, contact & verify email">
      <p className="text-sm font-bold">Add 2–4 photos</p>
      <div className="h-2" />
      <PhotoGrid
        items={photos.map((p) => ({ key: p.preview, src: p.preview }))}
        onRemove={(i) => setPhotos((ps) => ps.filter((_, j) => j !== i))}
        onAdd={(files) => setPhotos((ps) => [...ps, ...files.map((file) => ({ file, preview: URL.createObjectURL(file) }))])}
      />

      <div className="mt-6">
        <ContactFields phone={d.phone} messenger={d.messenger} onChange={set} />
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
