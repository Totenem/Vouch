import Link from "next/link";

export const SUPPORT_EMAIL = "philippinesvouch@gmail.com";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line pt-6 pb-10 text-sm text-muted" data-testid="site-footer">
      <p className="text-lg font-extrabold tracking-tight text-ink">
        Vouch<span className="text-brand">.</span>
      </p>
      <p className="mt-1">Rooms and bedspaces in Calamba, Laguna, by commute time.</p>
      <nav className="mt-4 flex flex-wrap gap-x-5 gap-y-2 font-semibold" aria-label="Footer">
        <Link href="/start" className="hover:text-ink">
          Find a place
        </Link>
        <Link href="/landlord/new" className="hover:text-ink">
          Post a room
        </Link>
        <Link href="/landlord/rooms" className="hover:text-ink">
          My Rooms
        </Link>
        <Link href="/privacy" className="hover:text-ink" data-testid="footer-privacy">
          Privacy
        </Link>
        <Link href="/terms" className="hover:text-ink" data-testid="footer-terms">
          Terms
        </Link>
      </nav>
      <p className="mt-4">
        Help, reports or questions:{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="font-bold text-brand-dark" data-testid="support-email">
          {SUPPORT_EMAIL}
        </a>
      </p>
      <p className="mt-4 text-xs">© 2026 Vouch. Made in Calamba.</p>
    </footer>
  );
}
