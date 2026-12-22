"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { describeError } from "@/lib/types";
import { ErrorNote, PrimaryButton } from "./ui";

const RESEND_SECONDS = 60;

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

  if (stage === "email") {
    return (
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
        <ErrorNote message={error} />
        <div className="mt-4">
          <PrimaryButton type="submit" disabled={!emailValid || busy} testId="send-code">
            {busy ? "Sending…" : submitLabel}
          </PrimaryButton>
        </div>
      </form>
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
