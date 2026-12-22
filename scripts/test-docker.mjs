// Runs the E2E suite in Docker (app + Playwright containers) against the local Supabase stack.
// Passes the local service-role key (needed by the admin tests) through the environment only.
import { execSync, spawnSync } from "node:child_process";

const env = { ...process.env };
if (!env.SUPABASE_SERVICE_ROLE_KEY) {
  try {
    const out = execSync("npx supabase status -o json", { stdio: ["ignore", "pipe", "ignore"] }).toString();
    const j = JSON.parse(out.slice(out.indexOf("{")));
    env.SUPABASE_SERVICE_ROLE_KEY = j.SERVICE_ROLE_KEY || j.SECRET_KEY || "";
  } catch {
    console.error("[VOUCH-TEST-005] Local Supabase isn't running. Start it with `npx supabase start`.");
    process.exit(1);
  }
}

const run = (args) => spawnSync("docker", ["compose", "--profile", "test", ...args], { stdio: "inherit", env, shell: false });
const up = run(["up", "--build", "--exit-code-from", "playwright"]);
run(["down"]);
process.exit(up.status ?? 1);
