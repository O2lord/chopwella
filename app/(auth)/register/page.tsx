"use client";

import { useActionState } from "react";
import { saveProfile, type RegisterState } from "../actions";
import { FlyerFrame } from "@/components/flyer-frame";

const field = "h-11 w-full rounded-md border px-3";

export default function RegisterPage() {
  const [state, action, pending] = useActionState<RegisterState, FormData>(saveProfile, {});

  return (
    <main className="mx-auto w-full max-w-sm space-y-4 p-6">
      <FlyerFrame full />
      <h1 className="text-2xl font-semibold">Your details</h1>
      <form action={action} className="space-y-3">
        <label className="block space-y-1">
          <span>Full name</span>
          <input name="full_name" autoComplete="name" required className={field} />
        </label>
        <label className="block space-y-1">
          <span>Phone number</span>
          <input name="phone" type="tel" autoComplete="tel" required className={field} />
        </label>
        <button
          disabled={pending}
          className="h-11 w-full rounded-md bg-primary font-semibold text-background disabled:opacity-50"
        >
          Save and continue
        </button>
        {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      </form>
    </main>
  );
}
