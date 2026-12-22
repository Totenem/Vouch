"use client";

import type { ReactNode } from "react";
import { ZONE_META, type Zone } from "@/lib/types";

export function ProgressBar({ step, total }: { step: number; total: number }) {
  const pct = Math.round((step / total) * 100);
  return (
    <div
      className="h-3 w-full rounded-full bg-line overflow-hidden"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={step}
      aria-label={`Step ${step} of ${total}`}
      data-testid="progress"
      data-step={step}
    >
      <div className="h-full rounded-full bg-brand transition-all duration-500 ease-out" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function WizardShell({
  step,
  total,
  onBack,
  title,
  subtitle,
  children,
  footer,
}: {
  step: number;
  total: number;
  onBack?: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-6 pt-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="tap grid h-10 w-10 shrink-0 place-items-center rounded-full text-2xl text-muted hover:bg-line disabled:opacity-0"
          disabled={!onBack}
        >
          ‹
        </button>
        <ProgressBar step={step} total={total} />
      </div>
      <h1 key={title} className="pop-in mt-8 text-[26px] font-extrabold leading-tight tracking-tight">
        {title}
      </h1>
      {subtitle && <p className="mt-2 text-[15px] text-muted">{subtitle}</p>}
      <div className="mt-6 flex-1">{children}</div>
      {footer && <div className="sticky bottom-0 bg-surface pt-4">{footer}</div>}
    </main>
  );
}

export function ChoiceCard({
  selected,
  onClick,
  icon,
  title,
  sub,
  testId,
}: {
  selected: boolean;
  onClick: () => void;
  icon?: ReactNode;
  title: string;
  sub?: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      data-testid={testId}
      className={`tap flex w-full items-center gap-4 rounded-2xl border-2 bg-card p-4 text-left shadow-[0_2px_0_#E5E7EB] ${
        selected ? "border-brand bg-brand-soft shadow-[0_2px_0_#16A34A]" : "border-line hover:border-gray-300"
      }`}
    >
      {icon && <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-surface text-2xl">{icon}</span>}
      <span className="flex-1">
        <span className="block text-[17px] font-bold">{title}</span>
        {sub && <span className="mt-0.5 block text-sm text-muted">{sub}</span>}
      </span>
      <span
        className={`grid h-6 w-6 place-items-center rounded-full border-2 text-xs font-black text-white ${
          selected ? "border-brand bg-brand" : "border-line"
        }`}
      >
        {selected ? "✓" : ""}
      </span>
    </button>
  );
}

export function PrimaryButton({
  children,
  disabled,
  onClick,
  type = "button",
  testId,
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
  testId?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      className="tap w-full rounded-2xl bg-brand py-4 text-[17px] font-extrabold uppercase tracking-wide text-white shadow-[0_4px_0_#16A34A] hover:brightness-105 active:translate-y-1 active:shadow-none disabled:bg-line disabled:text-muted disabled:shadow-[0_4px_0_#D1D5DB]"
    >
      {children}
    </button>
  );
}

export function Pill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`tap rounded-full border-2 px-4 py-2 text-sm font-bold ${
        active ? "border-brand bg-brand-soft text-brand-dark" : "border-line bg-card text-ink"
      }`}
    >
      {children}
    </button>
  );
}

export function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "blue" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
        tone === "blue" ? "bg-sky-50 text-sky-700" : "border border-line bg-card text-ink"
      }`}
    >
      {children}
    </span>
  );
}

export function ZoneBadge({ zone }: { zone: Zone }) {
  const m = ZONE_META[zone];
  return (
    <span
      data-testid="zone-badge"
      data-zone={zone}
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold"
      style={{ background: m.soft, color: m.color }}
    >
      <span className="h-2 w-2 rounded-full" style={{ background: m.color }} />
      {m.mins}
    </span>
  );
}

export function VerifiedBadge() {
  return (
    <span
      data-testid="verified-badge"
      className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand-dark"
      title="Landlord verified their email"
    >
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
        <path d="M10 1.5l2.4 1.7 2.9-.1.9 2.8 2.3 1.8-.9 2.8.9 2.8-2.3 1.8-.9 2.8-2.9-.1L10 18.5l-2.4-1.7-2.9.1-.9-2.8L1.5 12.3l.9-2.8-.9-2.8 2.3-1.8.9-2.8 2.9.1z" />
        <path d="M8.6 12.6L6.3 10.3l-1 1 3.3 3.3 6-6-1-1z" fill="#fff" />
      </svg>
      Verified
    </span>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" data-testid="error-note" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
      {message}
    </p>
  );
}
