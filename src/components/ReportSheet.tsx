"use client";

import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { useUser } from "@/lib/useUser";
import { REPORT_REASON_LABEL, friendlyDbError, type ReportReason } from "@/lib/types";
import { EmailOtpForm } from "./EmailOtpForm";
import { ErrorNote, Pill, PrimaryButton } from "./ui";

export function ReportSheet({ listingId, onClose }: { listingId: string; onClose: () => void }) {
  const user = useUser();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const { error } = await getSupabase()
      .from("listing_reports")
      .insert({ listing_id: listingId, reason, details: details.trim() || null });
    setBusy(false);
    if (error) return setError(friendlyDbError("VOUCH-REPORT-001", error));
    setDone(true);
  }

  return (
    <div className="fixed inset-0 z-[700] flex items-end bg-black/40" onClick={onClose} data-testid="report-sheet">
      <div
        className="pop-in mx-auto max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-surface p-5"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Report this listing"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold">Report this listing</h2>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full text-xl text-muted hover:bg-line">
            ✕
          </button>
        </div>

        {done ? (
          <div className="py-6 text-center" data-testid="report-done">
            <p className="text-3xl">🙏</p>
            <p className="mt-2 font-bold">Thanks, we&apos;ll review it.</p>
            <p className="mt-1 text-sm text-muted">Listings reported by several tenants are hidden until checked.</p>
            <div className="mt-5">
              <PrimaryButton onClick={onClose}>Done</PrimaryButton>
            </div>
          </div>
        ) : user === undefined ? (
          <div className="mt-6 h-24 animate-pulse rounded-2xl bg-line" />
        ) : user === null ? (
          <div className="mt-4">
            <p className="mb-4 text-sm text-muted">Verify your email so we know reports come from real people.</p>
            <EmailOtpForm onVerified={() => undefined} submitLabel="Send code" />
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">What&apos;s wrong?</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(Object.keys(REPORT_REASON_LABEL) as ReportReason[]).map((r) => (
                <Pill key={r} active={reason === r} onClick={() => setReason(r)}>
                  {REPORT_REASON_LABEL[r]}
                </Pill>
              ))}
            </div>
            <label className="mt-4 block text-sm font-bold" htmlFor="report-details">
              Details <span className="font-normal text-muted">(optional)</span>
            </label>
            <textarea
              id="report-details"
              maxLength={500}
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="e.g. Asked me to send ₱1,000 via GCash before viewing"
              className="mt-2 w-full rounded-2xl border-2 border-line bg-card px-4 py-3 outline-none focus:border-brand"
            />
            <p className="text-right text-xs text-muted">{details.length}/500</p>
            <ErrorNote message={error} />
            <div className="mt-3">
              <PrimaryButton testId="submit-report" disabled={!reason || busy} onClick={submit}>
                {busy ? "Sending…" : "Send report"}
              </PrimaryButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
