-- Vouch core schema: listings with PostGIS location, precomputed commute zones,
-- listing photo storage, and row-level security.

create extension if not exists postgis with schema extensions;

-- ─── Enums ──────────────────────────────────────────────────────────
create type public.listing_kind as enum ('bedspace', 'solo_room', 'apartment');
create type public.utilities_mode as enum ('water_included', 'submetered_electric', 'all_in', 'none');
create type public.gender_rule as enum ('any', 'male', 'female');
create type public.traffic_level as enum ('normal', 'traffic', 'heavy');
create type public.commute_zone as enum ('green', 'orange', 'red');

-- ─── Listings ───────────────────────────────────────────────────────
create table public.listings (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid references auth.users (id) on delete cascade,  -- null = seeded sample
  title           text not null check (char_length(title) between 3 and 80),
  kind            public.listing_kind not null,
  barangay        text,
  location        extensions.geography(Point, 4326) not null,
  price_monthly   integer not null check (price_monthly between 500 and 200000),
  utilities       public.utilities_mode not null default 'none',
  amenities       text[] not null default '{}',
  curfew_time     time,                                  -- null = no curfew
  gender_only     public.gender_rule not null default 'any',
  move_in_terms   text not null default '1 month advance, 1 month deposit',
  total_slots     smallint not null check (total_slots between 1 and 50),
  available_slots smallint not null check (available_slots >= 0),
  photos          text[] not null default '{}',          -- storage object paths in bucket listing-photos
  verified        boolean not null default false,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint available_lte_total check (available_slots <= total_slots),
  constraint amenities_known check (
    amenities <@ array['wifi','free_water','cooking','visitors','aircon','parking','laundry']::text[]
  ),
  constraint photos_max check (coalesce(array_length(photos, 1), 0) <= 4)
);

create index listings_location_idx on public.listings using gist (location);
create index listings_owner_idx on public.listings (owner_id);

-- verified + updated_at are server-controlled, never trusted from the client.
create or replace function public.listings_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.owner_id is not null then
    new.verified := exists (
      select 1 from auth.users u
      where u.id = new.owner_id and u.email_confirmed_at is not null
    );
  end if;
  return new;
end;
$$;

create trigger listings_before_write
before insert or update on public.listings
for each row execute function public.listings_before_write();

alter table public.listings enable row level security;

create policy "Anyone can view active listings"
  on public.listings for select
  using (is_active or owner_id = (select auth.uid()));

create policy "Owners create their own listings"
  on public.listings for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "Owners update their own listings"
  on public.listings for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "Owners delete their own listings"
  on public.listings for delete to authenticated
  using (owner_id = (select auth.uid()));

-- ─── Commute zones (precomputed polygons, read-only reference data) ─
create table public.commute_zones (
  destination text not null,
  traffic     public.traffic_level not null,
  zone        public.commute_zone not null,
  geom        extensions.geometry(MultiPolygon, 4326) not null,
  primary key (destination, traffic, zone)
);
create index commute_zones_geom_idx on public.commute_zones using gist (geom);

alter table public.commute_zones enable row level security;
create policy "Zones are public" on public.commute_zones for select using (true);

-- ─── Search: listings bucketed into the zone for a destination + traffic level ─
create or replace function public.search_listings(
  p_destination text,
  p_traffic public.traffic_level default 'normal',
  p_kind public.listing_kind default null,
  p_max_price integer default null
)
returns table (
  id uuid,
  title text,
  kind public.listing_kind,
  barangay text,
  lat double precision,
  lng double precision,
  price_monthly integer,
  utilities public.utilities_mode,
  amenities text[],
  curfew_time time,
  gender_only public.gender_rule,
  move_in_terms text,
  total_slots smallint,
  available_slots smallint,
  photos text[],
  verified boolean,
  zone public.commute_zone
)
language sql
stable
set search_path = ''
as $$
  select s.* from (
  select
    l.id, l.title, l.kind, l.barangay,
    extensions.st_y(l.location::extensions.geometry) as lat,
    extensions.st_x(l.location::extensions.geometry) as lng,
    l.price_monthly, l.utilities, l.amenities, l.curfew_time, l.gender_only,
    l.move_in_terms, l.total_slots, l.available_slots, l.photos, l.verified,
    coalesce(
      (select z.zone from public.commute_zones z
        where z.destination = p_destination
          and z.traffic = p_traffic
          and extensions.st_covers(z.geom, l.location::extensions.geometry)
        order by array_position(array['green','orange','red']::public.commute_zone[], z.zone)
        limit 1),
      'red'
    ) as zone
  from public.listings l
  where l.is_active
    and (p_kind is null or l.kind = p_kind)
    and (p_max_price is null or l.price_monthly <= p_max_price)
  ) s
  order by
    array_position(array['green','orange','red']::public.commute_zone[], s.zone),
    s.available_slots = 0,
    s.price_monthly;
$$;

grant execute on function public.search_listings(text, public.traffic_level, public.listing_kind, integer) to anon, authenticated;

-- Insert helper so the client can send plain lat/lng (avoids WKT handling in the browser).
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
  p_available_slots smallint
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
  return v_id;
end;
$$;

grant execute on function public.create_listing(text, public.listing_kind, text, double precision, double precision, integer, public.utilities_mode, text[], time, public.gender_rule, text, smallint, smallint) to authenticated;

-- ─── Storage: listing photos (public read, owner-folder write) ──────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Objects live at <user_id>/<listing_id>/<file>; users may only write inside their own folder.
create policy "Users upload listing photos to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users delete own listing photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
