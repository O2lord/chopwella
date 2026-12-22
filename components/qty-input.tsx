"use client";

import { useState } from "react";

// A quantity the customer can type. Values above max drop to max; empty or 0 removes on leaving.
export function QtyInput({ value, max, label, onChange }: { value: number; max: number; label: string; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      inputMode="numeric"
      aria-label={`Quantity of ${label}`}
      maxLength={3}
      className="h-10 w-12 rounded-md border bg-surface text-center"
      value={draft ?? String(value)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "");
        const n = Math.min(Number(digits), max);
        setDraft(Number(digits) > max ? String(max) : digits);
        if (n > 0) onChange(n);
      }}
      onBlur={() => {
        if (draft !== null && !Number(draft)) onChange(0);
        setDraft(null);
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}
