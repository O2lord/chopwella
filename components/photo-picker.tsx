"use client";

import { useState } from "react";

type Props = { url: string | null; alt: string; busy: boolean; round?: boolean; onPick: (file: File) => void };

// Tap the empty frame to add a photo, or the photo to view and change it.
export function PhotoPicker({ url, alt, busy, round, onPick }: Props) {
  const [viewing, setViewing] = useState(false);
  const shape = round ? "size-28 rounded-full" : "h-32 w-40 rounded-md";

  const input = (
    <input
      type="file"
      accept="image/jpeg,image/png,image/webp"
      disabled={busy}
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setViewing(false);
        onPick(file);
      }}
      className="sr-only"
    />
  );

  return (
    <div className="flex flex-col items-center gap-2">
      {url ? (
        <button type="button" disabled={busy} onClick={() => setViewing(true)} aria-label={`View or change ${alt}`} className={`${shape} cursor-pointer overflow-hidden disabled:opacity-50`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={alt} className="size-full object-cover" />
        </button>
      ) : (
        <label className={`${shape} grid cursor-pointer place-items-center border border-dashed text-sm focus-within:outline-2`}>
          {busy ? "Uploading…" : "Add photo"}
          {input}
        </label>
      )}
      {busy && url && <p role="status" className="text-sm">Uploading…</p>}

      {viewing && url && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onClose={(e) => {
            // Keep a surrounding dialog open.
            e.stopPropagation();
            setViewing(false);
          }}
          aria-label={alt}
          className="m-auto w-[calc(100%-2rem)] max-w-sm space-y-4 rounded-xl border bg-surface p-4 text-foreground backdrop:bg-black/60"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={alt} className="max-h-[60dvh] w-full rounded-lg object-contain" />
          <div className="flex justify-end gap-3">
            <button type="button" className="h-11 rounded-md border px-4" onClick={() => setViewing(false)}>Close</button>
            <label className="flex h-11 cursor-pointer items-center rounded-md bg-primary px-4 font-semibold text-background focus-within:outline-2">
              Change photo
              {input}
            </label>
          </div>
        </dialog>
      )}
    </div>
  );
}
