"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { broadcastAuth } from "@/lib/authBroadcast";
import { getSupabase } from "@/lib/supabase/client";
import { describeError } from "@/lib/types";

// Magic-link and Google/Facebook landing: exchange the ?code for a session, tell the tab that
// started sign-in (BroadcastChannel), then continue to ?next — or close, when this is the pop-up.
export default function Callback() {
  const params = useSearchParams();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [signedInPopup, setSignedInPopup] = useState(false);

  useEffect(() => {
    const next = params.get("next");
    const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/landlord/rooms";
    const popup = params.get("popup") === "1";
    const linkError = params.get("error_description") ?? params.get("error");
    if (linkError) {
      const message = `${linkError} (VOUCH-AUTH-010)`;
      if (popup) broadcastAuth({ type: "error", message });
      // eslint-disable-next-line react-hooks/set-state-in-effect -- surfacing the link's error once
      setError(message);
      return;
    }
    // The Supabase client exchanges ?code itself while it initializes (detectSessionInUrl).
    // Exchanging it again here fails ("code verifier not found"), so wait for that result instead.
    const sb = getSupabase();
    const done = sb.auth.initialize().then(async ({ error }) => {
      if (error) return { error };
      const { data } = await sb.auth.getSession();
      // A ?code that produced no session is a failed sign-in; no code at all just moves on.
      return { error: data.session || !params.get("code") ? null : new Error("No session after sign-in") };
    });
    done.then(({ error }) => {
      if (error) {
        const message = describeError("VOUCH-AUTH-011", error);
        if (popup) broadcastAuth({ type: "error", message });
        setError(message);
        return;
      }
      broadcastAuth({ type: "signed-in" });
      if (popup) {
        setSignedInPopup(true);
        window.close(); // may be refused if the provider's page cut the opener link; the message below covers that
      } else {
        router.replace(safeNext);
      }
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
      ) : signedInPopup ? (
        <div data-testid="popup-signed-in">
          <p className="text-xl font-extrabold">You&apos;re signed in ✓</p>
          <p className="mt-2 text-sm text-muted">You can close this window and go back to Vouch.</p>
        </div>
      ) : (
        <p className="text-lg font-bold text-muted">Signing you in…</p>
      )}
    </main>
  );
}
