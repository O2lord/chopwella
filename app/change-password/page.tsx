"use client";

import { useActionState } from "react";
import { signOut } from "@/app/(auth)/actions";
import { setFirstPassword } from "./actions";

const field = "h-11 w-full rounded-md border px-3";

export default function ChangePasswordPage() {
  const [state, action, pending] = useActionState(setFirstPassword, {});

  return (
    <main className="mx-auto w-full max-w-sm space-y-4 p-6">
      <h1 className="text-2xl font-semibold">Choose your password</h1>
      <p className="text-sm opacity-70">Replace your temporary password to continue.</p>
      <form action={action} className="space-y-3">
        <label className="block space-y-1">
          <span>New password</span>
          <input name="next" type="password" required minLength={8} autoComplete="new-password" className={field} />
        </label>
        <label className="block space-y-1">
          <span>Confirm new password</span>
          <input name="confirm" type="password" required minLength={8} autoComplete="new-password" className={field} />
        </label>
        {state.error && <p role="alert" className="text-sm text-red-400">{state.error}</p>}
        <button disabled={pending} className="h-11 w-full rounded-md bg-primary font-semibold text-background disabled:opacity-50">
          {pending ? "Saving…" : "Save and continue"}
        </button>
      </form>
      <form action={signOut}>
        <button className="text-sm underline">Sign out</button>
      </form>
    </main>
  );
}
