# Vouch — Product, UX & Engineering Build Plan

> **A Zillow-style, map-first rental and bedspacer marketplace starting in Calamba, Laguna.**  
> Designed with Duolingo-smooth onboarding, transparent all-in pricing, real-time bed availability, and a 3-zone commute simulator.

---

## 1. Vision & Positioning

* **App Name:** Vouch
* **Launch Market:** Calamba, Laguna (Canlubang, Real, Crossing, Pansol, Bucal, Turbina)
* **Primary Competitors:** Facebook Marketplace & local Barangay/University Groups (informal market), Lamudi / Carousell (broker-heavy portals)
* **Vouch's Edge:**
  1. **Hyperlocal Commute-First Discovery:** Search by actual travel time to **Nuvali**, **Tagaytay**, or **Manila / Alabang**—not just barangay names.
  2. **Built for Bedspaces & Small Landlords:** Per-bed slot tracking and a 60-second posting flow with zero SaaS bloat.
  3. **Scam-Resistant Trust (No Reservation Fees):** Simple email verification for MVP with zero upfront reservation fee traps.
  4. **Transparent All-In Pricing:** No hidden utility surprises or endless *"HM?"* comment threads.

---

## 2. Core MVP Features

### A. Calamba 3-Zone Commute Simulator
Users select their primary frequent destination and immediately see color-coded travel-time zones across Calamba on an interactive map:
* **Green Zone:** `0–20 mins`
* **Orange Zone:** `21–60 mins`
* **Red Zone:** `60+ mins`

**Traffic Simulation Toggle:**
* `Normal` — Base off-peak travel times
* `Traffic` — Moderate rush-hour expansion
* `Heavy Traffic` — Peak congestion multiplier (e.g., SLEX / Calamba Crossing / Tagaytay-Calamba Rd bottlenecks)

> **MVP Implementation Note:** Store precomputed GeoJSON isochrone/polygon layers for each destination (`Nuvali`, `Tagaytay`, `Manila`) × traffic level (`normal`, `traffic`, `heavy`). This gives **instant 0ms latency** and **$0 API cost** during MVP.

### B. Transparent "All-In" Pricing Card
Every listing card displays mandatory structured pricing and rules:
* Base Monthly Rent (₱)
* Utilities: `Water Included` / `Sub-metered Electric` / `All-In`
* Amenities & Rules Chips: `WiFi`, `Cooking Allowed (Allowed Magluto)`, `Visitors Allowed`, `No Curfew` / `Curfew Time`, `Gender-Only`
* Move-in Terms: e.g., `1 Month Advance, 1 Month Deposit`

### C. Real-Time Bed / Slot Availability
* Listings support unit-level (`Solo Room`, `Whole Apartment`) and **bed-level** (`Bedspace / Shared Room`) inventory.
* Example: `Room 204 — 2 of 4 beds open (Upper Bunk: ₱2,800 | Lower Bunk: ₱3,200)`
* Landlords update open slots with a single `+` / `-` tap.

### D. Simple Email Verification (No Reservation Fees)
* **No reservation fees** handled in-app for MVP to keep adoption frictionless.
* Landlords and tenants verify accounts via **6-digit Email OTP / Magic Link**.
* Verified listings display a clean green **Verified** checkmark badge.

---

## 3. Design System & Duolingo-Style Onboarding

### Visual Aesthetic
* **Style:** Minimalistic, high-whitespace, soft rounded corners (`rounded-2xl`), crisp sans-serif typography (`Inter` or `Plus Jakarta Sans`).
* **Color Palette:**
  * Background: `#F9FAFB` (soft off-white)
  * Cards / Surfaces: `#FFFFFF`
  * Primary Text: `#111827` (dark slate)
  * Commute Semantic Colors:
    * Green Zone: `#22C55E`
    * Orange Zone: `#F97316`
    * Red Zone: `#EF4444`

### Onboarding Principle (Duolingo Pattern)
**One question per screen · Large tappable cards · Persistent top progress bar · Zero clutter · Instant micro-feedback.**

### Tenant Flow (3 Screens, ~15 Seconds)
1. **Screen 1 — "Where do you usually go?"**
   * Tappable destination cards: `Nuvali`, `Tagaytay`, `Manila / Alabang`, `UPLB / Los Baños`, `Canlubang Industrial Parks`.
2. **Screen 2 — "What are you looking for?"**
   * Two large icon cards: `Bedspace / Shared Room` or `Whole Apartment / Solo Room`.
3. **Screen 3 — "Monthly budget & traffic check?"**
   * Clean all-in budget slider + default traffic mode (`Normal` / `Traffic` / `Heavy Traffic`) → drops straight onto the live **Vouch** Calamba map with zones painted.

### Landlord 60-Second Flow (4 Screens, No Dashboard)
1. **Screen 1:** "Tap your pin on the Calamba map" (GPS auto-locate or draggable pin).
2. **Screen 2:** "What are you renting out?" (`Bedspace` / `Solo Room` / `Apartment`) + quick stepper for **Total Slots / Available Now**.
3. **Screen 3:** "All-in price & house rules" (price input + tappable pill toggles: `WiFi`, `Free Water`, `Allowed Magluto`, `No Curfew`, `Male/Female Only`).
4. **Screen 4:** "Add 2–4 photos & verify email" → **Live!** (No complex SaaS dashboard—just a clean **My Rooms** screen with `+` / `-` buttons to update available beds).

---

## 4. Recommended Tech Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Frontend / App** | Next.js (App Router) + TypeScript + Tailwind CSS | Mobile-first PWA; shareable via Facebook links with zero app-store friction. |
| **Maps & Zones** | Leaflet or MapLibre GL JS + GeoJSON | Free, open-source, fast mobile rendering without heavy API billing. |
| **Database** | PostgreSQL + PostGIS | Native geospatial queries (`ST_Within`) for instant zone bucketing. |
| **Auth** | Email OTP / Magic Link (Resend / Nodemailer + Mailpit) | Lightweight verification; Mailpit captures emails locally during testing. |
| **Infrastructure** | Docker + Docker Compose | Identical environment across local dev, CI, and coding agent runs. |
| **E2E Testing** | Playwright (in Docker) | Automated workflow & UI verification for the coding agent. |

---

## 5. Docker + Playwright Architecture

Running Vouch and Playwright inside Docker Compose guarantees your coding agent tests against the **exact same database, PostGIS extension, Mailpit inbox, and Chromium binaries** every run.

```yaml
services:
  db:
    image: postgis/postgis:16-3.4-alpine
    environment:
      POSTGRES_USER: app
      POSTGRES_PASSWORD: app
      POSTGRES_DB: vouch_calamba
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d vouch_calamba"]
      interval: 5s
      timeout: 3s
      retries: 5

  mailpit:
    image: axllent/mailpit
    ports:
      - "8025:8025" # Web UI & REST API to read OTP emails in E2E tests
      - "1025:1025" # SMTP

  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgresql://app:app@db:5432/vouch_calamba
      SMTP_HOST: mailpit
      SMTP_PORT: 1025
    depends_on:
      db:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/api/health"]
      interval: 5s
      timeout: 3s
      retries: 10

  playwright:
    image: mcr.microsoft.com/playwright:v1.50.0-noble # Match @playwright/test version
    working_dir: /app
    ipc: host # Prevents Chromium OOM crashes in Docker
    depends_on:
      app:
        condition: service_healthy
    environment:
      BASE_URL: http://app:3000
      MAILPIT_API: http://mailpit:8025/api/v1
      CI: "true"
    volumes:
      - .:/app
      - ./playwright-report:/app/playwright-report
      - ./test-results:/app/test-results
    command: npx playwright test
```

### Key Playwright Rules for Coding Agent
* Pin the Docker image tag to match `@playwright/test` in `package.json`.
* Always keep `ipc: host` enabled to prevent `/dev/shm` Chromium crashes.
* Query the **Mailpit API** (`http://mailpit:8025/api/v1/messages`) inside Playwright tests to automatically extract email OTP codes without mocking auth.

---

## 6. E2E Test Specs (For Coding Agent)

1. **`tests/e2e/tenant-onboarding.spec.ts`**
   * Steps through the 3 Duolingo-style screens (`Nuvali` → `Bedspace` → Budget & Traffic).
   * Verifies progress bar advances per screen.
   * Asserts the Calamba map mounts with Green/Orange/Red GeoJSON zone layers.
2. **`tests/e2e/commute-traffic-filter.spec.ts`**
   * Switches destinations (`Nuvali`, `Tagaytay`, `Manila / Alabang`).
   * Toggles `Normal` → `Traffic` → `Heavy Traffic`.
   * Asserts zone polygons swap and listing zone badges update dynamically.
3. **`tests/e2e/landlord-60s-listing.spec.ts`**
   * Completes the 4-step landlord wizard (drops pin in Canlubang, sets `4` total beds / `2` available, enables `WiFi` + `Allowed Magluto`, submits email).
   * Fetches OTP from Mailpit API and completes verification.
   * Asserts the new listing appears live on the tenant map with the **Verified** badge.
4. **`tests/e2e/realtime-slot-update.spec.ts`**
   * Updates available beds from `2` to `1` via the `-` button on the landlord screen.
   * Reloads the tenant view and confirms the listing card shows `1 of 4 beds open`.

---

## 7. Phased Execution Roadmap

* **Phase 1 — Foundation & Docker (Days 1–3)**
  * Initialize Next.js + TypeScript + Tailwind + PostGIS + Mailpit + Playwright in `docker-compose.yml`.
  * Add `/api/health` and seed 15–20 realistic sample Calamba listings.
* **Phase 2 — Duolingo Onboarding & Map Zones (Days 4–8)**
  * Build the 3-screen tenant flow and minimalist design tokens.
  * Integrate Leaflet/MapLibre GL with precomputed GeoJSON polygons for **Nuvali**, **Tagaytay**, and **Manila** (`Normal / Traffic / Heavy Traffic`).
* **Phase 3 — Landlord 60-Second Flow & Real-Time Slots (Days 9–14)**
  * Build the 4-step listing wizard, email OTP verification via Mailpit/SMTP, and `+ / -` bed slot controls.
* **Phase 4 — E2E Verification & Calamba Pilot (Days 15–18)**
  * Run the full Playwright suite in Docker, polish mobile viewport responsiveness, and onboard the first 10 real Calamba landlords.