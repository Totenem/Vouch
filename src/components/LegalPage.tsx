import Link from "next/link";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/SiteFooter";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pt-6" data-testid="legal-page">
      <Link href="/" className="text-xl font-extrabold tracking-tight">
        Vouch<span className="text-brand">.</span>
      </Link>
      <h1 className="mt-8 text-[30px] font-extrabold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-muted">Last updated {updated}</p>
      <div className="legal mt-6 space-y-4 text-[15px] leading-relaxed">{children}</div>
      <SiteFooter />
    </main>
  );
}

export function H2({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="scroll-mt-6 pt-4 text-lg font-extrabold">
      {children}
    </h2>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;
}
