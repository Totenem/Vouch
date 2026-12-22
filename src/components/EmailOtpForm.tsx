"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { enabledProviders, onAuthBroadcast, type SocialProvider } from "@/lib/authBroadcast";
import { getSupabase } from "@/lib/supabase/client";
import { describeError } from "@/lib/types";
import { ErrorNote, PrimaryButton } from "./ui";

const RESEND_SECONDS = 60;
const PROVIDER_LABEL: Record<SocialProvider, string> = { google: "Google", facebook: "Facebook" };
const noSubscribe = () => () => {};

/**
 * Two-step email verification: send a 6-digit code, then verify it.
 * Calls onVerified once Supabase has a session.
 */
export function EmailOtpForm({
  onVerified,
  submitLabel = "Send code",
  nextPath = "/landlord/rooms",
}: {
  onVerified: () => void | Promise<void>;
  submitLabel?: string;
  nextPath?: string;
}) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [waitingFor, setWaitingFor] = useState<SocialProvider | null>(null);
  const userAgent = useSyncExternalStore(noSubscribe, () => navigator.userAgent, () => null);
  const providers = userAgent === null ? [] : enabledProviders(userAgent);

  // Sign-in finished in a pop-up, or via the emailed link in another tab of this browser:
  // carry on here. Only while this form is actually waiting for a sign-in.
  const waiting = stage === "code" || waitingFor !== null;
  const onVerifiedRef = useRef(onVerified);
  useEffect(() => {
    onVerifiedRef.current = onVerified;
  });
  useEffect(() => {
    if (!waiting) return;
    return onAuthBroadcast(async (msg) => {
      if (msg.type === "error") {
        setWaitingFor(null);
        setError(msg.message);
        return;
      }
      const sb = getSupabase();
      // Load the session the other window stored, and let useUser() listeners know.
      const { error } = await sb.auth.refreshSession();
      if (error) {
        setWaitingFor(null);
        setError(describeError("VOUCH-AUTH-021", error));
        return;
      }
      setWaitingFor(null);
      setBusy(true);
      try {
        await onVerifiedRef.current();
      } finally {
        setBusy(false);
      }
    });
  }, [waiting]);

  async function social(provider: SocialProvider) {
    setError(null);
    const sb = getSupabase();
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
    // Open the window inside the click so pop-up blockers allow it, then point it at the provider.
    const popup = window.open("about:blank", "vouch-oauth", "popup,width=480,height=700");
    if (!popup) {
      // Pop-ups blocked: fall back to a full-page redirect (unsaved page state is lost).
      const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo } });
      if (error) setError(describeError("VOUCH-AUTH-020", error));
      return;
    }
    setWaitingFor(provider);
    const { data, error } = await sb.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${redirectTo}&popup=1`, skipBrowserRedirect: true },
    });
    if (error || !data.url) {
      popup.close();
      setWaitingFor(null);
      setError(describeError("VOUCH-AUTH-020", error ?? new Error("No sign-in URL returned")));
      return;
    }
    popup.location.href = data.url;
  }

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  async function sendCode() {
    setBusy(true);
    setError(null);
    const { error } = await getSupabase().auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: {
        shouldCreateUser: true,
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
      },
    });
    setBusy(false);
    if (error) {
      setError(describeError("VOUCH-AUTH-001", error));
      return;
    }
    setStage("code");
    setCooldown(RESEND_SECONDS);
  }

  async function verify() {
    setBusy(true);
    setError(null);
    const { error } = await getSupabase().auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: "email",
    });
    if (error) {
      setBusy(false);
      setError(describeError("VOUCH-AUTH-002", error));
      return;
    }
    try {
      await onVerified();
    } finally {
      setBusy(false);
    }
  }

  if (waitingFor) {
    return (
      <div className="rounded-2xl bg-card p-5 text-center" data-testid="social-waiting">
        <p className="font-bold">Finish signing in with {PROVIDER_LABEL[waitingFor]}</p>
        <p className="mt-1 text-sm text-muted">Use the window that just opened. This page continues on its own.</p>
        <button type="button" className="mt-3 text-sm font-semibold text-muted" onClick={() => setWaitingFor(null)}>
          Cancel
        </button>
      </div>
    );
  }

  if (stage === "email") {
    return (
      <>
      {providers.length > 0 && (
        <div className="mb-5" data-testid="social-sign-in">
          <div className="flex flex-col gap-2">
            {providers.map((p) => (
              <button
                key={p}
                type="button"
                data-testid={`sign-in-${p}`}
                onClick={() => social(p)}
                className="tap flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-line bg-card py-3.5 font-bold"
              >
                {p === "google" ? <GoogleMark /> : <FacebookMark />}
                Continue with {PROVIDER_LABEL[p]}
              </button>
            ))}
          </div>
          <div className="mt-5 flex items-center gap-3 text-xs font-semibold text-muted">
            <span className="h-px flex-1 bg-line" />
            or use your email
            <span className="h-px flex-1 bg-line" />
          </div>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (emailValid && !busy) sendCode();
        }}
      >
        <label className="block text-sm font-bold" htmlFor="otp-email">
          Email address
        </label>
        <input
          id="otp-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-2 w-full rounded-2xl border-2 border-line bg-card px-4 py-3.5 text-[17px] outline-none focus:border-brand"
        />
        <p className="mt-2 text-xs text-muted">We&apos;ll email you a 6-digit code. No password, no fees.</p>
        <p className="mt-2 text-xs text-muted" data-testid="consent-note">
          By continuing you agree to the{" "}
          <Link href="/terms" target="_blank" className="font-semibold underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" target="_blank" className="font-semibold underline">
            Privacy Policy
          </Link>
          .
        </p>
        <ErrorNote message={error} />
        <div className="mt-4">
          <PrimaryButton type="submit" disabled={!emailValid || busy} testId="send-code">
            {busy ? "Sending…" : submitLabel}
          </PrimaryButton>
        </div>
      </form>
      </>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === 6 && !busy) verify();
      }}
    >
      <p className="text-[15px]">
        We sent a 6-digit code to <strong>{email.trim().toLowerCase()}</strong>.
      </p>
      <div
        className="mt-3 flex gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900"
        data-testid="spam-note"
      >
        <span aria-hidden>📬</span>
        <span>
          Can&apos;t find it? Check your <strong>Spam</strong> or <strong>Promotions</strong> folder. It can take a
          minute to arrive.
        </span>
      </div>
      <label className="mt-4 block text-sm font-bold" htmlFor="otp-code">
        6-digit code
      </label>
      <input
        id="otp-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="••••••"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
        className="mt-2 w-full rounded-2xl border-2 border-line bg-card px-4 py-3.5 text-center font-mono text-3xl font-extrabold tracking-[0.5em] outline-none focus:border-brand"
      />
      <ErrorNote message={error} />
      <div className="mt-4">
        <PrimaryButton type="submit" disabled={code.length !== 6 || busy} testId="verify-code">
          {busy ? "Verifying…" : "Verify"}
        </PrimaryButton>
      </div>
      <div className="mt-3 flex justify-between text-sm">
        <button type="button" className="font-semibold text-muted" onClick={() => setStage("email")}>
          Change email
        </button>
        <button
          type="button"
          className="font-semibold text-brand-dark disabled:text-muted"
          disabled={cooldown > 0 || busy}
          onClick={sendCode}
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
        </button>
      </div>
    </form>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 48 48">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function FacebookMark() {
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="12" fill="#1877F2" />
      <path fill="#fff" d="M15.1 12.6l.4-2.7h-2.6V8.2c0-.7.4-1.5 1.5-1.5h1.2V4.4s-1.1-.2-2.1-.2c-2.2 0-3.6 1.3-3.6 3.7v2h-2.4v2.7h2.4V19h2.9v-6.4h2.3z" />
    </svg>
  );
}
