"use client";

import { useState, useTransition } from "react";
import { createPromo } from "./actions";
import { Popup } from "./companies";

const field = "h-11 w-full rounded-md border px-3";
const primary = "h-11 rounded-md bg-primary px-4 font-semibold text-background disabled:opacity-50";

function PromoForm({ onClose }: { onClose: () => void }) {
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  return (
    <Popup title="Create code" onClose={onClose}>
      <form
        // onSubmit, not action, so what was typed stays if saving fails.
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setError("");
          start(async () => {
            const result = await createPromo(form);
            if (result.error) return setError(result.error);
            onClose();
          });
        }}
        className="space-y-3"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span>Code</span>
            <input name="code" required className={field} />
          </label>
          <label className="block space-y-1">
            <span>Ends (optional)</span>
            <input name="ends" type="date" className={field} />
          </label>
          <label className="block space-y-1">
            <span>Percent off</span>
            <input name="percent" type="number" min="1" max="100" className={field} />
          </label>
          <label className="block space-y-1">
            <span>Or amount off (₦)</span>
            <input name="amount" type="number" min="1" className={field} />
          </label>
          <label className="block space-y-1">
            <span>Minimum food (₦, optional)</span>
            <input name="min" type="number" min="0" className={field} />
          </label>
          <label className="block space-y-1">
            <span>Total uses (optional)</span>
            <input name="max" type="number" min="1" className={field} />
          </label>
          <label className="block space-y-1">
            <span>Uses per person</span>
            <input name="each" type="number" min="1" placeholder="1" className={field} />
          </label>
        </div>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" className="h-11 rounded-md border px-4" onClick={onClose}>Cancel</button>
          <button disabled={busy} className={primary}>{busy ? "Creating…" : "Create code"}</button>
        </div>
      </form>
    </Popup>
  );
}

export function CreatePromo() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className={`${primary} ml-auto`} onClick={() => setOpen(true)}>Create code</button>
      {open && <PromoForm onClose={() => setOpen(false)} />}
    </>
  );
}
