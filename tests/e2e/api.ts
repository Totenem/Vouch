import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { fetchOtp, uniqueEmail } from "./helpers";

// Goes through the app's /supabase proxy, exactly like the browser does.
export const API_URL = `${process.env.BASE_URL ?? "http://localhost:3000"}/supabase`;
export const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";

export function anonClient(): SupabaseClient {
  return createClient(API_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Real email-OTP sign-in (code read from Mailpit). Returns a client acting as that user. */
export async function signedInClient(tag = "api"): Promise<{ sb: SupabaseClient; userId: string; email: string }> {
  const email = uniqueEmail(tag);
  const sb = anonClient();
  const sent = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (sent.error) throw new Error(`VOUCH-TEST-003 signInWithOtp(${tag}) failed: ${sent.error.message}`, { cause: sent.error });
  const token = await fetchOtp(email);
  const { data, error } = await sb.auth.verifyOtp({ email, token, type: "email" });
  if (error || !data.user)
    throw new Error(`VOUCH-TEST-004 verifyOtp(${tag}) failed: ${error?.message ?? "no user"}`, { cause: error });
  return { sb, userId: data.user.id, email };
}

export async function apiCreateListing(
  sb: SupabaseClient,
  over: Partial<Record<string, unknown>> = {},
): Promise<string> {
  const { data, error } = await sb.rpc("create_listing", {
    p_title: "API test bedspace",
    p_kind: "bedspace",
    p_barangay: "Real",
    p_lat: 14.2128,
    p_lng: 121.1585,
    p_price_monthly: 3000,
    p_utilities: "all_in",
    p_amenities: ["wifi"],
    p_curfew_time: null,
    p_gender_only: "any",
    p_move_in_terms: "1 month advance",
    p_total_slots: 4,
    p_available_slots: 2,
    p_phone: "09171112222",
    p_messenger: null,
    ...over,
  });
  if (error) throw error;
  return data as string;
}

/** Three different signed-in tenants report the listing, which auto-flags it. */
export async function flagListing(id: string): Promise<void> {
  for (const tag of ["flag-r1", "flag-r2", "flag-r3"]) {
    const { sb } = await signedInClient(tag);
    const { error } = await sb.from("listing_reports").insert({ listing_id: id, reason: "reservation_fee" });
    if (error) throw error;
  }
}

/** Grants admin (app_metadata.role = "admin"), which only the service role can do. Local stack only. */
export async function makeAdmin(userId: string): Promise<void> {
  // Set by playwright.config.ts (from `supabase status` locally) or by CI. Never logged.
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("VOUCH-TEST-001: SUPABASE_SERVICE_ROLE_KEY is not set (is the local Supabase stack running?)");
  const admin = createClient(API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await admin.auth.admin.updateUserById(userId, { app_metadata: { role: "admin" } });
  if (error) throw new Error(`VOUCH-TEST-002 makeAdmin failed: ${error.name}: ${error.message}`, { cause: error });
}
