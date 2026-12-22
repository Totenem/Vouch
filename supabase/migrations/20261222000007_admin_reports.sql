-- Admin review of reported listings.
-- An admin is a user whose app_metadata has {"role":"admin"}. Only the service role or SQL can set
-- app_metadata (users can edit user_metadata, never app_metadata), so nobody can make themselves admin:
--   update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}' where email = '…';

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid()) and u.raw_app_meta_data ->> 'role' = 'admin'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ─── Report resolution ──────────────────────────────────────────────
create type public.report_resolution as enum ('dismissed', 'confirmed');

alter table public.listing_reports
  add column resolved_at timestamptz,
  add column resolution public.report_resolution,
  add column resolved_by uuid references auth.users (id) on delete set null,
  add constraint resolution_complete check ((resolved_at is null) = (resolution is null));

create index listing_reports_open_idx on public.listing_reports (listing_id) where resolved_at is null;

-- Only open reports count toward the auto-hide, so a restored listing isn't re-hidden by old reports.
create or replace function public.listing_reports_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.listing_reports r
      where r.listing_id = new.listing_id and r.resolved_at is null) >= 3 then
    update public.listings set flagged = true where id = new.listing_id;
  end if;
  return new;
end;
$$;

-- Admins are the one kind of app user who may clear a flag.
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
  -- App users (anon/authenticated JWTs) can never clear a flag, unless they are an admin.
  -- Dashboard/SQL (no JWT) and service_role can. current_user is useless here: security definer.
  if tg_op = 'UPDATE' and old.flagged and not new.flagged
     and coalesce(nullif(current_setting('request.jwt.claims', true), '')::json->>'role', '') in ('authenticated', 'anon')
     and not public.is_admin() then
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

-- ─── Admin RPCs ─────────────────────────────────────────────────────
-- Listings with open reports, or currently hidden by reports, newest activity first.
create function public.admin_list_reports()
returns table (
  listing_id uuid, title text, kind public.listing_kind, barangay text, price_monthly integer,
  photos text[], flagged boolean, is_active boolean, owner_email text, owner_phone text,
  open_reports integer, last_report_at timestamptz, reports jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'VOUCH_ADMIN_ONLY: admins only' using errcode = '42501';
  end if;
  return query
  select
    l.id, l.title, l.kind, l.barangay, l.price_monthly, l.photos, l.flagged, l.is_active,
    u.email::text, c.phone,
    count(r.id) filter (where r.resolved_at is null)::integer,
    max(r.created_at),
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', r.id, 'reason', r.reason, 'details', r.details, 'created_at', r.created_at,
          'reporter_email', ru.email
        ) order by r.created_at desc
      ) filter (where r.id is not null and r.resolved_at is null),
      '[]'::jsonb
    )
  from public.listings l
  join public.listing_reports r on r.listing_id = l.id
  left join auth.users u on u.id = l.owner_id
  left join auth.users ru on ru.id = r.reporter_id
  left join public.listing_contacts c on c.listing_id = l.id
  group by l.id, u.email, c.phone
  having count(r.id) filter (where r.resolved_at is null) > 0
  order by l.flagged desc, max(r.created_at) desc;
end;
$$;

-- restore: reports were wrong. Dismiss them and show the listing again.
-- hide:    take the listing down now (fewer than 3 reports), keep reports open.
-- confirm: it's a scam. Keep it hidden and off (owner can't delete or re-show it), close the reports.
create function public.admin_resolve_listing(p_listing_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'VOUCH_ADMIN_ONLY: admins only' using errcode = '42501';
  end if;
  if not exists (select 1 from public.listings where id = p_listing_id) then
    raise exception 'VOUCH_LISTING_NOT_FOUND: no listing %', p_listing_id using errcode = 'P0002';
  end if;

  if p_action = 'restore' then
    update public.listing_reports
      set resolved_at = now(), resolution = 'dismissed', resolved_by = (select auth.uid())
      where listing_id = p_listing_id and resolved_at is null;
    update public.listings set flagged = false where id = p_listing_id;
  elsif p_action = 'hide' then
    update public.listings set flagged = true where id = p_listing_id;
  elsif p_action = 'confirm' then
    update public.listing_reports
      set resolved_at = now(), resolution = 'confirmed', resolved_by = (select auth.uid())
      where listing_id = p_listing_id and resolved_at is null;
    update public.listings set flagged = true, is_active = false where id = p_listing_id;
  else
    raise exception 'VOUCH_BAD_ACTION: unknown action %', p_action using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.admin_list_reports() from public, anon;
revoke all on function public.admin_resolve_listing(uuid, text) from public, anon;
grant execute on function public.admin_list_reports() to authenticated;
grant execute on function public.admin_resolve_listing(uuid, text) to authenticated;
