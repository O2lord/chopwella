"use client";

import { useRef, useTransition } from "react";
import { skipMeals } from "../actions";

export function SkipButton({ mealId, day }: { mealId: number; day: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();

  return (
    <>
      <button type="button" className="h-11 underline" onClick={() => dialog.current?.showModal()}>Skip this meal</button>
      <dialog
        ref={dialog}
        aria-label="Skip this meal"
        className="m-auto w-[calc(100%-2rem)] max-w-sm space-y-4 rounded-xl border bg-surface p-4 text-left text-base text-foreground backdrop:bg-black/60"
      >
        <h2 className="font-display text-xl">Are you sure you want to skip this meal?</h2>
        <p className="text-sm">{day}. Its value is added to your credit. This can’t be undone.</p>
        <div className="flex justify-end gap-3">
          <button type="button" className="h-11 rounded-md border px-4" disabled={pending} onClick={() => dialog.current?.close()}>No, keep it</button>
          <button
            type="button"
            className="h-11 rounded-md bg-primary px-4 font-semibold text-background disabled:opacity-40"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await skipMeals([mealId]);
                dialog.current?.close();
              })
            }
          >
            {pending ? "Skipping…" : "Yes, skip it"}
          </button>
        </div>
      </dialog>
    </>
  );
}
