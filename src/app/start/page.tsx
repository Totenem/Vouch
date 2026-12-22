"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChoiceCard, Pill, PrimaryButton, WizardShell } from "@/components/ui";
import { BUDGET_MAX, BUDGET_MIN, DEFAULT_PREFS, prefsToQuery, savePrefs, type TenantPrefs } from "@/lib/prefs";
import { DESTINATIONS, TRAFFIC_LABEL, peso, type Traffic } from "@/lib/types";

const DEST_ICON: Record<string, string> = {
  nuvali: "🌳",
  tagaytay: "⛰️",
  manila: "🏙️",
  uplb: "🎓",
  canlubang: "🏭",
};

export default function TenantOnboarding() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [prefs, setPrefs] = useState<TenantPrefs>({ ...DEFAULT_PREFS, destination: "" });
  const set = (p: Partial<TenantPrefs>) => setPrefs((cur) => ({ ...cur, ...p }));

  // Auto-advance after a short pause (micro-feedback). Back must cancel it, or a fast
  // "tap then back" would bounce the user forward again.
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelAdvance = () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    advanceTimer.current = null;
  };
  const advanceTo = (n: number) => {
    cancelAdvance();
    advanceTimer.current = setTimeout(() => setStep(n), 180);
  };
  useEffect(() => cancelAdvance, []);

  const back =
    step === 1
      ? () => {
          cancelAdvance();
          router.push("/");
        }
      : () => {
          cancelAdvance();
          setStep((s) => s - 1);
        };

  if (step === 1) {
    return (
      <WizardShell step={1} total={3} onBack={back} title="Where do you usually go?" subtitle="We'll paint Calamba by how long it takes to get there.">
        <div className="flex flex-col gap-3">
          {DESTINATIONS.map((d) => (
            <ChoiceCard
              key={d.id}
              testId={`dest-${d.id}`}
              icon={DEST_ICON[d.id]}
              title={d.label}
              sub={d.sub}
              selected={prefs.destination === d.id}
              onClick={() => {
                set({ destination: d.id });
                advanceTo(2);
              }}
            />
          ))}
        </div>
      </WizardShell>
    );
  }

  if (step === 2) {
    return (
      <WizardShell step={2} total={3} onBack={back} title="What are you looking for?">
        <div className="flex flex-col gap-3">
          <ChoiceCard
            testId="kind-bedspace"
            icon="🛏️"
            title="Bedspace / Shared Room"
            sub="Rent a bed. Cheapest option."
            selected={prefs.lookingFor === "bedspace"}
            onClick={() => {
              set({ lookingFor: "bedspace" });
              advanceTo(3);
            }}
          />
          <ChoiceCard
            testId="kind-unit"
            icon="🏠"
            title="Whole Apartment / Solo Room"
            sub="Your own space."
            selected={prefs.lookingFor === "unit"}
            onClick={() => {
              set({ lookingFor: "unit" });
              advanceTo(3);
            }}
          />
        </div>
      </WizardShell>
    );
  }

  return (
    <WizardShell
      step={3}
      total={3}
      onBack={back}
      title="Monthly budget & traffic check?"
      footer={
        <PrimaryButton
          testId="show-map"
          onClick={() => {
            savePrefs(prefs);
            router.push(`/map?${prefsToQuery(prefs)}`);
          }}
        >
          Show me the map
        </PrimaryButton>
      }
    >
      <div className="rounded-2xl bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.08)]">
        <p className="text-sm font-bold text-muted">All-in budget per month</p>
        <p className="mt-1 text-4xl font-extrabold tracking-tight" data-testid="budget-value">
          {prefs.budget >= BUDGET_MAX ? `${peso(BUDGET_MAX)}+` : peso(prefs.budget)}
        </p>
        <input
          type="range"
          aria-label="Monthly budget"
          min={BUDGET_MIN}
          max={BUDGET_MAX}
          step={500}
          value={prefs.budget}
          onChange={(e) => set({ budget: Number(e.target.value) })}
          className="mt-4 w-full accent-[#22C55E]"
        />
        <div className="flex justify-between text-xs text-muted">
          <span>{peso(BUDGET_MIN)}</span>
          <span>{peso(BUDGET_MAX)}+</span>
        </div>
      </div>

      <p className="mt-8 text-sm font-bold text-muted">When do you usually commute?</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {(Object.keys(TRAFFIC_LABEL) as Traffic[]).map((t) => (
          <Pill key={t} active={prefs.traffic === t} onClick={() => set({ traffic: t })}>
            {TRAFFIC_LABEL[t]}
          </Pill>
        ))}
      </div>
    </WizardShell>
  );
}
