-- Local/dev sample listings around Calamba, Laguna. NOT applied to the hosted project
-- (seed.sql only runs on `supabase db reset` / `supabase start` locally).
-- owner_id is null for samples; they are marked verified to demo the badge.

insert into public.listings
  (title, kind, barangay, location, price_monthly, utilities, amenities, curfew_time, gender_only, move_in_terms, total_slots, available_slots, verified)
values
  ('Crossing Bedspace near Checkpoint',     'bedspace',  'Crossing (Parian)', 'SRID=4326;POINT(121.1652 14.2112)', 2800, 'water_included',      '{wifi,cooking}',                 '22:00', 'female', '1 month advance, 1 month deposit', 4, 2, true),
  ('Real Ladies Dorm (Upper/Lower Bunk)',   'bedspace',  'Real',              'SRID=4326;POINT(121.1585 14.2128)', 3200, 'all_in',              '{wifi,free_water,cooking}',      '23:00', 'female', '1 month advance',                  6, 3, true),
  ('Canlubang Worker Bedspace',             'bedspace',  'Canlubang',         'SRID=4326;POINT(121.0935 14.2048)', 2500, 'submetered_electric', '{cooking,visitors}',             null,    'male',   '1 month deposit',                  8, 5, true),
  ('Canlubang Solo Room w/ CR',             'solo_room', 'Canlubang',         'SRID=4326;POINT(121.0880 14.2101)', 5500, 'submetered_electric', '{wifi,cooking,parking}',         null,    'any',    '1 month advance, 1 month deposit', 1, 1, true),
  ('Mayapa Studio Apartment',               'apartment', 'Mayapa',            'SRID=4326;POINT(121.1352 14.2155)', 9000, 'submetered_electric', '{wifi,parking,laundry}',         null,    'any',    '2 months deposit, 1 month advance', 1, 1, true),
  ('Turbina Bedspace near SLEX Exit',       'bedspace',  'Turbina',           'SRID=4326;POINT(121.1380 14.2075)', 3000, 'all_in',              '{wifi,free_water}',              '23:00', 'any',    '1 month advance, 1 month deposit', 4, 1, true),
  ('Pansol Room near Resorts',              'solo_room', 'Pansol',            'SRID=4326;POINT(121.1960 14.1770)', 4500, 'water_included',      '{wifi,visitors,cooking}',        null,    'any',    '1 month advance, 1 month deposit', 1, 1, true),
  ('Bucal Family Apartment (2BR)',          'apartment', 'Bucal',             'SRID=4326;POINT(121.1705 14.1905)',14000, 'submetered_electric', '{parking,laundry,cooking}',      null,    'any',    '2 months deposit, 1 month advance', 1, 1, true),
  ('Halang Shared Room for Students',       'bedspace',  'Halang',            'SRID=4326;POINT(121.1582 14.2030)', 2700, 'water_included',      '{wifi,cooking}',                 '21:00', 'any',    '1 month advance',                  3, 0, true),
  ('Lecheria Aircon Bedspace',              'bedspace',  'Lecheria',          'SRID=4326;POINT(121.1530 14.1980)', 3800, 'all_in',              '{wifi,aircon,free_water}',       '23:00', 'male',   '1 month advance, 1 month deposit', 4, 2, true),
  ('Paciano Rizal Solo Room',               'solo_room', 'Paciano Rizal',     'SRID=4326;POINT(121.1781 14.1990)', 5000, 'submetered_electric', '{wifi,cooking,visitors}',        null,    'any',    '1 month advance, 1 month deposit', 1, 1, true),
  ('Bagong Kalsada Apartment',              'apartment', 'Bagong Kalsada',    'SRID=4326;POINT(121.1702 14.2270)', 8500, 'submetered_electric', '{parking,cooking}',              null,    'any',    '1 month advance, 2 months deposit', 1, 1, true),
  ('Banlic Bedspace near Calamba Premiere', 'bedspace',  'Banlic',            'SRID=4326;POINT(121.1502 14.2352)', 2600, 'water_included',      '{cooking,visitors}',             null,    'female', '1 month advance',                  6, 4, true),
  ('Makiling Foothill Solo Room',           'solo_room', 'Makiling',          'SRID=4326;POINT(121.1650 14.1350)', 4200, 'all_in',              '{wifi,free_water,cooking}',      null,    'any',    '1 month advance, 1 month deposit', 1, 0, true),
  ('Real Condo-type Studio',                'apartment', 'Real',              'SRID=4326;POINT(121.1610 14.2148)',12000, 'submetered_electric', '{wifi,aircon,parking,laundry}',  null,    'any',    '2 months deposit, 1 month advance', 1, 1, true),
  ('Parian Budget Bedspace',                'bedspace',  'Parian',            'SRID=4326;POINT(121.1560 14.2160)', 2300, 'none',                '{cooking}',                      '22:00', 'male',   '1 month deposit',                  8, 6, true),
  ('Canlubang Near CIP Gate 2',             'bedspace',  'Canlubang',         'SRID=4326;POINT(121.0800 14.2150)', 2900, 'all_in',              '{wifi,free_water,cooking}',      null,    'any',    '1 month advance, 1 month deposit', 4, 2, true),
  ('Pansol Shared Room w/ Aircon',          'bedspace',  'Pansol',            'SRID=4326;POINT(121.2010 14.1745)', 3500, 'all_in',              '{wifi,aircon,free_water}',       '23:00', 'female', '1 month advance',                  2, 1, true);

-- Placeholder contacts for samples (0900 prefix: not a real mobile range in use for these demos).
insert into public.listing_contacts (listing_id, phone, messenger)
select id,
       '09000000' || lpad((row_number() over (order by created_at, title))::text, 3, '0'),
       case when kind = 'bedspace' then null else 'vouch.demo' end
from public.listings;
