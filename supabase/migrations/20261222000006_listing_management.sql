-- Listing management: per-bed pricing, and no deleting a listing that is under review.

-- ─── 1. Per-bed pricing ─────────────────────────────────────────────
-- bed_prices: [] (one price for every bed) or 2–4 entries like {"label":"Upper bunk","price":2800}.
-- price_monthly is kept equal to the cheapest bed, so search, budget filters and sorting are unchanged.
create function public.bed_prices_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'array'
    and (jsonb_array_length(p) = 0 or jsonb_array_length(p) between 2 and 4)
    and not exists (
      select 1 from jsonb_array_elements(p) e
      where case
        when jsonb_typeof(e) <> 'object' then true
        when coalesce(jsonb_typeof(e -> 'label'), '') <> 'string' then true
        when coalesce(jsonb_typeof(e -> 'price'), '') <> 'number' then true
        when (select count(*) from jsonb_object_keys(e)) <> 2 then true
        when char_length(btrim(e ->> 'label')) not between 1 and 30 then true
        when (e ->> 'price')::numeric <> trunc((e ->> 'price')::numeric) then true
        when (e ->> 'price')::numeric not between 500 and 200000 then true
        else false
      end
    )
    -- labels must be distinct (case-insensitive)
    and (
      jsonb_typeof(p) <> 'array'
      or (select count(distinct lower(btrim(e ->> 'label'))) from jsonb_array_elements(p) e) = jsonb_array_length(p)
    );
$$;

alter table public.listings
  add column bed_prices jsonb not null default '[]'::jsonb,
  add constraint bed_prices_valid check (public.bed_prices_valid(bed_prices)),
  add constraint bed_prices_bedspace_only check (kind = 'bedspace' or bed_prices = '[]'::jsonb);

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
  -- App users (anon/authenticated JWTs) can never clear a flag. Admins via the dashboard/SQL
  -- (no JWT) or service_role can. current_user is useless here: this function is security definer.
  if tg_op = 'UPDATE' and old.flagged and not new.flagged
     and coalesce(nullif(current_setting('request.jwt.claims', true), '')::json->>'role', '') in ('authenticated', 'anon') then
    new.flagged := true;
  end if;
  if tg_op = 'INSERT' then
    new.flagged := false;
  end if;
  -- Cheapest bed is the listing's headline price. Invalid input is left for the check constraint to reject.
  if public.bed_prices_valid(new.bed_prices) and jsonb_array_length(new.bed_prices) > 0 then
    new.price_monthly := (select min((e ->> 'price')::integer) from jsonb_array_elements(new.bed_prices) e);
  end if;
  return new;
end;
$$;

-- ─── 2. Listings under review can't be deleted by their owner ───────
-- Otherwise a reported scammer could erase the listing and its reports.
drop policy "Owners delete their own listings" on public.listings;
create policy "Owners delete their own listings"
  on public.listings for delete to authenticated
  using (owner_id = (select auth.uid()) and not flagged);

-- ─── 3. RPCs return bed_prices; create_listing accepts it ───────────
drop function public.search_listings(text, public.traffic_level, public.listing_kind, integer);

create function public.search_listings(
  p_destination text,
  p_traffic public.traffic_level default 'normal',
  p_kind public.listing_kind default null,
  p_max_price integer default null
)
returns table (
  id uuid, title text, kind public.listing_kind, barangay text,
  lat double precision, lng double precision, price_monthly integer,
  utilities public.utilities_mode, amenities text[], curfew_time time,
  gender_only public.gender_rule, move_in_terms text, total_slots smallint,
  available_slots smallint, photos text[], verified boolean, zone public.commute_zone,
  bed_prices jsonb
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
    ) as zone,
    l.bed_prices
  from public.listings l
  where l.is_active and not l.flagged
    and (p_kind is null or l.kind = p_kind)
    and (p_max_price is null or l.price_monthly <= p_max_price)
  ) s
  order by
    array_position(array['green','orange','red']::public.commute_zone[], s.zone),
    s.available_slots = 0,
    s.price_monthly;
$$;

grant execute on function public.search_listings(text, public.traffic_level, public.listing_kind, integer) to anon, authenticated;

drop function public.get_listing(uuid, text, public.traffic_level);

create function public.get_listing(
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
  zone public.commute_zone, has_contact boolean, created_at timestamptz,
  is_mine boolean, flagged boolean, bed_prices jsonb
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
    l.created_at,
    coalesce(l.owner_id = (select auth.uid()), false),
    l.flagged,
    l.bed_prices
  from public.listings l
  where l.id = p_id and ((l.is_active and not l.flagged) or l.owner_id = (select auth.uid()));
$$;

grant execute on function public.get_listing(uuid, text, public.traffic_level) to anon, authenticated;

drop function public.create_listing(text, public.listing_kind, text, double precision, double precision, integer, public.utilities_mode, text[], time, public.gender_rule, text, smallint, smallint, text, text);

create function public.create_listing(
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
  p_messenger text default null,
  p_bed_prices jsonb default '[]'::jsonb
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
    curfew_time, gender_only, move_in_terms, total_slots, available_slots, bed_prices
  ) values (
    (select auth.uid()), p_title, p_kind, p_barangay,
    extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
    p_price_monthly, p_utilities, coalesce(p_amenities, '{}'), p_curfew_time, p_gender_only,
    coalesce(nullif(p_move_in_terms, ''), '1 month advance, 1 month deposit'),
    p_total_slots, p_available_slots, coalesce(p_bed_prices, '[]'::jsonb)
  )
  returning id into v_id;

  insert into public.listing_contacts (listing_id, phone, messenger)
  values (v_id, p_phone, nullif(p_messenger, ''));

  return v_id;
end;
$$;

revoke all on function public.create_listing(text, public.listing_kind, text, double precision, double precision, integer, public.utilities_mode, text[], time, public.gender_rule, text, smallint, smallint, text, text, jsonb) from public, anon;
grant execute on function public.create_listing(text, public.listing_kind, text, double precision, double precision, integer, public.utilities_mode, text[], time, public.gender_rule, text, smallint, smallint, text, text, jsonb) to authenticated;
