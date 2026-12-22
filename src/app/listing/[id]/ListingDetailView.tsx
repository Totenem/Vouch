"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Chip, ErrorNote, VerifiedBadge, ZoneBadge } from "@/components/ui";
import { formatPhone } from "@/lib/contact";
import { getSupabase, photoUrl } from "@/lib/supabase/client";
import {
  AMENITY_LABEL,
  KIND_LABEL,
  TRAFFIC_LABEL,
  UTILITIES_LABEL,
  describeError,
  destinationById,
  formatCurfew,
  parseTraffic,
  peso,
  slotsLabel,
  type ListingDetail,
  type Traffic,
} from "@/lib/types";

type Contact = { phone: string; messenger: string | null };

export default function ListingDetailView() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const destination = destinationById(params.get("dest") ?? "nuvali");
  const traffic: Traffic = parseTraffic(params.get("traffic"));

  const [listing, setListing] = useState<ListingDetail | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [contact, setContact] = useState<Contact | null>(null);
  const [revealing, setRevealing] = useState(false);

  useEffect(() => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- malformed URL, nothing to fetch
      setListing(null);
      return;
    }
    getSupabase()
      .rpc("get_listing", { p_id: id, p_destination: destination.id, p_traffic: traffic })
      .then(({ data, error }) => {
        if (error) {
          setError(describeError("VOUCH-DETAIL-001", error));
          setListing(null);
          return;
        }
        setListing(((data as ListingDetail[]) ?? [])[0] ?? null);
      });
  }, [id, destination.id, traffic]);

  async function reveal() {
    setRevealing(true);
    setError(null);
    const { data, error } = await getSupabase().rpc("get_listing_contact", { p_listing_id: id });
    setRevealing(false);
    if (error) return setError(describeError("VOUCH-CONTACT-001", error));
    const row = ((data as Contact[]) ?? [])[0];
    if (!row) return setError("This landlord hasn't added contact details yet (VOUCH-CONTACT-002)");
    setContact(row);
  }

  const backHref = `/map?dest=${destination.id}&traffic=${traffic}&kind=all`;

  if (listing === undefined) {
    return <div className="mx-auto mt-0 h-72 w-full max-w-md animate-pulse bg-line" />;
  }

  if (listing === null) {
    return (
      <main className="mx-auto w-full max-w-md px-5 pt-24 text-center">
        <p className="text-xl font-extrabold">This place isn&apos;t available anymore</p>
        <ErrorNote message={error} />
        <Link href={backHref} className="mt-6 inline-block font-bold text-brand-dark">
          ← Back to the map
        </Link>
      </main>
    );
  }

  const full = listing.available_slots === 0;

  return (
    <main className="mx-auto w-full max-w-md pb-40" data-testid="listing-detail" data-listing-id={listing.id}>
      {/* Gallery */}
      <div className="relative">
        {listing.photos.length > 0 ? (
          <div className="flex snap-x snap-mandatory overflow-x-auto" data-testid="gallery">
            {listing.photos.map((p, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={p}
                src={photoUrl(p)}
                alt={`Photo ${i + 1} of ${listing.photos.length}`}
                className="aspect-[4/3] w-full shrink-0 snap-center object-cover"
              />
            ))}
          </div>
        ) : (
          <div className="grid aspect-[4/3] w-full place-items-center bg-gradient-to-br from-brand-soft to-sky-100 text-7xl">
            {listing.kind === "bedspace" ? "🛏️" : listing.kind === "apartment" ? "🏠" : "🚪"}
          </div>
        )}
        <Link
          href={backHref}
          aria-label="Back to map"
          className="tap absolute left-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-card/95 text-2xl shadow"
        >
          ‹
        </Link>
        {listing.photos.length > 1 && (
          <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold text-white">
            {listing.photos.length} photos · swipe
          </span>
        )}
      </div>

      <div className="px-5 pt-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-3xl font-extrabold tracking-tight">
            {peso(listing.price_monthly)}
            <span className="text-base font-semibold text-muted">/mo{listing.kind === "bedspace" ? " per bed" : ""}</span>
          </p>
          {listing.zone && <ZoneBadge zone={listing.zone} />}
        </div>
        <h1 className="mt-1 text-xl font-bold">{listing.title}</h1>
        <p className="text-sm text-muted">
          {KIND_LABEL[listing.kind]} · {listing.barangay ?? "Calamba"}, Calamba
        </p>
        {listing.zone && (
          <p className="mt-1 text-xs text-muted">
            To {destination.label} · {TRAFFIC_LABEL[traffic]}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span
            data-testid="slots-label"
            className={`rounded-full px-3 py-1 text-sm font-bold ${full ? "bg-red-50 text-zone-red" : "bg-brand-soft text-brand-dark"}`}
          >
            {slotsLabel(listing)}
          </span>
          {listing.verified && <VerifiedBadge />}
        </div>

        <section className="mt-6 rounded-2xl bg-card p-4 shadow-[0_1px_3px_rgb(0_0_0/0.08)]">
          <h2 className="text-sm font-bold text-muted">All-in pricing</h2>
          <dl className="mt-2 space-y-1.5 text-[15px]">
            <div className="flex justify-between">
              <dt>Monthly rent</dt>
              <dd className="font-bold">{peso(listing.price_monthly)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Utilities</dt>
              <dd className="font-bold">{UTILITIES_LABEL[listing.utilities]}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="shrink-0">Move-in</dt>
              <dd className="text-right font-bold">{listing.move_in_terms}</dd>
            </div>
          </dl>
        </section>

        <section className="mt-4">
          <h2 className="text-sm font-bold text-muted">House rules & amenities</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {listing.amenities.map((a) => (
              <Chip key={a}>{AMENITY_LABEL[a] ?? a}</Chip>
            ))}
            <Chip>{formatCurfew(listing.curfew_time)}</Chip>
            <Chip>
              {listing.gender_only === "any" ? "Anyone" : listing.gender_only === "female" ? "Female Only" : "Male Only"}
            </Chip>
          </div>
        </section>

        <div className="mt-6 flex gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900" data-testid="safety-note">
          <span aria-hidden>🛡️</span>
          <span>
            <strong>Never pay a reservation fee before seeing the place in person.</strong> Vouch never asks for
            payments.
          </span>
        </div>
      </div>

      {/* Contact bar */}
      <div className="fixed inset-x-0 bottom-0 z-[600] border-t border-line bg-card/95 px-5 pb-5 pt-3 backdrop-blur">
        <div className="mx-auto max-w-md">
          <ErrorNote message={error} />
          {contact ? (
            <div className="pop-in" data-testid="contact-revealed">
              <p className="mb-2 text-center text-sm">
                <span className="text-muted">Landlord&apos;s number</span>{" "}
                <strong className="text-lg" data-testid="contact-phone">
                  {formatPhone(contact.phone)}
                </strong>
              </p>
              <div className="flex gap-2">
                <a
                  href={`tel:${contact.phone}`}
                  data-testid="contact-call"
                  className="tap flex-1 rounded-2xl bg-brand py-3.5 text-center font-extrabold text-white shadow-[0_3px_0_#16A34A]"
                >
                  📞 Call
                </a>
                <a
                  href={`sms:${contact.phone}?body=${encodeURIComponent(`Hi! Is "${listing.title}" on Vouch still available?`)}`}
                  data-testid="contact-sms"
                  className="tap flex-1 rounded-2xl border-2 border-line bg-card py-3.5 text-center font-extrabold"
                >
                  💬 Text
                </a>
                {contact.messenger && (
                  <a
                    href={`https://m.me/${contact.messenger}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="contact-messenger"
                    className="tap flex-1 rounded-2xl border-2 border-[#0866FF] bg-card py-3.5 text-center font-extrabold text-[#0866FF]"
                  >
                    Messenger
                  </a>
                )}
              </div>
            </div>
          ) : listing.has_contact ? (
            <button
              onClick={reveal}
              disabled={revealing}
              data-testid="show-contact"
              className="tap w-full rounded-2xl bg-brand py-4 text-[17px] font-extrabold uppercase tracking-wide text-white shadow-[0_4px_0_#16A34A] disabled:opacity-60"
            >
              {revealing ? "Loading…" : full ? "Contact landlord (full now)" : "Show contact"}
            </button>
          ) : (
            <p className="py-3 text-center text-sm text-muted">This landlord hasn&apos;t added contact details yet.</p>
          )}
        </div>
      </div>
    </main>
  );
}
