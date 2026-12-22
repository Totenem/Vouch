import Link from "next/link";
import { SUPPORT_EMAIL, SiteFooter } from "@/components/SiteFooter";

// Marketing home. Server-rendered and static: no data, so it loads instantly from a link in a group chat.

const STEPS = [
  { icon: "📍", title: "Pick where you go", body: "Nuvali, Tagaytay, Manila / Alabang, UPLB or the Canlubang industrial parks." },
  { icon: "🗺️", title: "See the commute zones", body: "Green is about 20 minutes or less, orange up to an hour, red is longer. Switch on rush-hour traffic." },
  { icon: "📞", title: "Contact the landlord", body: "Call, text or Messenger them directly. No middleman, no reservation fee." },
];

const WHY = [
  { icon: "🧾", title: "All-in prices", body: "Rent, utilities and move-in terms up front. Bedspaces show the price per bed." },
  { icon: "🛏️", title: "Live bed count", body: "Landlords tap + or − as beds fill up, so “2 of 4 beds open” is current." },
  { icon: "✅", title: "Email-verified landlords", body: "Every listing comes from a landlord who verified their email." },
  { icon: "🛡️", title: "Report scams", body: "Three reports hide a listing until we review it." },
];

const FAQ = [
  {
    q: "Is Vouch free?",
    a: "Yes. Searching, contacting landlords and posting rooms are all free. Vouch never asks you for payment.",
  },
  {
    q: "Which areas do you cover?",
    a: "Calamba, Laguna for now, including Real, Crossing, Canlubang, Parian, Pansol, Bucal and nearby barangays.",
  },
  {
    q: "How accurate are the commute zones?",
    a: "They are estimates from typical road speeds, with a slowdown for traffic and heavy traffic. Use them to compare areas, then check the route yourself before you move in.",
  },
  {
    q: "Should I pay a reservation fee?",
    a: "Never send money before you have seen the place in person and met the landlord. If a landlord asks for a reservation fee to “hold” a bed, report the listing.",
  },
  {
    q: "I'm a landlord. What do I need?",
    a: "Your pin on the map, the number of beds or units, your all-in price, 2 to 4 photos and a mobile number. It takes about a minute.",
  },
];

function ZoneIllustration() {
  return (
    <svg viewBox="0 0 320 240" role="img" aria-label="Map of Calamba with green, orange and red commute zones" className="h-auto w-full">
      <rect width="320" height="240" rx="24" fill="#EEF2F1" />
      <path d="M0 170 C60 150 90 190 150 175 S250 140 320 160 L320 240 L0 240Z" fill="#E3EBE7" />
      <path d="M-10 60 C80 90 140 40 330 80" stroke="#fff" strokeWidth="8" fill="none" />
      <path d="M90 -10 C110 80 70 160 120 250" stroke="#fff" strokeWidth="6" fill="none" />
      <path d="M40 120 C40 40 140 10 220 30 C300 50 310 150 250 200 C190 245 60 220 40 120Z" fill="#EF4444" fillOpacity="0.18" />
      <path d="M80 120 C80 70 150 45 205 60 C255 75 265 140 225 170 C180 200 90 185 80 120Z" fill="#F97316" fillOpacity="0.25" />
      <path d="M120 118 C120 92 160 78 190 88 C215 97 220 132 196 146 C170 160 122 148 120 118Z" fill="#22C55E" fillOpacity="0.4" />
      <circle cx="166" cy="116" r="9" fill="#111827" />
      <text x="166" y="120" textAnchor="middle" fontSize="10" fill="#fff">★</text>
      {[
        { x: 140, y: 100, c: "#22C55E", t: "₱2.8k" },
        { x: 222, y: 152, c: "#F97316", t: "₱3.5k" },
        { x: 70, y: 180, c: "#EF4444", t: "₱2.2k" },
      ].map((p) => (
        <g key={p.t}>
          <rect x={p.x - 24} y={p.y - 26} width="48" height="22" rx="11" fill={p.c} stroke="#fff" strokeWidth="2" />
          <text x={p.x} y={p.y - 11} textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">
            {p.t}
          </text>
        </g>
      ))}
    </svg>
  );
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-md px-5 pt-6 md:max-w-5xl md:px-8" data-testid="landing">
      <header className="flex items-center justify-between">
        <p className="text-2xl font-extrabold tracking-tight">
          Vouch<span className="text-brand">.</span>
        </p>
        <Link href="/landlord/rooms" className="text-sm font-bold text-muted hover:text-ink">
          My Rooms
        </Link>
      </header>

      <section className="mt-8 grid items-center gap-8 md:mt-14 md:grid-cols-2 md:gap-12">
        <div>
          <p className="inline-block rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand-dark">
            Calamba, Laguna · Free · No reservation fees
          </p>
          <h1 className="mt-4 text-[34px] font-extrabold leading-[1.1] tracking-tight md:text-5xl">
            Find a room in Calamba by <span className="text-brand">commute time</span>.
          </h1>
          <p className="mt-3 text-[16px] text-muted md:text-lg">
            Bedspaces, solo rooms and apartments on one map, colored by how long it takes to get to work or school.
            All-in prices, live bed availability, no &ldquo;HM?&rdquo; threads.
          </p>

          <div className="mt-8 flex flex-col gap-3">
            <Link
              href="/start"
              className="tap flex items-center gap-4 rounded-2xl border-2 border-brand bg-brand-soft p-5 shadow-[0_3px_0_#16A34A]"
              data-testid="cta-tenant"
            >
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-card text-2xl">🔎</span>
              <span>
                <span className="block text-lg font-extrabold">I&apos;m looking for a place</span>
                <span className="block text-sm text-muted">Bedspace, solo room or apartment</span>
              </span>
            </Link>
            <Link
              href="/landlord/new"
              className="tap flex items-center gap-4 rounded-2xl border-2 border-line bg-card p-5 shadow-[0_3px_0_#E5E7EB]"
              data-testid="cta-landlord"
            >
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-surface text-2xl">🏠</span>
              <span>
                <span className="block text-lg font-extrabold">I&apos;m a landlord</span>
                <span className="block text-sm text-muted">Post your room free in 60 seconds</span>
              </span>
            </Link>
          </div>
          <p className="mt-4 text-center text-sm text-muted md:text-left">
            Already listed?{" "}
            <Link href="/landlord/rooms" className="font-bold text-brand-dark">
              Manage My Rooms
            </Link>
          </p>
        </div>
        <div className="rounded-3xl bg-card p-3 shadow-[0_1px_3px_rgb(0_0_0/0.08)]">
          <ZoneIllustration />
          <div className="flex justify-around px-2 pb-1 pt-3 text-xs font-bold">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-zone-green" /> 0–20 min
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-zone-orange" /> 21–60 min
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-zone-red" /> 60+ min
            </span>
          </div>
        </div>
      </section>

      <section className="mt-16" aria-labelledby="how">
        <h2 id="how" className="text-2xl font-extrabold tracking-tight">
          How it works
        </h2>
        <ol className="mt-5 grid gap-3 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-2xl bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.08)]">
              <p className="text-2xl" aria-hidden>
                {s.icon}
              </p>
              <p className="mt-2 font-extrabold">
                {i + 1}. {s.title}
              </p>
              <p className="mt-1 text-sm text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-16" aria-labelledby="why">
        <h2 id="why" className="text-2xl font-extrabold tracking-tight">
          Why renters use Vouch
        </h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 md:grid-cols-4">
          {WHY.map((w) => (
            <li key={w.title} className="rounded-2xl bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.08)]">
              <p className="text-2xl" aria-hidden>
                {w.icon}
              </p>
              <p className="mt-2 font-extrabold">{w.title}</p>
              <p className="mt-1 text-sm text-muted">{w.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section
        className="mt-16 rounded-3xl bg-ink p-6 text-white md:flex md:items-center md:justify-between md:gap-10 md:p-10"
        aria-labelledby="landlords"
        data-testid="landlord-section"
      >
        <div>
          <h2 id="landlords" className="text-2xl font-extrabold tracking-tight">
            Landlords: fill beds without the comment threads
          </h2>
          <ul className="mt-4 space-y-2 text-[15px] text-white/85">
            <li>✓ Free to post. No dashboard to learn.</li>
            <li>✓ Drop a pin, set beds and price, add 2–4 photos. Done in about a minute.</li>
            <li>✓ Price each bed type, like upper and lower bunks.</li>
            <li>✓ Tap + / − when a bed fills up. See how many tenants viewed your number.</li>
          </ul>
        </div>
        <Link
          href="/landlord/new"
          className="tap mt-6 block shrink-0 rounded-2xl bg-brand px-6 py-4 text-center font-extrabold uppercase tracking-wide text-white shadow-[0_4px_0_#16A34A] md:mt-0"
          data-testid="cta-landlord-2"
        >
          Post a room free
        </Link>
      </section>

      <section className="mt-16 rounded-2xl bg-amber-50 p-5 text-amber-900" aria-labelledby="safety" data-testid="safety-block">
        <h2 id="safety" className="text-lg font-extrabold">
          🛡️ Stay safe
        </h2>
        <p className="mt-1 text-[15px]">
          Never pay a reservation fee or deposit before you have seen the place in person. Vouch never collects payments. If
          a listing asks you to, report it or email{" "}
          <a className="font-bold underline" href={`mailto:${SUPPORT_EMAIL}`}>
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </section>

      <section className="mt-16" aria-labelledby="faq">
        <h2 id="faq" className="text-2xl font-extrabold tracking-tight">
          Questions
        </h2>
        <div className="mt-5 divide-y divide-line rounded-2xl bg-card shadow-[0_1px_3px_rgb(0_0_0/0.08)]">
          {FAQ.map((f) => (
            <details key={f.q} className="group p-5" data-testid="faq-item">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold">
                {f.q}
                <span className="text-muted transition group-open:rotate-45" aria-hidden>
                  +
                </span>
              </summary>
              <p className="mt-2 text-[15px] text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
