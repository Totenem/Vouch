# Vouch

Map-first rental and bedspace marketplace for Calamba, Laguna. Find rooms by commute time to Nuvali, Tagaytay, Manila / Alabang, UPLB or Canlubang. All-in prices, per-bed availability, email-verified landlords, no reservation fees.

Product plan: [vouch_product_engineering_build_plan.md](vouch_product_engineering_build_plan.md)

## Stack

- **App:** Next.js 16 (App Router, Cache Components) + TypeScript + Tailwind 4, mobile-first
- **Backend:** Supabase: Postgres 17 + PostGIS, Auth (6-digit email OTP / magic link), Storage (`listing-photos`)
- **Map:** Leaflet + OpenStreetMap, with precomputed GeoJSON commute zones in `public/zones/`
- **Tests:** Playwright, on the host or in Docker

## Run locally

Needs Node 24 and Docker running.

```bash
npm install
npm run db:start        # local Supabase: Postgres+PostGIS, Auth, Storage, Mailpit (first run pulls images)
npm run dev             # http://localhost:3000
```

`.env.development.local` (gitignored) points `npm run dev` at the local stack. Create it once:

```bash
NEXT_PUBLIC_SUPABASE_PROXY=1
SUPABASE_INTERNAL_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<PUBLISHABLE_KEY from `npx supabase status`>
```

| Local URL | What |
| :--- | :--- |
| http://localhost:3000 | App |
| http://127.0.0.1:54323 | Supabase Studio (tables, auth users, storage) |
| http://127.0.0.1:54324 | Mailpit: every OTP email sent locally |

`npm run db:reset` re-applies migrations and seeds 18 sample Calamba listings.

## Tests

```bash
npm run test:e2e        # Playwright on the host, against `npm run dev`
npm run test:docker     # production build + Playwright, both in Docker
```

The tests read OTP codes from the Mailpit API, so sign-in runs for real with no mocking.

| Spec | Covers |
| :--- | :--- |
| `tenant-onboarding` | 3-screen tenant flow, progress bar, map with green/orange/red zone layers |
| `commute-traffic-filter` | destination + traffic switches swap polygons and listing zone badges |
| `landlord-60s-listing` | 4-step wizard, photos, email OTP, live on the map with the Verified badge |
| `realtime-slot-update` | `−` / `+` on My Rooms updates "1 of 4 beds open" for tenants |
| `listing-contact` | detail page, Show contact (Call / Text / Messenger), numbers not readable through the public API, landlord sees view count |
| `wizard-validation` | every wizard button, disabled states, price/stepper limits, photos 2–4, phone/Messenger checks, Back keeps answers |
| `auth-otp` | invalid email, wrong code, resend cooldown, change email, sign out/in, magic-link errors, open-redirect guard |
| `map-and-detail` | filters, empty state, bad URL params, pin select, failed-load retry, back/forward, slots 0/max, hide/show |
| `trust-safety` | verify-to-reveal, 20/day reveal limit, owner view, report flow, 3 reports auto-hide |
| `edit-listing` | edit price/rules/contact/photos, photo min and storage cleanup, slot clamping, unsaved edits discarded, non-owners blocked (UI + API) |
| `listing-management` | per-bed pricing (wizard, edit, DB validation, budget uses cheapest bed), moving the pin, delete with confirm + photo cleanup, flagged listings can't be deleted |
| `social-sign-in` | Google/Facebook pop-up (PKCE request, waiting state, cancel), pop-up hand-off back to the page, wizard publishes after pop-up sign-in, provider errors, pop-up-blocked fallback, in-app browser hides Google, emailed link regression |
| `site-pages` | landing CTAs, safety block, FAQ, footer/support links, Privacy Policy and Terms content, consent links open in a new tab, Open Graph tags + 1200×630 preview image, no sideways scroll |
| `admin-reports` | admin restores / hides / confirms reported listings, old reports stop counting after restore, owners can't undo a confirmation, non-admins refused in UI + API (incl. self-set user_metadata) |
| `api-security` | RLS and constraints hit directly: anon writes, cross-landlord edits, verified forgery, storage isolation |

Every spec fails on any uncaught browser error ([tests/e2e/fixtures.ts](tests/e2e/fixtures.ts)). `npm run test:e2e:fresh` resets the local DB first (tests add listings).

CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs lint, typecheck, zone-sync, build and the full E2E suite on every PR and push to `main`; both jobs are required to merge.

## Commute zones

`npm run zones` regenerates `public/zones/*.geojson` and `supabase/migrations/20261222000002_commute_zones.sql` from [src/data/destinations.json](src/data/destinations.json). The map and the database read the same polygons.

The zones are **heuristic** for now: estimated reach from typical speed and a traffic factor (normal 1.0, traffic 0.65, heavy 0.35), stretched along the SLEX corridor. To swap in real isochrones (for example openrouteservice), keep the file names and zone keys and nothing else needs to change.

## Database & deploys

- Migrations: `supabase/migrations/`. Seed (local only): `supabase/seed.sql`.
- **The repo is linked to the hosted Supabase project through GitHub.** Pushing migrations to `main` applies them to the hosted database.
- Email templates: `supabase/templates/`. Used locally automatically; paste them into the hosted dashboard yourself.

## Admin: reviewing reports

`/admin` lists listings with open reports. Each one shows the reasons, the reporters, and the owner's email and phone. There are three actions:

- **Restore:** dismiss the reports and show the listing again.
- **Hide now:** take the listing down before it reaches 3 reports.
- **Confirm problem:** keep it hidden for good. Its owner can't show it again or delete it.

Only open reports count toward the 3-report auto-hide.

To make someone an admin, have them sign in to Vouch once, then run this in the Supabase SQL editor:

```sql
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}'
where email = 'philippinesvouch@gmail.com';
```

Only SQL or the service role can set `app_metadata`. Users can't grant it to themselves.

## Google & Facebook sign-in

Buttons only appear for providers listed in `NEXT_PUBLIC_AUTH_PROVIDERS` (e.g. `google,facebook`), set at build time. Turn a provider on in this order:

1. **Google:** in Google Cloud Console, open APIs & Services > Credentials and create an OAuth client (Web). Add the redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`.
2. **Facebook:** at developers.facebook.com, create an app with Facebook Login. Use the same redirect URI. Going live requires the Privacy Policy URL (`/privacy`).
3. In the Supabase dashboard, open Authentication > Sign In / Providers, enable the provider and paste its client ID and secret.
4. Add the provider to `NEXT_PUBLIC_AUTH_PROVIDERS` on the host and redeploy.

Sign-in opens in a pop-up so page state (like a landlord's draft photos) survives. When sign-in finishes, `/auth/callback` tells the waiting page over a `BroadcastChannel`. If pop-ups are blocked, it falls back to a full-page redirect. Google is hidden inside Facebook and Instagram in-app browsers, because Google refuses sign-in there.

## Error codes

Every user-facing error carries a `VOUCH-*` code that is also logged to the console (`[VOUCH-…]`):

- `AUTH`: OTP send and verify
- `LST`: publishing a listing
- `ROOMS`: My Rooms
- `DETAIL`: listing detail page
- `CONTACT`: revealing a landlord's contact
- `REPORT`: reporting a listing
- `EDIT`: editing a listing from My Rooms
- `ADMIN`: the reports review page
- `SEARCH`: map search
- `MAP`: zone loading
- `HEALTH`: `/api/health`
- `CFG`: missing environment variables
