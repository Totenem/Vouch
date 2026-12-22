-- Landlord contact details, kept out of the public listings table so numbers can't be
-- bulk-scraped. Tenants get them one listing at a time through get_listing_contact(),
-- which also records a reveal so landlords can see interest.

create table public.listing_contacts (
  listing_id  uuid primary key references public.listings (id) on delete cascade,
  phone       text not null check (phone ~ '^09[0-9]{9}$'),            -- PH mobile, 11 digits
  messenger   text check (messenger is null or messenger ~ '^[A-Za-z0-9.]{5,50}$'),  -- m.me/<username>
  updated_at  timestamptz not null default now()
);

alter table public.listing_contacts enable row level security;

create policy "Owners read own listing contact"
  on public.listing_contacts for select to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = (select auth.uid())));

create policy "Owners write own listing contact"
  on public.listing_contacts for insert to authenticated
  with check (exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = (select auth.uid())));

create policy "Owners update own listing contact"
  on public.listing_contacts for update to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = (select auth.uid())));

create table public.contact_reveals (
  id          bigint generated always as identity primary key,
  listing_id  uuid not null references public.listings (id) on delete cascade,
  viewer_id   uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index contact_reveals_listing_idx on public.contact_reveals (listing_id);

alter table public.contact_reveals enable row level security;

create policy "Owners see reveals of own listings"
  on public.contact_reveals for select to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = (select auth.uid())));

-- One listing's contact, for tenants. Logs the reveal.
create or replace function public.get_listing_contact(p_listing_id uuid)
returns table (phone text, messenger text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.listings l where l.id = p_listing_id and l.is_active) then
    raise exception 'VOUCH_LISTING_NOT_FOUND: listing % is not available', p_listing_id using errcode = 'P0002';
  end if;
  insert into public.contact_reveals (listing_id, viewer_id) values (p_listing_id, (select auth.uid()));
  return query select c.phone, c.messenger from public.listing_contacts c where c.listing_id = p_listing_id;
end;
$$;

revoke all on function public.get_listing_contact(uuid) from public;
grant execute on function public.get_listing_contact(uuid) to anon, authenticated;

-- Single listing with its zone for a destination + traffic level (detail page).
create or replace function public.get_listing(
  p_id uuid,
  p_destination text default 'nuvali',
  p_traffic public.traffic_level default 'normal'
)
returns table (
  id uuid, title text, kind public.listing_kind, barangay text,
  lat double precision, lng double precision, price_monthly integer,
  utilities public.utilities_mode, amenities text[], curfew_time time,
  gender_only public.gender_rule, move_in_terms text, total_slots smallint,
  available_slots smallint, photos text[], verified boolean,
  zone public.commute_zone, has_contact boolean, created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    l.id, l.title, l.kind, l.barangay,
    extensions.st_y(l.location::extensions.geometry),
    extensions.st_x(l.location::extensions.geometry),
    l.price_monthly, l.utilities, l.amenities, l.curfew_time, l.gender_only,
    l.move_in_terms, l.total_slots, l.available_slots, l.photos, l.verified,
    coalesce(
      (select z.zone from public.commute_zones z
        where z.destination = p_destination and z.traffic = p_traffic
          and extensions.st_covers(z.geom, l.location::extensions.geometry)
        order by array_position(array['green','orange','red']::public.commute_zone[], z.zone)
        limit 1),
      'red'),
    exists (select 1 from public.listing_contacts c where c.listing_id = l.id),
    l.created_at
  from public.listings l
  where l.id = p_id and (l.is_active or l.owner_id = (select auth.uid()));
$$;

grant execute on function public.get_listing(uuid, text, public.traffic_level) to anon, authenticated;

-- create_listing now takes contact details in the same transaction.
drop function public.create_listing(text, public.listing_kind, text, double precision, double precision, integer, public.utilities_mode, text[], time, public.gender_rule, text, smallint, smallint);

create or replace function public.create_listing(
  p_title text,
  p_kind public.listing_kind,
  p_barangay text,
  p_lat double precision,
  p_lng double precision,
  p_price_monthly integer,
  p_utilities public.utilities_mode,
  p_amenities text[],
  p_curfew_time time,
  p_gender_only public.gender_rule,
  p_move_in_terms text,
  p_total_slots smallint,
  p_available_slots smallint,
  p_phone text,
  p_messenger text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'VOUCH_AUTH_REQUIRED: sign in before posting a listing' using errcode = '42501';
  end if;
  insert into public.listings (
    owner_id, title, kind, barangay, location, price_monthly, utilities, amenities,
    curfew_time, gender_only, move_in_terms, total_slots, available_slots
  ) values (
    (select auth.uid()), p_title, p_kind, p_barangay,
    extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
    p_price_monthly, p_utilities, coalesce(p_amenities, '{}'), p_curfew_time, p_gender_only,
    coalesce(nullif(p_move_in_terms, ''), '1 month advance, 1 month deposit'),
    p_total_slots, p_available_slots
  )
  returning id into v_id;

  insert into public.listing_contacts (listing_id, phone, messenger)
  values (v_id, p_phone, nullif(p_messenger, ''));

  return v_id;
end;
$$;

grant execute on function public.create_listing(text, public.listing_kind, text, double precision, double precision, integer, public.utilities_mode, text[], time, public.gender_rule, text, smallint, smallint, text, text) to authenticated;
