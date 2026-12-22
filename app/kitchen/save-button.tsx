"use client";

import { useFormStatus } from "react-dom";

export function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="h-12 w-full rounded-md bg-primary px-6 font-semibold text-background shadow-lg disabled:opacity-60 sm:w-auto">
      {pending ? "Saving…" : "Save changes"}
    </button>
  );
}
