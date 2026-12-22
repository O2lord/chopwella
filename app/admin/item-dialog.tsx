"use client";

import { useState, useTransition } from "react";
import { Combobox } from "@/components/combobox";
import { PhotoPicker } from "@/components/photo-picker";
import { photoUrl } from "@/lib/photos";
import { createClient } from "@/lib/supabase/client";
import { saveItem, type Item, type Variant } from "./actions";

const field = "h-11 w-full min-w-0 rounded-md border px-3";
const newSize: Variant = { name: "Each", price: 0, stock_units: 1, active: true };

export function ItemDialog({ item, categories }: { item?: Item; categories: { id: number; name: string }[] }) {
  const [draft, setDraft] = useState<Item | null>(null);
  const [error, setError] = useState("");
  const [busy, startTransition] = useTransition();
  const [removing, setRemoving] = useState<number | null>(null);
  const close = () => setDraft(null);
  const set = (patch: Partial<Item>) => setDraft((d) => d && { ...d, ...patch });
  const setSize = (i: number, patch: Partial<Variant>) =>
    setDraft((d) => d && { ...d, menu_variants: d.menu_variants.map((v, n) => (n === i ? { ...v, ...patch } : v)) });

  function upload(file: File) {
    startTransition(async () => {
      const path = `${crypto.randomUUID()}.${file.type.split("/")[1]}`;
      const { error } = await createClient().storage.from("menu").upload(path, file);
      if (error) setError("Upload failed. Use a JPG, PNG or WebP under 2 MB.");
      else set({ image_path: path });
    });
  }

  return (
    <>
      <button
        onClick={() => {
          setError("");
          setRemoving(null);
          setDraft(
            item ?? { category_id: 0, name: "", image_path: null, active: true, menu_variants: [newSize] },
          );
        }}
        className={item ? "h-11 rounded-md border px-4" : "h-11 rounded-md bg-primary px-4 font-semibold text-background"}
      >
        {item ? "Edit" : "Add item"}
      </button>
      {draft && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onClose={close}
          onClick={(e) => e.target === e.currentTarget && close()}
          className="m-0 mt-auto w-full max-w-none rounded-t-xl border bg-surface text-foreground backdrop:bg-black/60 sm:m-auto sm:max-w-lg sm:rounded-xl"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const result = await saveItem(draft);
                if (result.error) setError(result.error);
                else close();
              });
            }}
            className="space-y-4 p-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl">{item ? "Edit item" : "Add item"}</h2>
              <button type="button" onClick={close} aria-label="Close" className="size-11">✕</button>
            </div>
            <PhotoPicker url={draft.image_path ? photoUrl(draft.image_path) : null} alt="Item photo" busy={busy} onPick={upload} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span>Name</span>
                <input value={draft.name} onChange={(e) => set({ name: e.target.value })} required className={field} />
              </label>
              <div className="space-y-1">
                <span>Category</span>
                <Combobox
                  label="Category"
                  options={categories}
                  value={draft.category_id}
                  onChange={(category_id) => set({ category_id })}
                />
              </div>
            </div>
            {draft.menu_variants.map((v, i) => (
              <fieldset key={v.id ?? `new-${i}`} className="grid grid-cols-[1.4fr_1.2fr_1fr_auto_auto] items-end gap-2 text-sm [&_input]:px-2">
                <label>
                  <span>Size</span>
                  <input value={v.name} onChange={(e) => setSize(i, { name: e.target.value })} className={field} />
                </label>
                <label>
                  <span>Price (₦)</span>
                  <input type="number" min={1} value={v.price || ""} onChange={(e) => setSize(i, { price: Number(e.target.value) })} className={field} />
                </label>
                <label>
                  <span className="whitespace-nowrap">Units</span>
                  <input type="number" min={1} value={v.stock_units || ""} onChange={(e) => setSize(i, { stock_units: Number(e.target.value) })} className={field} />
                </label>
                <div className="flex flex-col items-center">
                  <span>On sale</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={v.active}
                    aria-label={`Customers can order ${v.name || "this size"}`}
                    title="Customers can order this size"
                    onClick={() => setSize(i, { active: !v.active })}
                    className="grid h-11 place-items-center"
                  >
                    <span aria-hidden className={`flex h-7 w-12 rounded-full border p-0.5 ${v.active ? "justify-end bg-primary" : "justify-start"}`}>
                      <span className={`h-full aspect-square rounded-full ${v.active ? "bg-background" : "bg-foreground opacity-60"}`} />
                    </span>
                  </button>
                </div>
                <button
                  type="button"
                  disabled={draft.menu_variants.length === 1}
                  aria-label={`Remove size ${v.name}`}
                  title={draft.menu_variants.length === 1 ? "An item needs at least one size" : "Remove size"}
                  className="grid size-11 place-items-center rounded-md border disabled:opacity-30"
                  onClick={() => setRemoving(i)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
                  </svg>
                </button>
              </fieldset>
            ))}
            <button type="button" onClick={() => set({ menu_variants: [...draft.menu_variants, { ...newSize, name: "" }] })} className="text-sm underline">
              Add size
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={draft.active}
              onClick={() => set({ active: !draft.active })}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <span>Show this item on the menu</span>
              <span aria-hidden className={`flex h-7 w-12 shrink-0 rounded-full border p-0.5 ${draft.active ? "justify-end bg-primary" : "justify-start"}`}>
                <span className={`h-full aspect-square rounded-full ${draft.active ? "bg-background" : "bg-foreground opacity-60"}`} />
              </span>
            </button>
            {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
            <div className="flex justify-end gap-3">
              <button type="button" onClick={close} className="h-11 rounded-md border px-4">Cancel</button>
              <button disabled={busy} className="h-11 rounded-md bg-primary px-4 font-semibold text-background disabled:opacity-50">
                Save item
              </button>
            </div>
          </form>
        </dialog>
      )}
      {draft && removing !== null && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onClose={() => setRemoving(null)}
          aria-labelledby="remove-size-title"
          className="m-auto w-[calc(100%-2rem)] max-w-sm space-y-4 rounded-xl border bg-surface p-4 text-foreground backdrop:bg-black/60"
        >
          <h2 id="remove-size-title" className="font-display text-xl">Are you sure you want to remove this?</h2>
          <p className="text-sm">
            {draft.menu_variants[removing].name || "This size"} will be removed when you tap Save item.
          </p>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setRemoving(null)} className="h-11 rounded-md border px-4">Cancel</button>
            <button
              type="button"
              onClick={() => {
                set({ menu_variants: draft.menu_variants.filter((_, n) => n !== removing) });
                setRemoving(null);
              }}
              className="h-11 rounded-md bg-red-600 px-4 font-semibold text-white"
            >
              Remove
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
