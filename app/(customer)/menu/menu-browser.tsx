"use client";

import Link from "next/link";
import { useState } from "react";
import { QtyInput } from "@/components/qty-input";
import { useCart } from "@/lib/cart";

type Item = {
  id: number;
  name: string;
  category: string;
  image: string | null;
  unitsLeft: number | null;
  variants: { id: number; name: string; price: number; stock_units: number }[];
};

const naira = (n: number) => `₦${n.toLocaleString("en-NG")}`;
const step = "h-10 w-10 rounded-md border disabled:opacity-40";

export function MenuBrowser({ items, open }: { items: Item[]; open: boolean }) {
  const [cart, setQty] = useCart();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [filtering, setFiltering] = useState(false);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<number[]>([]);

  const categories = ["All", ...new Set(items.map((i) => i.category))];
  const shown = items.filter(
    (i) => (category === "All" || i.category === category) && i.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const chosen = items.flatMap((i) => i.variants.map((v) => ({ qty: cart[v.id] ?? 0, price: v.price })));
  const count = chosen.reduce((sum, c) => sum + c.qty, 0);
  const subtotal = chosen.reduce((sum, c) => sum + c.qty * c.price, 0);
  const sections = categories.slice(1).filter((c) => shown.some((i) => i.category === c));
  // The first category is the main column; every other one, new ones included, goes on the right.
  const main = sections.find((c) => c === categories[1]);
  const side = sections.filter((c) => c !== main);
  // A search or filter opens everything, so a match is never hidden.
  const narrowed = search.trim() !== "" || category !== "All";

  function renderSection(section: string) {
    const isMain = section === categories[1];
    const closed = !narrowed && collapsed.includes(section);
    const scroll = isMain
      ? `md:overflow-y-auto md:[direction:rtl] md:*:[direction:ltr] md:pl-2 ${side.length ? "" : "md:col-span-2"}` // rtl puts the scrollbar on the left
      : closed ? "md:flex-none" : "md:min-h-40 md:flex-initial md:overflow-y-auto";
    return (
      <section key={section} className={`mb-8 md:mb-0 md:overscroll-contain md:pr-2 ${section === "Drinks" ? "menu-box" : ""} ${scroll}`}>
        <div className="bg-background pb-1 md:sticky md:top-0">
          <h2 className="ribbon text-lg">
              <button
                type="button"
                aria-expanded={!closed}
                disabled={narrowed}
                onClick={() => setCollapsed(closed ? collapsed.filter((c) => c !== section) : [...collapsed, section])}
                className="flex items-center gap-2"
              >
                {section}
                {!narrowed && (
                  <svg viewBox="0 0 24 24" aria-hidden="true" className={`h-4 w-4 ${closed ? "" : "rotate-180"}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                )}
              </button>
          </h2>
        </div>
        {!closed && shown.filter((i) => i.category === section).map((item) => {
          const used = item.variants.reduce((sum, v) => sum + (cart[v.id] ?? 0) * v.stock_units, 0);
          // An item with several choices (Coke, Fanta… or serving, plate) starts closed.
          const group = !narrowed && item.variants.length > 1;
          const hidden = group && !expanded.includes(item.id);
          const added = item.variants.reduce((sum, v) => sum + (cart[v.id] ?? 0), 0);
          return (
            <div key={item.id} className={`flex items-start gap-3 border-b py-3 ${isMain ? "md:block" : ""}`}>
              {item.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.image} alt="" className={`size-16 shrink-0 rounded-md object-cover ${isMain ? "md:mb-2 md:aspect-video md:h-auto md:w-full" : ""}`} />
              )}
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold">
                  {group ? (
                    <button
                      type="button"
                      aria-expanded={!hidden}
                      onClick={() => setExpanded(hidden ? [...expanded, item.id] : expanded.filter((id) => id !== item.id))}
                      className="flex min-h-10 w-full items-center justify-between gap-2 text-left"
                    >
                      <span>{item.name}</span>
                      <span className="flex items-center gap-2 text-sm font-normal">
                        {hidden && (added ? `${added} added` : `${item.variants.length} choices`)}
                        <svg viewBox="0 0 24 24" aria-hidden="true" className={`h-4 w-4 ${hidden ? "" : "rotate-180"}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      </span>
                    </button>
                  ) : (
                    item.name
                  )}
                </h3>
                {!hidden && item.variants.map((v) => {
                  const qty = cart[v.id] ?? 0;
                  const soldOut = item.unitsLeft !== null && item.unitsLeft < v.stock_units;
                  const full = qty >= 20 || (item.unitsLeft !== null && used + v.stock_units > item.unitsLeft);
                  const label = `${item.name} ${v.name}`;
                  return (
                    <div key={v.id} className={`mt-2 flex items-center gap-2 ${soldOut ? "opacity-50" : ""}`}>
                      <span>{v.name}</span>
                      <span aria-hidden className="flex-1 border-b border-dotted" />
                      <span className="font-semibold text-primary">{soldOut ? "Sold out" : naira(v.price)}</span>
                      {soldOut ? null : qty ? (
                        <>
                          <button type="button" className={step} onClick={() => setQty(v.id, qty - 1)} aria-label={`Remove one ${label}`}>−</button>
                          <QtyInput value={qty} label={label} max={item.unitsLeft === null ? 20 : Math.min(20, qty + Math.floor((item.unitsLeft - used) / v.stock_units))} onChange={(n) => setQty(v.id, n)} />
                          <button type="button" className={step} disabled={!open || full} onClick={() => setQty(v.id, qty + 1)} aria-label={`Add one ${label}`}>+</button>
                        </>
                      ) : (
                        <button type="button" className="h-10 rounded-md border border-primary px-4 text-sm font-semibold text-primary disabled:opacity-40" disabled={!open || full} onClick={() => setQty(v.id, 1)} aria-label={`Add ${label}`}>Add</button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>
    );
  }

  return (
    <>
      <div
        className="sticky top-16 z-10 -mx-4 flex items-center gap-2 border-b bg-background px-4 py-3 lg:grid lg:grid-cols-[1fr_auto_1fr]"
        onKeyDown={(e) => e.key === "Escape" && setFiltering(false)}
      >
        <div className="hidden text-center lg:col-start-2 lg:block">
          <h1 className="text-5xl font-extrabold text-primary">Today’s menu</h1>
          <p className="text-lg">Make your plate</p>
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2 lg:col-start-3 lg:w-full lg:max-w-72 lg:justify-self-end lg:pr-8">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search food and drinks"
          aria-label="Search food and drinks"
          className="h-10 min-w-0 flex-1 rounded-md border bg-surface px-3"
        />
        <button
          type="button"
          aria-label={`Filter, showing ${category}`}
          aria-expanded={filtering}
          onClick={() => setFiltering(!filtering)}
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-md border ${category === "All" ? "" : "bg-primary text-background"}`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 5h18l-7 8v6l-4-2v-4z" />
          </svg>
        </button>
        </div>
        {filtering && (
          <>
            {/* Tapping anywhere else closes the list. */}
            <div aria-hidden className="fixed inset-0" onClick={() => setFiltering(false)} />
            <div className="absolute right-4 top-full z-10 mt-1 w-56 rounded-md border bg-surface p-1 shadow-lg">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={c === category}
                  onClick={() => {
                    setCategory(c);
                    setFiltering(false);
                  }}
                  className={`block w-full rounded px-3 py-2 text-left text-sm ${c === category ? "bg-primary font-semibold text-background" : ""}`}
                >
                  {c}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {shown.length === 0 && <p className="mt-6">No food matches. Try another word or choose All.</p>}
      {/* From md up, the page stays put and each section scrolls on its own. */}
      <div className="relative">
      {!open && (
        <div className="absolute inset-0 z-[5] flex items-start justify-center bg-background/40">
          <p role="status" className="sticky top-48 mt-24 rounded-md border-4 border-primary bg-background px-8 py-5 text-center text-3xl font-extrabold uppercase text-primary shadow-lg md:text-5xl">
            Kitchen closed
          </p>
        </div>
      )}
      <div
        inert={!open}
        className={`mt-4 md:grid ${open && count > 0 ? "md:h-[calc(100dvh-17rem)]" : "md:h-[calc(100dvh-13rem)]"} md:min-h-80 md:grid-cols-2 md:grid-rows-1 md:gap-x-10 ${open ? "" : "select-none blur-sm"}`}
      >
        {main && renderSection(main)}
        {side.length > 0 && (
          <div className={`md:flex md:min-h-0 md:flex-col md:gap-4 md:overflow-y-auto ${main ? "" : "md:col-span-2"}`}>
            {side.map(renderSection)}
          </div>
        )}
      </div>
      </div>

      {open && count > 0 && (
        <Link href="/checkout" className="sticky bottom-[calc(5rem+var(--badge-space,0px))] z-10 mt-6 flex justify-between gap-6 rounded-md bg-primary p-4 font-semibold text-background shadow-lg md:bottom-4 md:mx-auto md:mt-3 md:w-fit md:min-w-80 md:p-3">
          <span>Checkout, {count} {count === 1 ? "item" : "items"}</span>
          <span>{naira(subtotal)}</span>
        </Link>
      )}
    </>
  );
}
