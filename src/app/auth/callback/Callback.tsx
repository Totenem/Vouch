"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { describeError } from "@/lib/types";

// Magic-link landing: exchange the ?code for a session, then continue to ?next.
export default function Callback() {
  const params = useSearchParams();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const next = params.get("next");
    const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/landlord/rooms";
    const linkError = params.get("error_description");
    if (linkError) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- surfacing the link's error once
      setError(`${linkError} (VOUCH-AUTH-010)`);
      return;
    }
    const code = params.get("code");
    const sb = getSupabase();
    const done = code ? sb.auth.exchangeCodeForSession(code) : sb.auth.getSession();
    done.then(({ error }) => {
      if (error) setError(describeError("VOUCH-AUTH-011", error));
      else router.replace(safeNext);
    });
  }, [params, router]);

  return (
    <main className="mx-auto w-full max-w-md px-5 pt-24 text-center">
      {error ? (
        <>
          <p className="text-xl font-extrabold">That link didn&apos;t work</p>
          <p className="mt-2 text-sm text-muted">{error}</p>
          <p className="mt-2 text-sm text-muted">
            Links expire after 10 minutes and only work in the browser you requested them from. Use the 6-digit code
            instead, or request a new one.
          </p>
          <Link href="/landlord/rooms" className="mt-6 inline-block font-bold text-brand-dark">
            Back to sign in
          </Link>
        </>
      ) : (
        <p className="text-lg font-bold text-muted">Signing you in…</p>
      )}
    </main>
  );
}
