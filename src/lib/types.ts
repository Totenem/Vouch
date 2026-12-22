import destinationsJson from "@/data/destinations.json";

export type ListingKind = "bedspace" | "solo_room" | "apartment";
export type Utilities = "water_included" | "submetered_electric" | "all_in" | "none";
export type GenderRule = "any" | "male" | "female";
export type Traffic = "normal" | "traffic" | "heavy";
export type Zone = "green" | "orange" | "red";
export type LookingFor = "bedspace" | "unit";

export type Destination = {
  id: string;
  label: string;
  sub: string;
  lat: number;
  lng: number;
  speedKmh: number;
};

export const DESTINATIONS: Destination[] = destinationsJson;
export const destinationById = (id: string) => DESTINATIONS.find((d) => d.id === id) ?? DESTINATIONS[0];

export type Listing = {
  id: string;
  title: string;
  kind: ListingKind;
  barangay: string | null;
  lat: number;
  lng: number;
  price_monthly: number;
  utilities: Utilities;
  amenities: string[];
  curfew_time: string | null;
  gender_only: GenderRule;
  move_in_terms: string;
  total_slots: number;
  available_slots: number;
  photos: string[];
  verified: boolean;
  zone?: Zone;
  /** Bedspace only: [] = same price for every bed, else 2–4 bed types. price_monthly is the cheapest. */
  bed_prices: BedPrice[];
};

export type BedPrice = { label: string; price: number };

/** "₱2,800" or "from ₱2,800" when beds are priced differently. */
export function priceFrom(l: Pick<Listing, "price_monthly" | "bed_prices">): string {
  return `${l.bed_prices?.length ? "from " : ""}${peso(l.price_monthly)}`;
}

export type ListingDetail = Listing & {
  has_contact: boolean;
  created_at: string;
  is_mine: boolean;
  flagged: boolean;
};

export type ReportReason = "reservation_fee" | "fake_photos" | "already_taken" | "wrong_price" | "other";
export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  reservation_fee: "Asked for a reservation fee",
  fake_photos: "Photos look fake / not this place",
  already_taken: "Already taken",
  wrong_price: "Price is different",
  other: "Something else",
};

/** Maps Postgres/Supabase errors to friendly text while keeping a traceable code. */
export function friendlyDbError(code: string, err: { message?: string; code?: string } | null): string {
  const m = err?.message ?? "";
  if (m.includes("VOUCH_RATE_LIMITED")) return `${m.replace(/^.*VOUCH_RATE_LIMITED:\s*/, "You've reached today's limit: ")}. Try again tomorrow. (${code})`;
  if (m.includes("VOUCH_AUTH_REQUIRED")) return `Please verify your email first. (${code})`;
  if (m.includes("VOUCH_LISTING_NOT_FOUND")) return `This listing isn't available anymore. (${code})`;
  if (err?.code === "23505") return `You already reported this listing. (${code})`;
  return describeError(code, err);
}

export const CALAMBA_CENTER = { lat: 14.2117, lng: 121.1653 };

export const BARANGAYS: { name: string; lat: number; lng: number }[] = [
  { name: "Canlubang", lat: 14.2048, lng: 121.0935 },
  { name: "Real", lat: 14.2128, lng: 121.1585 },
  { name: "Crossing", lat: 14.2112, lng: 121.1652 },
  { name: "Pansol", lat: 14.177, lng: 121.196 },
  { name: "Bucal", lat: 14.1905, lng: 121.1705 },
  { name: "Turbina", lat: 14.2075, lng: 121.138 },
];

/** Closest named barangay to a pin (for titles and the "in <barangay>" line). */
export function nearestBarangay(lat: number, lng: number): string {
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

export const KIND_LABEL: Record<ListingKind, string> = {
  bedspace: "Bedspace",
  solo_room: "Solo Room",
  apartment: "Apartment",
};

export const UTILITIES_LABEL: Record<Utilities, string> = {
  water_included: "Water Included",
  submetered_electric: "Sub-metered Electric",
  all_in: "All-In",
  none: "Utilities Separate",
};

export const AMENITY_LABEL: Record<string, string> = {
  wifi: "WiFi",
  free_water: "Free Water",
  cooking: "Allowed Magluto",
  visitors: "Visitors Allowed",
  aircon: "Aircon",
  parking: "Parking",
  laundry: "Laundry",
};

export const TRAFFIC_LABEL: Record<Traffic, string> = {
  normal: "Normal",
  traffic: "Traffic",
  heavy: "Heavy Traffic",
};

export const ZONE_META: Record<Zone, { label: string; mins: string; color: string; soft: string }> = {
  green: { label: "Green", mins: "0–20 mins", color: "#22C55E", soft: "#DCFCE7" },
  orange: { label: "Orange", mins: "21–60 mins", color: "#F97316", soft: "#FFEDD5" },
  red: { label: "Red", mins: "60+ mins", color: "#EF4444", soft: "#FEE2E2" },
};

const TRAFFIC_VALUES: Traffic[] = ["normal", "traffic", "heavy"];
/** URL params are user input: fall back to a safe default instead of sending junk to the DB. */
export const parseTraffic = (v: string | null): Traffic =>
  TRAFFIC_VALUES.includes(v as Traffic) ? (v as Traffic) : "normal";
export const parseLookingFor = (v: string | null): LookingFor | "all" =>
  v === "bedspace" || v === "unit" ? v : "all";

export const peso = (n: number) => `₱${n.toLocaleString("en-PH")}`;

export function formatCurfew(t: string | null): string {
  if (!t) return "No Curfew";
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `Curfew ${hr}${m ? `:${String(m).padStart(2, "0")}` : ""} ${suffix}`;
}

export function slotsLabel(l: Pick<Listing, "kind" | "available_slots" | "total_slots">): string {
  if (l.kind === "bedspace") return `${l.available_slots} of ${l.total_slots} beds open`;
  return l.available_slots > 0 ? "Available now" : "Occupied";
}

/** Turns any thrown value into a user-visible message with a traceable code. */
export function describeError(code: string, err: unknown): string {
  const msg =
    err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : String(err);
  console.error(`[${code}]`, err);
  return `${msg} (${code})`;
}
