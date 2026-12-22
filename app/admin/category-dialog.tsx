"use client";

import { useState, useTransition } from "react";
import { addCategory, removeCategory } from "./actions";

type Category = { id: number; name: string; count: number };

const popup = (el: HTMLDialogElement | null) => {
  if (el && !el.open) el.showModal();
};

export function CategoryDialog({ categories }: { categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<Category | null>(null);
  const [busy, startTransition] = useTransition();
  const close = () => setOpen(false);

  return (
    <>
      <button
        onClick={() => {
          setName("");
          setError("");
          setRemoving(null);
          setOpen(true);
        }}
        className="h-11 rounded-md border px-4"
      >
        Categories
      </button>
      {open && (
        <dialog
          ref={popup}
          onClose={close}
          onClick={(e) => e.target === e.currentTarget && close()}
          className="m-0 mt-auto w-full max-w-none rounded-t-xl border bg-surface text-foreground backdrop:bg-black/60 sm:m-auto sm:max-w-sm sm:rounded-xl"
        >
          <div className="space-y-4 p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl">Categories</h2>
              <button type="button" onClick={close} aria-label="Close" className="size-11">✕</button>
            </div>
            <ul className="max-h-[40vh] overflow-y-auto">
              {categories.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 border-b py-2">
                  <span>
                    {c.name}
                    <span className="block text-sm opacity-70">{c.count} {c.count === 1 ? "item" : "items"}</span>
                  </span>
                  <button
                    type="button"
                    disabled={c.count > 0}
                    aria-label={`Remove ${c.name}`}
                    title={c.count > 0 ? "Move its items to another category first" : "Remove category"}
                    onClick={() => {
                      setError("");
                      setRemoving(c);
                    }}
                    className="grid size-11 shrink-0 place-items-center rounded-md border disabled:opacity-30"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
            {categories.some((c) => c.count > 0) && (
              <p className="text-sm opacity-70">To remove a category with items, first move its items to another category.</p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                startTransition(async () => {
                  const result = await addCategory(name);
                  setError(result.error ?? "");
                  if (!result.error) setName("");
                });
              }}
              className="flex gap-2"
            >
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={40}
                aria-label="New category name"
                placeholder="New category"
                className="h-11 w-full min-w-0 rounded-md border px-3"
              />
              <button disabled={busy} className="h-11 rounded-md bg-primary px-4 font-semibold text-background disabled:opacity-50">
                Add
              </button>
            </form>
            {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          </div>
        </dialog>
      )}
      {open && removing && (
        <dialog
          ref={popup}
          onClose={() => setRemoving(null)}
          aria-labelledby="remove-category-title"
          className="m-auto w-[calc(100%-2rem)] max-w-sm space-y-4 rounded-xl border bg-surface p-4 text-foreground backdrop:bg-black/60"
        >
          <h2 id="remove-category-title" className="font-display text-xl">Are you sure you want to remove this?</h2>
          <p className="text-sm">The category “{removing.name}” will be deleted.</p>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setRemoving(null)} className="h-11 rounded-md border px-4">Cancel</button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                startTransition(async () => {
                  const result = await removeCategory(removing.id);
                  setError(result.error ?? "");
                  setRemoving(null);
                })
              }
              className="h-11 rounded-md bg-red-600 px-4 font-semibold text-white disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
