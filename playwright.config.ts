import { execSync } from "node:child_process";
import { defineConfig, devices } from "@playwright/test";

// Admin tests promote a user with the local stack's service-role key. Read it once here, in the main
// process, so workers inherit it: running `supabase status` inside a worker blocks its event loop
// long enough for pooled keep-alive sockets to die ("fetch failed"). CI sets the variable itself.
if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
  try {
    const out = execSync("npx supabase status -o json", { stdio: ["ignore", "pipe", "ignore"] }).toString();
    const j = JSON.parse(out.slice(out.indexOf("{")));
    const key = j.SERVICE_ROLE_KEY || j.SECRET_KEY;
    if (key) process.env.SUPABASE_SERVICE_ROLE_KEY = key;
  } catch {
    // No local stack (e.g. the Docker runner): admin tests will say VOUCH-TEST-001.
  }
}

// Runs against an already-running app (`npm run dev` locally, or the `app` service in docker-compose).
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "mobile-chromium", use: { ...devices["Pixel 7"] } }],
});
