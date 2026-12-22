"use client";

import { useSyncExternalStore } from "react";

const everyHalfMinute = (tick: () => void) => {
  const timer = setInterval(tick, 30_000);
  return () => clearInterval(timer);
};

export function Waited({ since }: { since: string }) {
  const minutes = useSyncExternalStore(
    everyHalfMinute,
    () => Math.max(0, Math.floor((Date.now() - Date.parse(since)) / 60_000)),
    () => null,
  );
  return <span className="text-sm opacity-70">{minutes === null ? "" : `${minutes} min`}</span>;
}
