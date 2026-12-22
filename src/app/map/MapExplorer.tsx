"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ListingCard } from "@/components/ListingCard";
import { CommuteMap } from "@/components/map";
import { ErrorNote } from "@/components/ui";
import { BUDGET_MAX, DEFAULT_PREFS } from "@/lib/prefs";
import { getSupabase } from "@/lib/supabase/client";
import {
  DESTINATIONS,
  TRAFFIC_LABEL,
  ZONE_META,
  describeError,
  destinationById,
  parseLookingFor,
  parseTraffic,
  peso,
  type Listing,
  type LookingFor,
  type Traffic,
  type Zone,
} from "@/lib/types";

type KindFilter = LookingFor | "all";

export default function MapExplorer() {
  const router = useRouter();
  const params = useSearchParams();

  const destId = params.get("dest") ?? DEFAULT_PREFS.destination;
  const traffic = parseTraffic(params.get("traffic"));
  const kind: KindFilter = parseLookingFor(params.get("kind"));
  const rawBudget = Number(params.get("budget"));
  const budget = Number.isFinite(rawBudget) && rawBudget > 0 ? rawBudget : BUDGET_MAX;
  const destination = destinationById(destId);

  const [listings, setListings] = useState<Listing[] | null>(null);
  const [resultsKey, setResultsKey] = useState("");
  const [queryKey, setQueryKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  function update(next: Record<string, string>) {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) q.set(k, v);
    router.replace(`/map?${q.toString()}`, { scroll: false });
  }

  useEffect(() => {
    let cancelled = false;
    getSupabase()
      .rpc("search_listings", {
        p_destination: destination.id,
        p_traffic: traffic,
        p_kind: kind === "bedspace" ? "bedspace" : null,
        p_max_price: budget >= BUDGET_MAX ? null : budget,
      })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setError(describeError("VOUCH-SEARCH-001", error));
          return;
        }
        setError(null);
        const rows = (data ?? []) as Listing[];
        setListings(kind === "unit" ? rows.filter((l) => l.kind !== "bedspace") : rows);
        setResultsKey(`${destination.id}-${traffic}`);
        setQueryKey(`${destination.id}|${traffic}|${kind}|${budget}`);
      });
    return () => {
      cancelled = true;
    };
  }, [destination.id, traffic, kind, budget]);

  const counts = useMemo(() => {
    const c: Record<Zone, number> = { green: 0, orange: 0, red: 0 };
    listings?.forEach((l) => l.zone && c[l.zone]++);
    return c;
  }, [listings]);

  return (
    <main className="mx-auto flex h-dvh w-full max-w-3xl flex-col">
      {/* Controls */}
      <div className="z-10 space-y-2 bg-surface px-4 pb-3 pt-3">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-xl font-extrabold tracking-tight">
            Vouch<span className="text-brand">.</span>
          </Link>
          <Link href="/start" className="text-sm font-bold text-brand-dark">
            Edit preferences
          </Link>
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Destination">
          {DESTINATIONS.map((d) => (
            <button
              key={d.id}
              role="tab"
              aria-selected={d.id === destination.id}
              data-testid={`map-dest-${d.id}`}
              onClick={() => update({ dest: d.id })}
              className={`tap shrink-0 rounded-full border-2 px-3.5 py-1.5 text-sm font-bold ${
                d.id === destination.id ? "border-ink bg-ink text-white" : "border-line bg-card"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
        <div className="flex rounded-2xl bg-line p-1" role="radiogroup" aria-label="Traffic">
          {(Object.keys(TRAFFIC_LABEL) as Traffic[]).map((t) => (
            <button
              key={t}
              role="radio"
              aria-checked={t === traffic}
              data-testid={`traffic-${t}`}
              onClick={() => update({ traffic: t })}
              className={`tap flex-1 rounded-xl py-2 text-sm font-bold ${
                t === traffic ? "bg-card shadow-sm" : "text-muted"
              }`}
            >
              {TRAFFIC_LABEL[t]}
            </button>
          ))}
        </div>
      </div>

      {/* Map */}
      <div className="relative h-[42dvh] shrink-0">
        <CommuteMap
          destination={destination}
          traffic={traffic}
          listings={listings ?? []}
          selectedId={selectedId}
          onSelect={(id) => {
            setSelectedId(id);
            document.querySelector(`[data-listing-id="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }}
        />
        <div className="pointer-events-none absolute bottom-2 left-2 z-[500] flex gap-1.5">
          {(Object.keys(ZONE_META) as Zone[]).map((z) => (
            <span
              key={z}
              className="rounded-full bg-card/95 px-2 py-1 text-[11px] font-bold shadow"
              style={{ color: ZONE_META[z].color }}
            >
              ● {ZONE_META[z].mins}
            </span>
          ))}
        </div>
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto px-4 pb-6 pt-3" data-testid="results" data-results={resultsKey} data-query={queryKey}>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <p className="text-sm text-muted">
            <strong className="text-ink">{listings?.length ?? "…"}</strong> places · to{" "}
            <strong className="text-ink">{destination.label}</strong>
            {budget < BUDGET_MAX && <> · under {peso(budget)}</>}
          </p>
          <div className="flex gap-1.5 text-xs">
            {(["all", "bedspace", "unit"] as KindFilter[]).map((k) => (
              <button
                key={k}
                onClick={() => update({ kind: k })}
                className={`rounded-full px-2.5 py-1 font-bold ${k === kind ? "bg-ink text-white" : "bg-card text-muted"}`}
              >
                {k === "all" ? "All" : k === "bedspace" ? "Bedspace" : "Room/Apt"}
              </button>
            ))}
          </div>
        </div>
        <p className="mb-3 text-xs text-muted" data-testid="zone-counts">
          <span style={{ color: ZONE_META.green.color }}>● {counts.green} green</span> ·{" "}
          <span style={{ color: ZONE_META.orange.color }}>● {counts.orange} orange</span> ·{" "}
          <span style={{ color: ZONE_META.red.color }}>● {counts.red} red</span>
        </p>
        <ErrorNote message={error} />
        {listings?.length === 0 && (
          <div className="rounded-2xl bg-card p-6 text-center">
            <p className="font-bold">No places match yet</p>
            <p className="mt-1 text-sm text-muted">Try a higher budget or switch to &ldquo;All&rdquo;.</p>
            <button
              onClick={() => update({ budget: String(BUDGET_MAX), kind: "all" })}
              className="mt-3 text-sm font-bold text-brand-dark"
            >
              Show everything
            </button>
          </div>
        )}
        <div className="flex flex-col gap-3">
          {listings?.map((l) => (
            <ListingCard
              key={l.id}
              listing={l}
              selected={l.id === selectedId}
              href={`/listing/${l.id}?dest=${destination.id}&traffic=${traffic}`}
            />
          ))}
        </div>
      </div>
    </main>
  );
}
