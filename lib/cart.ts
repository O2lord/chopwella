"use client";

import { useMemo, useSyncExternalStore } from "react";

// The plate, shared by the menu and checkout. Lasts until the tab is closed.
export type Cart = Record<number, number>;

const KEY = "chopwella-plate";
const listeners = new Set<() => void>();
let memory = "{}";

function read() {
  try {
    return sessionStorage.getItem(KEY) ?? "{}";
  } catch {
    return memory;
  }
}

export function storeCart(cart: Cart, notify = true) {
  memory = JSON.stringify(cart);
  try {
    sessionStorage.setItem(KEY, memory);
  } catch {}
  if (notify) listeners.forEach((l) => l());
}

export function useCart() {
  const raw = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => "{}",
  );
  const cart = useMemo<Cart>(() => JSON.parse(raw), [raw]);
  const setQty = (id: number, qty: number) => storeCart({ ...cart, [id]: qty });
  return [cart, setQty] as const;
}
