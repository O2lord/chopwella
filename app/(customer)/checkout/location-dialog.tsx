"use client";

import { useState } from "react";
import { currentPosition } from "./current-position";
import { MapPicker, type Pin } from "./map-picker";

export type Saved = { id: number; lat: number; lng: number; name: string; landmark: string };
export type Choice = { pin: Pin; landmark: string; save: boolean; gps: boolean };

const button = "h-10 rounded-md border px-3 disabled:opacity-40";

// A saved place within about 50 m counts as that place.
export const savedAt = (saved: Saved[], pin: Pin) =>
  saved.find((s) => Math.abs(s.lat - pin.lat) < 0.0005 && Math.abs(s.lng - pin.lng) < 0.0005);

// Mounted only while open, so it starts from the current choice each time.
export function LocationDialog({ current, saved, onUse, onClose }: {
  current: Choice | null;
  saved: Saved[];
  onUse: (choice: Choice) => void;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState<Choice | null>(current);
  const [error, setError] = useState("");
  const place = choice && savedAt(saved, choice.pin);

  function move(pin: Pin, gps: boolean) {
    const match = savedAt(saved, pin);
    setChoice((old) => {
      if (match) return { pin: { lat: match.lat, lng: match.lng }, landmark: match.landmark, save: false, gps };
      // A landmark typed for a new spot stays; one that belongs to a saved place does not.
      const typed = old && !savedAt(saved, old.pin);
      return { pin, gps, landmark: typed ? old.landmark : "", save: typed ? old.save : saved.length === 0 };
    });
  }

  function locate() {
    setError("");
    currentPosition().then(
      (here) => move(here, true),
      () => setError("Location is not available. Tap the map instead."),
    );
  }

  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onClose={onClose}
      aria-labelledby="location-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg space-y-3 overflow-y-auto rounded-xl border bg-surface p-4 text-foreground backdrop:bg-black/60"
    >
      <h2 id="location-title" className="font-display text-xl">Delivery location</h2>
      <div className="flex flex-wrap gap-2">
        {saved.map((s) => (
          <button key={s.id} type="button" className={button} onClick={() => move({ lat: s.lat, lng: s.lng }, false)}>
            {s.name || s.landmark || "Saved pin"}
          </button>
        ))}
        <button type="button" className={button} onClick={locate}>Use my current location</button>
      </div>
      <p className="text-sm opacity-70">Tap the map where we should deliver.</p>
      <MapPicker pin={choice?.pin ?? null} onPick={(pin) => move(pin, false)} />
      <label className="block">
        Landmark (optional)
        <input
          className="mt-1 block w-full rounded-md border p-2"
          value={choice?.landmark ?? ""}
          disabled={!choice}
          onChange={(e) => choice && setChoice({ ...choice, landmark: e.target.value })}
          maxLength={200}
          placeholder="e.g. blue gate opposite the mosque"
        />
      </label>
      {choice && !place && (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={choice.save} onChange={(e) => setChoice({ ...choice, save: e.target.checked })} />
          Save this location
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="flex justify-end gap-3">
        <button type="button" className={button} onClick={onClose}>Cancel</button>
        <button type="button" disabled={!choice} className="h-10 rounded-md bg-primary px-4 font-semibold text-background disabled:opacity-40" onClick={() => choice && onUse(choice)}>
          Use this location
        </button>
      </div>
    </dialog>
  );
}
