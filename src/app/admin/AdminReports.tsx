"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { EmailOtpForm } from "@/components/EmailOtpForm";
import { ErrorNote } from "@/components/ui";
import { formatPhone } from "@/lib/contact";
import { getSupabase, photoUrl } from "@/lib/supabase/client";
import { KIND_LABEL, REPORT_REASON_LABEL, describeError, peso, type ListingKind, type ReportReason } from "@/lib/types";

type Report = { id: number; reason: ReportReason; details: string | null; created_at: string; reporter_email: string | null };
type Row = {
  listing_id: string;
  title: string;
  kind: ListingKind;
  barangay: string | null;
  price_monthly: number;
  photos: string[];
  flagged: boolean;
  is_active: boolean;
  owner_email: string | null;
  owner_phone: string | null;
  open_reports: number;
  last_report_at: string;
  reports: Report[];
};
type Action = "restore" | "hide" | "confirm";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function AdminReports() {
  const [state, setState] = useState<"loading" | "signed-out" | "denied" | "error" | "ready">("loading");
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = getSupabase();
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) return setState("signed-out");
    const { data, error } = await sb.rpc("admin_list_reports");
    if (error) {
      if (error.message.includes("VOUCH_ADMIN_ONLY")) return setState("denied");
      setError(describeError("VOUCH-ADMIN-001", error));
      return setState("error");
    }
    setRows((data as Row[]) ?? []);
    setState("ready");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    load();
  }, [load]);

  async function act(row: Row, action: Action) {
    setBusy(row.listing_id);
    setError(null);
    setDone(null);
    const { error } = await getSupabase().rpc("admin_resolve_listing", { p_listing_id: row.listing_id, p_action: action });
    setBusy(null);
    if (error) return setError(describeError("VOUCH-ADMIN-002", error));
    setDone(
      action === "restore"
        ? `Restored "${row.title}". Reports dismissed.`
        : action === "hide"
          ? `"${row.title}" is hidden while you review it.`
          : `"${row.title}" confirmed as a problem and kept hidden.`,
    );
    await load();
  }

  const shell = (children: React.ReactNode) => (
    <main className="mx-auto w-full max-w-2xl px-5 pb-16 pt-6">
      <div className="flex items-center justify-between">
        <Link href="/" className="text-xl font-extrabold tracking-tight">
          Vouch<span className="text-brand">.</span> <span className="text-sm font-bold text-muted">admin</span>
        </Link>
      </div>
      {children}
    </main>
  );

  if (state === "loading") return <div className="mx-auto mt-24 h-6 w-40 animate-pulse rounded bg-line" />;
  if (state === "signed-out")
    return shell(
      <>
        <h1 className="mb-6 mt-8 text-[26px] font-extrabold tracking-tight">Admin sign in</h1>
        <EmailOtpForm onVerified={load} nextPath="/admin" />
      </>,
    );
  if (state === "denied")
    return shell(
      <div className="mt-16 text-center" data-testid="admin-denied">
        <p className="text-xl font-extrabold">Admins only</p>
        <p className="mt-1 text-sm text-muted">This account doesn&apos;t have admin access.</p>
      </div>,
    );
  if (state === "error")
    return shell(
      <div className="mt-16 text-center">
        <p className="text-xl font-extrabold">Couldn&apos;t load reports</p>
        <ErrorNote message={error} />
        <button className="mt-4 font-bold text-brand-dark" onClick={() => load()}>
          Try again
        </button>
      </div>,
    );

  const hidden = rows.filter((r) => r.flagged).length;
  return shell(
    <>
      <h1 className="mt-6 text-[26px] font-extrabold tracking-tight">Reports</h1>
      <p className="text-sm text-muted" data-testid="admin-summary">
        {rows.length} {rows.length === 1 ? "listing" : "listings"} with open reports · {hidden} hidden
      </p>
      <ErrorNote message={error} />
      {done && (
        <p className="pop-in mt-3 rounded-xl bg-brand-soft px-3 py-2 text-sm font-bold text-brand-dark" data-testid="admin-done">
          {done}
        </p>
      )}

      {rows.length === 0 && (
        <div className="mt-6 rounded-2xl bg-card p-6 text-center" data-testid="admin-empty">
          <p className="font-bold">Nothing to review 🎉</p>
          <p className="text-sm text-muted">New reports show up here.</p>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-4">
        {rows.map((r) => (
          <article
            key={r.listing_id}
            className="rounded-2xl bg-card p-4 shadow-[0_1px_3px_rgb(0_0_0/0.08)]"
            data-testid="admin-row"
            data-listing-id={r.listing_id}
          >
            <div className="flex gap-3">
              <div className="flex shrink-0 gap-1">
                {r.photos.slice(0, 2).map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={p} src={photoUrl(p)} alt="" className="h-16 w-16 rounded-lg object-cover" />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{r.title}</p>
                <p className="text-xs text-muted">
                  {KIND_LABEL[r.kind]} · {r.barangay ?? "Calamba"} · {peso(r.price_monthly)}/mo
                </p>
                <p className="mt-0.5 truncate text-xs text-muted">
                  Owner: {r.owner_email ?? "unknown"}
                  {r.owner_phone && ` · ${formatPhone(r.owner_phone)}`}
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5 text-xs font-bold">
                  <span className="rounded-full bg-red-50 px-2 py-0.5 text-red-700" data-testid="open-reports">
                    {r.open_reports} open {r.open_reports === 1 ? "report" : "reports"}
                  </span>
                  {r.flagged ? (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800" data-testid="row-hidden">
                      Hidden
                    </span>
                  ) : (
                    <span className="rounded-full bg-brand-soft px-2 py-0.5 text-brand-dark">Visible</span>
                  )}
                </div>
              </div>
            </div>

            <ul className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
              {r.reports.map((rep) => (
                <li key={rep.id} data-testid="admin-report">
                  <p>
                    <strong>{REPORT_REASON_LABEL[rep.reason] ?? rep.reason}</strong>{" "}
                    <span className="text-xs text-muted">
                      · {when(rep.created_at)} · {rep.reporter_email ?? "deleted user"}
                    </span>
                  </p>
                  {rep.details && <p className="mt-0.5 whitespace-pre-wrap text-muted">&ldquo;{rep.details}&rdquo;</p>}
                </li>
              ))}
            </ul>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                className="tap rounded-xl border-2 border-line px-3 py-2 text-sm font-bold disabled:opacity-50"
                disabled={busy === r.listing_id}
                onClick={() => act(r, "restore")}
                data-testid="admin-restore"
              >
                Reports are wrong: restore
              </button>
              {!r.flagged && (
                <button
                  className="tap rounded-xl border-2 border-amber-300 px-3 py-2 text-sm font-bold text-amber-800 disabled:opacity-50"
                  disabled={busy === r.listing_id}
                  onClick={() => act(r, "hide")}
                  data-testid="admin-hide"
                >
                  Hide now
                </button>
              )}
              <button
                className="tap rounded-xl bg-red-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
                disabled={busy === r.listing_id}
                onClick={() => act(r, "confirm")}
                data-testid="admin-confirm"
              >
                Confirm problem: keep hidden
              </button>
            </div>
          </article>
        ))}
      </div>
    </>,
  );
}
