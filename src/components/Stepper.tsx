"use client";

export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  testId,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  testId?: string;
}) {
  const btn =
    "tap grid h-12 w-12 place-items-center rounded-2xl border-2 border-line bg-card text-2xl font-black disabled:opacity-40";
  return (
    <div className="flex items-center justify-between rounded-2xl bg-card p-4 shadow-[0_1px_3px_rgb(0_0_0/0.08)]" data-testid={testId}>
      <span className="font-bold">{label}</span>
      <div className="flex items-center gap-4">
        <button type="button" aria-label={`Decrease ${label}`} className={btn} disabled={value <= min} onClick={() => onChange(value - 1)}>
          −
        </button>
        <span className="w-8 text-center text-2xl font-extrabold" data-testid={testId ? `${testId}-value` : undefined}>
          {value}
        </span>
        <button type="button" aria-label={`Increase ${label}`} className={btn} disabled={value >= max} onClick={() => onChange(value + 1)}>
          +
        </button>
      </div>
    </div>
  );
}
