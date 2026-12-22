"use client";

import { Pill } from "@/components/ui";
import { normalizeMessenger, normalizePhone } from "@/lib/contact";
import { AMENITY_LABEL, UTILITIES_LABEL, type GenderRule, type Utilities } from "@/lib/types";

// Shared by the landlord wizard (/landlord/new) and the edit page (/landlord/rooms/[id]/edit),
// so a field behaves and validates the same way in both places.

export const MIN_PHOTOS = 2;
export const MAX_PHOTOS = 4;
export const AMENITY_CHOICES = ["wifi", "free_water", "cooking", "visitors", "aircon"];
export const MOVE_IN_CHOICES = [
  "1 month advance, 1 month deposit",
  "1 month advance",
  "2 months deposit, 1 month advance",
];

export const inputCls =
  "mt-2 w-full rounded-2xl border-2 border-line bg-card px-4 py-3 text-[16px] outline-none focus:border-brand";

export function priceIsValid(raw: string): boolean {
  const n = Number(raw);
  return raw !== "" && Number.isInteger(n) && n >= 500 && n <= 200000;
}

export function PriceInput({ value, onChange, perBed }: { value: string; onChange: (v: string) => void; perBed: boolean }) {
  return (
    <>
      <label className="block text-sm font-bold" htmlFor="price">
        Monthly rent {perBed ? "per bed" : ""}
      </label>
      <div className="mt-2 flex items-center rounded-2xl border-2 border-line bg-card px-4 focus-within:border-brand">
        <span className="text-2xl font-extrabold text-muted">₱</span>
        <input
          id="price"
          inputMode="numeric"
          placeholder="3,000"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="w-full bg-transparent px-2 py-3.5 text-2xl font-extrabold outline-none"
        />
      </div>
      {value && !priceIsValid(value) && <p className="mt-1 text-xs text-red-600">Enter ₱500 to ₱200,000</p>}
    </>
  );
}

export type Rules = {
  utilities: Utilities;
  amenities: string[];
  curfew: string | null;
  gender: GenderRule;
  moveIn: string;
};

export function RulesFields({ value: r, onChange }: { value: Rules; onChange: (p: Partial<Rules>) => void }) {
  const toggleAmenity = (a: string) =>
    onChange({ amenities: r.amenities.includes(a) ? r.amenities.filter((x) => x !== a) : [...r.amenities, a] });
  // Keep a listing's existing amenities/terms selectable even if they aren't in today's quick picks.
  const amenityChoices = [...AMENITY_CHOICES, ...r.amenities.filter((a) => !AMENITY_CHOICES.includes(a))];
  const moveInChoices = MOVE_IN_CHOICES.includes(r.moveIn) ? MOVE_IN_CHOICES : [...MOVE_IN_CHOICES, r.moveIn];
  return (
    <>
      <p className="mt-6 text-sm font-bold">Utilities</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {(Object.keys(UTILITIES_LABEL) as Utilities[]).map((u) => (
          <Pill key={u} active={r.utilities === u} onClick={() => onChange({ utilities: u })}>
            {UTILITIES_LABEL[u]}
          </Pill>
        ))}
      </div>

      <p className="mt-6 text-sm font-bold">House rules & amenities</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {amenityChoices.map((a) => (
          <Pill key={a} active={r.amenities.includes(a)} onClick={() => toggleAmenity(a)}>
            {AMENITY_LABEL[a] ?? a}
          </Pill>
        ))}
        <Pill active={r.curfew === null} onClick={() => onChange({ curfew: r.curfew === null ? "22:00" : null })}>
          No Curfew
        </Pill>
      </div>
      {r.curfew !== null && (
        <label className="mt-3 flex items-center gap-3 text-sm font-bold">
          Curfew time
          <input
            type="time"
            value={r.curfew}
            onChange={(e) => onChange({ curfew: e.target.value || "22:00" })}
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
          <Pill key={g} active={r.gender === g} onClick={() => onChange({ gender: g })}>
            {label}
          </Pill>
        ))}
      </div>

      <p className="mt-6 text-sm font-bold">Move-in terms</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {moveInChoices.map((m) => (
          <Pill key={m} active={r.moveIn === m} onClick={() => onChange({ moveIn: m })}>
            {m}
          </Pill>
        ))}
      </div>
    </>
  );
}

export function ContactFields({
  phone,
  messenger,
  onChange,
}: {
  phone: string;
  messenger: string;
  onChange: (p: { phone?: string; messenger?: string }) => void;
}) {
  return (
    <>
      <label className="block text-sm font-bold" htmlFor="phone">
        Mobile number for tenants
      </label>
      <input
        id="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="0917 123 4567"
        value={phone}
        onChange={(e) => onChange({ phone: e.target.value })}
        className={inputCls}
      />
      {phone && !normalizePhone(phone) && (
        <p className="mt-1 text-xs text-red-600">Enter an 11-digit PH mobile like 0917 123 4567</p>
      )}
      <label className="mt-4 block text-sm font-bold" htmlFor="messenger">
        Messenger username <span className="font-normal text-muted">(optional)</span>
      </label>
      <input
        id="messenger"
        placeholder="m.me/yourname"
        autoCapitalize="none"
        value={messenger}
        onChange={(e) => onChange({ messenger: e.target.value })}
        className={inputCls}
      />
      {normalizeMessenger(messenger) === null && (
        <p className="mt-1 text-xs text-red-600">Paste your m.me link or Facebook username</p>
      )}
      <p className="mt-2 text-xs text-muted">Only shown to tenants who tap &ldquo;Show contact&rdquo; on your listing.</p>
    </>
  );
}

/** Photo thumbnails with remove buttons and an add tile. Items are either saved paths or new local files. */
export function PhotoGrid({
  items,
  onRemove,
  onAdd,
}: {
  items: { key: string; src: string }[];
  onRemove: (index: number) => void;
  onAdd: (files: File[]) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-4 gap-2" data-testid="photo-grid">
        {items.map((p, i) => (
          <div key={p.key} className="relative aspect-square overflow-hidden rounded-xl bg-line" data-testid="photo-thumb">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
            <button
              type="button"
              aria-label={`Remove photo ${i + 1}`}
              onClick={() => onRemove(i)}
              className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-xs text-white"
            >
              ✕
            </button>
          </div>
        ))}
        {items.length < MAX_PHOTOS && (
          <label className="tap grid aspect-square cursor-pointer place-items-center rounded-xl border-2 border-dashed border-line bg-card text-3xl text-muted">
            +
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              data-testid="photo-input"
              onChange={(e) => {
                onAdd(Array.from(e.target.files ?? []).slice(0, MAX_PHOTOS - items.length));
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">
        {items.length}/{MAX_PHOTOS} photos{items.length < MIN_PHOTOS && ` · add at least ${MIN_PHOTOS}`}
      </p>
    </>
  );
}
