import { connection } from "next/server";

// Liveness + DB reachability. Used by docker-compose healthcheck and Playwright.
export async function GET() {
  await connection(); // always evaluate at request time

  const base =
    process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

  try {
    const res = await fetch(`${base}/rest/v1/commute_zones?select=destination&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (!res.ok) {
      return Response.json(
        { status: "degraded", db: "error", code: "VOUCH-HEALTH-002", detail: `Supabase REST returned ${res.status}` },
        { status: 503 },
      );
    }
    return Response.json({ status: "ok", db: "ok" });
  } catch (err) {
    return Response.json(
      { status: "degraded", db: "unreachable", code: "VOUCH-HEALTH-001", detail: String(err) },
      { status: 503 },
    );
  }
}
