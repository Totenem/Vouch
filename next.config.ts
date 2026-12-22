import type { NextConfig } from "next";

// Where the Next server reaches Supabase. Local: the CLI stack on :54321.
// In docker-compose: http://host.docker.internal:54321.
const supabaseInternalUrl =
  process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";

const nextConfig: NextConfig = {
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Same-origin proxy to Supabase (used when NEXT_PUBLIC_SUPABASE_PROXY=1). Lets the browser,
  // and Playwright's browser inside Docker, reach Supabase through the app's own origin.
  async rewrites() {
    return [{ source: "/supabase/:path*", destination: `${supabaseInternalUrl}/:path*` }];
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }],
  },
};

export default nextConfig;
