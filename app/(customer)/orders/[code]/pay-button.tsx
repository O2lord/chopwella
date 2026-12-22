"use client";

import { useEffect, useState, useTransition } from "react";

export function PayButton({ action, intent, expiresAt }: { action: (intent: "start" | "check") => Promise<{ error: string }>; intent: "start" | "check"; expiresAt?: string }) {
  const [now, setNow] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const left = expiresAt && now ? Math.max(0, Math.floor((Date.parse(expiresAt) - now) / 1000)) : null;

  return (
    <>
      {left !== null && (
        <p>{left ? `Time left: ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "Time is up. Do not send money."}</p>
      )}
      <button
        type="button"
        disabled={pending}
        className="mt-4 w-full rounded-md bg-primary p-3 font-semibold text-background disabled:opacity-40"
        onClick={() =>
          start(async () => {
            const { error } = await action(intent);
            setMessage(error || (intent === "check" ? "No full payment seen yet. Wait a moment and check again." : ""));
          })
        }
      >
        {pending ? "Please wait…" : intent === "start" ? "Get account number" : "I have paid"}
      </button>
      {message && <p role="status" className="mt-3">{message}</p>}
    </>
  );
}
