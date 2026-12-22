-- Trust & safety:
--  1. Contact reveals require a signed-in (email-verified) tenant and are rate-limited per tenant.
--  2. Tenants can report listings; 3 distinct reporters auto-hide a listing for review.

-- ─── 1. Contact reveal: auth + per-tenant daily limit ───────────────
create or replace function public.get_listing_contact(p_listing_id uuid)
returns table (phone text, messenger text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_daily_limit constant int := 20;  -- distinct listings per tenant per 24h
begin
  if v_uid is null then
    raise exception 'VOUCH_AUTH_REQUIRED: verify your email to see contact details' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.listings l where l.id = p_listing_id and l.is_active and not l.flagged
  ) and not exists (
    select 1 from public.listings l where l.id = p_listing_id and l.owner_id = v_uid
  ) then
    raise exception 'VOUCH_LISTING_NOT_FOUND: listing % is not available', p_listing_id using errcode = 'P0002';
  end if;

  -- Re-opening a number you already revealed is free; new listings count toward the limit.
  if not exists (
    select 1 from public.contact_reveals r
    where r.listing_id = p_listing_id and r.viewer_id = v_uid
  ) then
    if (
      select count(distinct r.listing_id) from public.contact_reveals r
      where r.viewer_id = v_uid and r.created_at > now() - interval '24 hours'
    ) >= v_daily_limit then
      raise exception 'VOUCH_RATE_LIMITED: you can view % new landlord numbers per day', v_daily_limit
        using errcode = 'P0001';
    end if;
    insert into public.contact_reveals (listing_id, viewer_id) values (p_listing_id, v_uid);
  end if;

  return query select c.phone, c.messenger from public.listing_contacts c where c.listing_id = p_listing_id;
end;
$$;

revoke all on function public.get_listing_contact(uuid) from public, anon;
grant execute on function public.get_listing_contact(uuid) to authenticated;

create index if not exists contact_reveals_viewer_idx on public.contact_reveals (viewer_id, created_at);

-- ─── 2. Reports ─────────────────────────────────────────────────────
alter table public.listings add column flagged boolean not null default false;

create type public.report_reason as enum ('reservation_fee', 'fake_photos', 'already_taken', 'wrong_price', 'other');

create table public.listing_reports (
  id          bigint generated always as identity primary key,
  listing_id  uuid not null references public.listings (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason      public.report_reason not null,
  details     text check (details is null or char_length(details) <= 500),
  created_at  timestamptz not null default now(),
  unique (listing_id, reporter_id)
);

alter table public.listing_reports enable row level security;

create policy "Signed-in users report listings as themselves"
  on public.listing_reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and not exists (select 1 from public.listings l where l.id = listing_id and l.owner_id = (select auth.uid()))
  );

create policy "Reporters see their own reports"
  on public.listing_reports for select to authenticated
  using (reporter_id = (select auth.uid()));

-- Auto-hide after 3 distinct reporters. Only a Supabase admin can clear `flagged`.
create or replace function public.listing_reports_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.listing_reports r where r.listing_id = new.listing_id) >= 3 then
    update public.listings set flagged = true where id = new.listing_id;
  end if;
  return new;
end;
$$;

create trigger listing_reports_after_insert
after insert on public.listing_reports
for each row execute function public.listing_reports_after_insert();

-- Owners must not be able to clear `flagged` themselves.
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
  return new;
end;
$$;

-- Flagged listings disappear from public search and detail (owners still see their own).
drop policy "Anyone can view active listings" on public.listings;
create policy "Anyone can view active listings"
  on public.listings for select
  using ((is_active and not flagged) or owner_id = (select auth.uid()));

create or replace function public.search_listings(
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
  available_slots smallint, photos text[], verified boolean, zone public.commute_zone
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
  where l.is_active and not l.flagged
    and (p_kind is null or l.kind = p_kind)
    and (p_max_price is null or l.price_monthly <= p_max_price)
  ) s
  order by
    array_position(array['green','orange','red']::public.commute_zone[], s.zone),
    s.available_slots = 0,
    s.price_monthly;
$$;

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
  is_mine boolean, flagged boolean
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
    l.flagged
  from public.listings l
  where l.id = p_id and ((l.is_active and not l.flagged) or l.owner_id = (select auth.uid()));
$$;

grant execute on function public.get_listing(uuid, text, public.traffic_level) to anon, authenticated;
