"use client";

import Link from "next/link";
import { photoUrl } from "@/lib/supabase/client";
import {
  AMENITY_LABEL,
  KIND_LABEL,
  UTILITIES_LABEL,
  formatCurfew,
  peso,
  slotsLabel,
  type Listing,
} from "@/lib/types";
import { Chip, VerifiedBadge, ZoneBadge } from "./ui";

export function ListingCard({
  listing,
  selected,
  href,
}: {
  listing: Listing;
  selected?: boolean;
  href?: string;
}) {
  const full = listing.available_slots === 0;
  const cover = listing.photos[0];
  return (
    <article
      data-testid="listing-card"
      data-listing-id={listing.id}
      data-selected={selected ? "true" : undefined}
      className={`tap relative overflow-hidden rounded-2xl border-2 bg-card ${
        selected ? "border-ink" : "border-transparent shadow-[0_1px_3px_rgb(0_0_0/0.08)]"
      } ${full ? "opacity-70" : ""}`}
    >
      <div className="flex gap-3 p-3">
        <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-brand-soft to-sky-100">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoUrl(cover)} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full w-full place-items-center text-3xl">
              {listing.kind === "bedspace" ? "🛏️" : listing.kind === "apartment" ? "🏠" : "🚪"}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xl font-extrabold tracking-tight">
              {peso(listing.price_monthly)}
              <span className="text-sm font-semibold text-muted">/mo</span>
            </p>
            {listing.zone && <ZoneBadge zone={listing.zone} />}
          </div>
          <h3 className="truncate text-[15px] font-bold">
            {href ? (
              <Link href={href} className="after:absolute after:inset-0" data-testid="listing-link">
                {listing.title}
              </Link>
            ) : (
              listing.title
            )}
          </h3>
          <p className="text-xs text-muted">
            {KIND_LABEL[listing.kind]} · {listing.barangay ?? "Calamba"}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span
              data-testid="slots-label"
              className={`text-xs font-bold ${full ? "text-zone-red" : "text-brand-dark"}`}
            >
              {slotsLabel(listing)}
            </span>
            {listing.verified && <VerifiedBadge />}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 border-t border-line px-3 py-2.5">
        <Chip tone="blue">{UTILITIES_LABEL[listing.utilities]}</Chip>
        {listing.amenities.map((a) => (
          <Chip key={a}>{AMENITY_LABEL[a] ?? a}</Chip>
        ))}
        <Chip>{formatCurfew(listing.curfew_time)}</Chip>
        {listing.gender_only !== "any" && (
          <Chip>{listing.gender_only === "female" ? "Female Only" : "Male Only"}</Chip>
        )}
        <Chip>{listing.move_in_terms}</Chip>
      </div>
    </article>
  );
}
