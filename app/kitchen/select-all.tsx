"use client";

import { useEffect, useRef } from "react";

const items = (form: HTMLFormElement) => [...form.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name^="available_"]')];

// Ticks or unticks every item in the surrounding form. Nothing is saved until Save changes.
export function SelectAll() {
  const ref = useRef<HTMLInputElement>(null);

  function sync() {
    const box = ref.current;
    if (!box?.form) return;
    const all = items(box.form);
    const ticked = all.filter((i) => i.checked).length;
    box.checked = all.length > 0 && ticked === all.length;
    box.indeterminate = ticked > 0 && ticked < all.length;
  }

  // Runs after every render, so it also catches values that changed on the server.
  useEffect(() => {
    sync();
    const form = ref.current?.form;
    const afterReset = () => setTimeout(sync);
    form?.addEventListener("change", sync);
    form?.addEventListener("reset", afterReset);
    return () => {
      form?.removeEventListener("change", sync);
      form?.removeEventListener("reset", afterReset);
    };
  });

  return (
    <label className="mb-3 flex w-fit items-center gap-2 font-semibold">
      <input
        ref={ref}
        type="checkbox"
        className="size-5"
        onChange={(e) => {
          if (e.target.form) items(e.target.form).forEach((i) => (i.checked = e.target.checked));
        }}
      />
      Select all
    </label>
  );
}
