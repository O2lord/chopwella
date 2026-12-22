"use client";

import { useActionState, useState, useTransition } from "react";
import { MapPicker, type Pin } from "@/app/(customer)/checkout/map-picker";
import { PhotoPicker } from "@/components/photo-picker";
import { createClient } from "@/lib/supabase/client";
import { addLocation, changePassword, removeLocation, saveAvatar, saveDetails, type FormState } from "./actions";

const field = "h-11 w-full rounded-md border px-3";
const primary = "h-11 rounded-md bg-primary px-4 font-semibold text-background disabled:opacity-50";
const plain = "h-11 rounded-md border px-4 disabled:opacity-40";

function Status({ state }: { state: FormState }) {
  if (state.error) return <p role="alert" className="text-sm text-red-400">{state.error}</p>;
  return state.message ? <p role="status" className="text-sm">{state.message}</p> : null;
}

export function AvatarForm({ userId, url }: { userId: string; url: string | null }) {
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  function upload(file: File) {
    setError("");
    start(async () => {
      const path = `${userId}/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
      const { error } = await createClient().storage.from("avatars").upload(path, file);
      if (error) return setError("Upload failed. Use a JPG, PNG or WebP under 2 MB.");
      setError((await saveAvatar(path)).error ?? "");
    });
  }

  return (
    <section className="flex flex-col items-center gap-2">
      <PhotoPicker url={url} alt="Your photo" busy={busy} round onPick={upload} />
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </section>
  );
}

export function DetailsForm({ fullName, username, email, phone, editable }: { fullName: string; username: string; email: string; phone: string; editable: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveDetails, {});
  const values = state.values ?? { full_name: fullName, username, phone };

  // The buttons sit outside the form: the password pop-up has its own form, and forms cannot be nested.
  return (
    <div className="space-y-3">
    <form id="details-form" action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1">
          <span>Username (optional)</span>
          <input name="username" disabled={!editable} autoComplete="username" autoCapitalize="none" maxLength={20} defaultValue={values.username} className={field} />
        </label>
        <label className="block space-y-1">
          <span>Full name</span>
          <input name="full_name" disabled={!editable} autoComplete="name" required defaultValue={values.full_name} className={field} />
        </label>
        <label className="block space-y-1">
          <span>Email</span>
          <input type="email" readOnly value={email} className={`${field} opacity-70`} />
        </label>
        <label className="block space-y-1">
          <span>Phone number</span>
          <input name="phone" disabled={!editable} type="tel" autoComplete="tel" required defaultValue={values.phone} className={field} />
        </label>
      </div>
      <Status state={state} />
    </form>
      <div className="flex flex-wrap gap-3">
        {editable && <button form="details-form" disabled={pending} className={primary}>{pending ? "Saving…" : "Save details"}</button>}
        <PasswordButton />
      </div>
    </div>
  );
}

type Saved = { id: number; lat: number; lng: number; name: string; landmark: string };

export function Locations({ saved }: { saved: Saved[] }) {
  const [adding, setAdding] = useState(false);
  const [pin, setPin] = useState<Pin | null>(null);
  const [name, setName] = useState("");
  const [landmark, setLandmark] = useState("");
  const [removing, setRemoving] = useState<Saved | null>(null);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  function locate() {
    setError("");
    if (!navigator.geolocation) return setError("This phone cannot share its location. Tap the map instead.");
    navigator.geolocation.getCurrentPosition(
      (p) => setPin({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setError("Location is not available. Tap the map instead."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function save() {
    if (!name.trim()) return setError("Give this location a name.");
    if (!pin) return setError("Tap the map to set the location.");
    setError("");
    start(async () => {
      const result = await addLocation(pin.lat, pin.lng, name, landmark);
      if (result.error) return setError(result.error);
      setAdding(false);
      setPin(null);
      setName("");
      setLandmark("");
    });
  }

  return (
    <section className="space-y-3">
      {!saved.length && <p className="text-sm opacity-70">No saved locations yet.</p>}
      <ul>
        {saved.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 border-b py-2">
            <a href={`https://www.google.com/maps?q=${s.lat},${s.lng}`} target="_blank" rel="noreferrer" className="min-w-0 break-words">
              <span className="block font-semibold underline">{s.name || "Saved pin"}</span>
              {s.landmark && <span className="block text-sm opacity-70">{s.landmark}</span>}
            </a>
            <button type="button" className={plain} onClick={() => setRemoving(s)}>Remove</button>
          </li>
        ))}
      </ul>

      {adding ? (
        <div className="space-y-3">
          <label className="block space-y-1">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. Home or Office" className={field} />
          </label>
          <button type="button" className={plain} onClick={locate}>Use my current location</button>
          <MapPicker pin={pin} onPick={setPin} />
          <label className="block space-y-1">
            <span>Landmark (optional)</span>
            <input value={landmark} onChange={(e) => setLandmark(e.target.value)} maxLength={200} placeholder="e.g. blue gate opposite the mosque" className={field} />
          </label>
          <div className="flex gap-3">
            <button type="button" className={plain} onClick={() => setAdding(false)}>Cancel</button>
            <button type="button" className={primary} disabled={busy} onClick={save}>Save location</button>
          </div>
        </div>
      ) : (
        <button type="button" className={plain} onClick={() => setAdding(true)}>Add location</button>
      )}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

      {removing && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onClose={() => setRemoving(null)}
          aria-labelledby="remove-location-title"
          className="m-auto w-[calc(100%-2rem)] max-w-sm space-y-4 rounded-xl border bg-surface p-4 text-foreground backdrop:bg-black/60"
        >
          <h2 id="remove-location-title" className="font-display text-xl">Are you sure you want to remove this?</h2>
          <p className="text-sm">{removing.name || removing.landmark || "This saved pin"} will be removed.</p>
          <div className="flex justify-end gap-3">
            <button type="button" className={plain} onClick={() => setRemoving(null)}>Cancel</button>
            <button
              type="button"
              disabled={busy}
              className="h-11 rounded-md bg-red-600 px-4 font-semibold text-white"
              onClick={() =>
                start(async () => {
                  setError((await removeLocation(removing.id)).error ?? "");
                  setRemoving(null);
                })
              }
            >
              Remove
            </button>
          </div>
        </dialog>
      )}
    </section>
  );
}

function PasswordButton() {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button type="button" className={plain} onClick={() => setOpen(true)}>Change password</button>
      {open && <PasswordDialog onClose={() => setOpen(false)} />}
    </div>
  );
}

// Mounted only while open, so the fields and messages start empty each time.
function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changePassword, {});

  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onClose={onClose}
      aria-labelledby="password-title"
      className="m-auto w-[calc(100%-2rem)] max-w-sm space-y-4 rounded-xl border bg-surface p-4 text-foreground backdrop:bg-black/60"
    >
      <h2 id="password-title" className="font-display text-xl">Change password</h2>
      <form action={action} className="space-y-3">
        <label className="block space-y-1">
          <span>Current password</span>
          <input name="current" type="password" autoComplete="current-password" required className={field} />
        </label>
        <label className="block space-y-1">
          <span>New password</span>
          <input name="next" type="password" autoComplete="new-password" minLength={8} required className={field} />
        </label>
        <label className="block space-y-1">
          <span>Type the new password again</span>
          <input name="confirm" type="password" autoComplete="new-password" minLength={8} required className={field} />
        </label>
        <Status state={state} />
        <div className="flex justify-end gap-3">
          <button type="button" className={plain} onClick={onClose}>Close</button>
          <button disabled={pending} className={primary}>{pending ? "Changing…" : "Change password"}</button>
        </div>
      </form>
    </dialog>
  );
}
