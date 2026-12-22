"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

/** Public URL the browser uses for Supabase: the app's /supabase proxy, or the direct project URL. */
export function supabasePublicUrl(): string {
  if (process.env.NEXT_PUBLIC_SUPABASE_PROXY === "1") {
    return `${window.location.origin}/supabase`;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("VOUCH-CFG-001: NEXT_PUBLIC_SUPABASE_URL is not set");
  return url;
}

export function getSupabase(): SupabaseClient {
  if (client) return client;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key) throw new Error("VOUCH-CFG-002: NEXT_PUBLIC_SUPABASE_ANON_KEY is not set");
  client = createBrowserClient(supabasePublicUrl(), key, {
    global: {
      // Never let the browser reuse a cached data response. Chrome serves cached responses without
      // revalidation on back/forward navigations, which showed landlords stale rooms (VOUCH bug, 2026-12).
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  });
  return client;
}

/** Public URL for a photo stored in the listing-photos bucket. */
export function photoUrl(path: string): string {
  return getSupabase().storage.from("listing-photos").getPublicUrl(path).data.publicUrl;
}
