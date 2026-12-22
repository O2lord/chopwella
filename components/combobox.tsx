"use client";

import { useRef, useState } from "react";

// The app's replacement for a native <select>, with search.
// Pass value and onChange to control it, or name and defaultValue inside a form.
export function Combobox<T extends string | number>({
  label,
  options,
  value,
  defaultValue,
  onChange,
  name,
  disabled,
  placeholder = "Choose",
  className = "",
}: {
  label: string;
  options: { id: T; name: string }[];
  value?: T;
  defaultValue?: T;
  onChange?: (id: T) => void;
  name?: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [own, setOwn] = useState(defaultValue);
  const trigger = useRef<HTMLButtonElement>(null);
  const current = value ?? own;
  const selected = options.find((o) => o.id === current)?.name;
  const found = options.filter((o) => o.name.toLowerCase().includes(search.trim().toLowerCase()));

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  function pick(id: T) {
    setOwn(id);
    onChange?.(id);
    close();
  }

  return (
    <div
      className={`relative ${className}`}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.preventDefault(); // close the list, not the dialog
          close();
        }
      }}
    >
      {name && <input type="hidden" name={name} value={current ?? ""} disabled={disabled} />}
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-label={`${label}: ${selected ?? placeholder}`}
        // Safari does not focus clicked buttons, which would close and reopen the list.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setSearch("");
          setOpen(!open);
        }}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-md border px-3 text-left disabled:opacity-50"
      >
        <span className="truncate">{selected ?? placeholder}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className={`h-5 w-5 shrink-0 ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="absolute z-30 mt-1 w-full min-w-56 rounded-md border bg-surface shadow-lg">
          <input
            type="search"
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault(); // do not submit the surrounding form
              if (found[0]) pick(found[0].id);
            }}
            placeholder="Search"
            aria-label={`Search ${label}`}
            className="h-11 w-full border-b bg-transparent px-3"
          />
          {/* Keeps focus in the search box so a click is not lost to the blur above. */}
          <ul className="max-h-60 overflow-y-auto" onMouseDown={(e) => e.preventDefault()}>
            {found.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  aria-pressed={o.id === current}
                  onClick={() => pick(o.id)}
                  className="w-full px-3 py-2 text-left hover:bg-background aria-pressed:text-primary"
                >
                  {o.name}
                </button>
              </li>
            ))}
            {!found.length && <li className="px-3 py-2 text-sm opacity-70">No match</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
