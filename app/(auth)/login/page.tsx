"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useActionState, useState } from "react";
import { login, type LoginState } from "../actions";
import { FlyerFrame } from "@/components/flyer-frame";

const field = "h-11 w-full rounded-md border px-3";

// Where to return after signing in. Kept apart so the rest of the page can prerender.
function Next() {
  return <input type="hidden" name="next" value={useSearchParams().get("next") ?? ""} />;
}

export default function LoginPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [signup, setSignup] = useState(false);

  return (
    <main className="mx-auto w-full max-w-sm space-y-4 p-6">
      <FlyerFrame full />
      <h1 className="text-2xl font-semibold">
        {signup ? "Create your account" : "Sign in to Chopwella"}
      </h1>
      <form action={action} className="space-y-3">
        <input type="hidden" name="mode" value={signup ? "signup" : "signin"} />
        <Suspense>
          <Next />
        </Suspense>
        <label className="block space-y-1">
          <span>Email address</span>
          <input
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={state.email}
            required
            className={field}
          />
        </label>
        <label className="block space-y-1">
          <span>Password</span>
          <input
            name="password"
            type="password"
            autoComplete={signup ? "new-password" : "current-password"}
            minLength={signup ? 8 : undefined}
            required
            className={field}
          />
        </label>
        <button
          disabled={pending}
          className="h-11 w-full rounded-md bg-primary font-semibold text-background disabled:opacity-50"
        >
          {signup ? "Create account" : "Sign in"}
        </button>
        {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
        {state.message && <p role="status" className="text-sm">{state.message}</p>}
      </form>
      <button type="button" onClick={() => setSignup(!signup)} className="text-sm underline">
        {signup ? "I already have an account" : "Create an account"}
      </button>
    </main>
  );
}
