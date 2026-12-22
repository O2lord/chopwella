"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { TotalRows } from "@/components/credit-summary";
import { QtyInput } from "@/components/qty-input";
import { splitCredit } from "@/lib/credit";
import { storeCart, useCart } from "@/lib/cart";
import { placeOrder, quoteDiscount, quoteFee } from "./actions";
import { currentPosition } from "./current-position";
import { LocationDialog, savedAt, type Choice, type Saved } from "./location-dialog";
import type { Pin } from "./map-picker";

type Item = {
  id: number;
  name: string;
  image: string | null;
  unitsLeft: number | null;
  variants: { id: number; name: string; price: number; stock_units: number }[];
};

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

export function Checkout({ items, saved, fee, credit, mayOrder }: { items: Item[]; saved: Saved[]; fee: number; credit: number; mayOrder: boolean }) {
  const [cart, setQty] = useCart();
  const [location, setLocation] = useState<Choice | null>(null);
  const pin = location?.pin ?? null;
  const place = pin && savedAt(saved, pin);
  const [locating, setLocating] = useState(true);
  const [choosing, setChoosing] = useState(false);
  // Set once the customer picks, so a slow GPS answer does not replace their choice.
  const picked = useRef(false);
  const places = useRef(saved);

  useEffect(() => {
    const list = places.current;
    const use = (s: Saved, gps: boolean) => setLocation({ pin: { lat: s.lat, lng: s.lng }, landmark: s.landmark, save: false, gps });
    currentPosition()
      .then((here) => {
        if (picked.current) return;
        const match = savedAt(list, here);
        if (match) use(match, true);
        else setLocation({ pin: here, landmark: "", save: list.length === 0, gps: true });
      })
      .catch(() => {
        if (!picked.current && list[0]) use(list[0], false);
      })
      .finally(() => setLocating(false));
  }, []);

  function choose(choice: Choice) {
    picked.current = true;
    setLocation(choice);
    setChoosing(false);
    setError("");
  }
  const [error, setError] = useState("");
  const [promo, setPromo] = useState("");
  const [pending, start] = useTransition();

  const lines = items.flatMap((item) =>
    item.variants.filter((v) => cart[v.id]).map((v) => ({ variant_id: v.id, qty: cart[v.id], price: v.price })),
  );
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
  const button = "h-10 min-w-10 rounded-md border px-3 disabled:opacity-40";

  const [applied, setApplied] = useState("");
  const [quote, setQuote] = useState({ key: "", discount: 0, error: "" });
  const key = JSON.stringify([lines.map(({ variant_id, qty }) => ({ variant_id, qty })), applied]);
  useEffect(() => {
    const [items, code] = JSON.parse(key);
    if (!items.length) return;
    let stale = false;
    quoteDiscount(items, code).then((q) => { if (!stale) setQuote({ key, ...q }); });
    return () => { stale = true; };
  }, [key]);
  // An answer for an older cart or code is ignored.
  const current = quote.key === key ? quote : null;
  const discount = current?.discount ?? 0;
  // Until a pin is set, the starting fee is shown.
  const [feeQuote, setFeeQuote] = useState<{ pin: Pin | null; fee: number | null }>({ pin: null, fee: null });
  useEffect(() => {
    if (!pin) return;
    let stale = false;
    quoteFee(pin.lat, pin.lng).then((f) => { if (!stale) setFeeQuote({ pin, fee: f }); });
    return () => { stale = true; };
  }, [pin]);
  const quotedFee = pin && feeQuote.pin === pin ? feeQuote.fee : null;
  const delivery = quotedFee ?? fee;
  const total = subtotal - discount + delivery;

  function submit() {
    if (!location) return setError("Select where we should deliver.");
    setError("");
    start(async () => {
      // A placed order redirects away, so empty the stored plate first and put it back on failure.
      storeCart({}, false);
      const result = await placeOrder(
        lines.map(({ variant_id, qty }) => ({ variant_id, qty })),
        location.pin.lat,
        location.pin.lng,
        location.landmark,
        location.save,
        promo,
      );
      if (result?.error) {
        storeCart(cart);
        setError(result.error);
      }
    });
  }

  return (
    <div className="mx-auto max-w-xl space-y-8">
      <section>
        <h2 className="ribbon text-lg">Your plate</h2>
        {!lines.length && (
          <p className="py-3">Your plate is empty. <a href="/menu" className="underline">Choose food from the menu</a></p>
        )}
        {items.map((item) => {
          const used = item.variants.reduce((sum, v) => sum + (cart[v.id] ?? 0) * v.stock_units, 0);
          return item.variants.filter((v) => cart[v.id]).map((v) => {
            const qty = cart[v.id] ?? 0;
            const full = qty >= 20 || (item.unitsLeft !== null && used + v.stock_units > item.unitsLeft);
            const set = (n: number) => setQty(v.id, n);
            return (
              <div key={v.id} className="flex items-center gap-3 border-b py-3">
                {item.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.image} alt="" className="h-20 w-24 shrink-0 rounded-md object-cover" />
                )}
                <p className="min-w-0 flex-1">
                  {item.name}
                  <span className="block text-sm opacity-70">{v.name}, {naira(v.price)}</span>
                </p>
                <button type="button" className={button} disabled={!qty} onClick={() => set(qty - 1)} aria-label={`Remove one ${item.name} ${v.name}`}>−</button>
                <QtyInput value={qty} label={`${item.name} ${v.name}`} max={item.unitsLeft === null ? 20 : Math.min(20, qty + Math.floor((item.unitsLeft - used) / v.stock_units))} onChange={set} />
                <button type="button" className={button} disabled={full} onClick={() => set(qty + 1)} aria-label={`Add one ${item.name} ${v.name}`}>+</button>
              </div>
            );
          });
        })}
      </section>

      <section className="space-y-3">
        <h2 className="ribbon text-lg">Deliver to</h2>
        {location ? (
          <div className="flex items-center gap-3 border-b pb-3">
            <p className="min-w-0 flex-1 break-words">
              {place ? place.name || "Saved location" : location.gps ? "Current location" : "Pinned location"}
              {location.landmark && <span className="block text-sm opacity-70">{location.landmark}</span>}
            </p>
            <button type="button" className={button} onClick={() => setChoosing(true)} aria-label="View location on the map">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
          </div>
        ) : (
          <p role="status">{locating ? "Finding your location…" : "We could not find your location."}</p>
        )}
        <button type="button" className={button} onClick={() => setChoosing(true)}>Select new location</button>
        {choosing && <LocationDialog current={location} saved={saved} onUse={choose} onClose={() => setChoosing(false)} />}
      </section>

      <section>
        <label className="mb-3 block">
          Promo code (optional)
          <input className="mt-1 block w-full rounded-md border p-2 uppercase" value={promo} onChange={(e) => { setPromo(e.target.value); setApplied(""); }} maxLength={30} />
        </label>
        <button type="button" className={`${button} mb-3`} disabled={!promo.trim() || !lines.length} onClick={() => setApplied(promo.trim())}>Apply code</button>
        {current?.error && <p role="alert" className="mb-2">{current.error}</p>}
        <p className="flex justify-between"><span>Food</span><span>{naira(subtotal)}</span></p>
        <p className="flex justify-between"><span>Delivery</span><span>{quotedFee === null ? `from ${naira(fee)}` : naira(quotedFee)}</span></p>
        {discount > 0 && <p className="flex justify-between"><span>Discount</span><span>−{naira(discount)}</span></p>}
        <TotalRows balance={lines.length ? credit : 0} total={total} before={subtotal + delivery} />
        {error && <p role="alert" className="mt-3 rounded-md border border-brand p-3">{error}</p>}
        {mayOrder && <button type="button" disabled={pending || !lines.length || (pin !== null && feeQuote.pin !== pin)} onClick={submit} className="mt-4 w-full rounded-md bg-primary p-3 font-semibold text-background disabled:opacity-40">
          {pending ? "Placing order…" : lines.length && !splitCredit(credit, total).due ? "Place order with credit" : "Place order"}
        </button>}
      </section>
    </div>
  );
}
