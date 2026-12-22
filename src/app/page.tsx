import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-8 pt-10">
      <p className="text-3xl font-extrabold tracking-tight">
        Vouch<span className="text-brand">.</span>
      </p>
      <h1 className="mt-10 text-[34px] font-extrabold leading-[1.1] tracking-tight">
        Find a room in Calamba by <span className="text-brand">commute time</span>.
      </h1>
      <p className="mt-3 text-[16px] text-muted">
        All-in prices, live bed availability, verified landlords. No reservation fees, no &ldquo;HM?&rdquo; threads.
      </p>

      <div className="mt-10 flex flex-col gap-3">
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
            <span className="block text-sm text-muted">Post your room in 60 seconds</span>
          </span>
        </Link>
      </div>

      <div className="mt-auto pt-10 text-center text-sm text-muted">
        Already listed?{" "}
        <Link href="/landlord/rooms" className="font-bold text-brand-dark">
          Manage My Rooms
        </Link>
      </div>
    </main>
  );
}
