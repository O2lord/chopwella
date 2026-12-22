"use client";

import { useState } from "react";
import { MapPicker, type Pin } from "@/app/(customer)/checkout/map-picker";

export function KitchenPin({ initial }: { initial: Pin | null }) {
  const [pin, setPin] = useState(initial);
  const [error, setError] = useState("");

  function locate() {
    setError("");
    if (!navigator.geolocation) return setError("This device cannot share its location. Tap the map instead.");
    navigator.geolocation.getCurrentPosition(
      (p) => setPin({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setError("Location is not available. Tap the map instead."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <div className="space-y-2">
      <p>Kitchen location</p>
      <button type="button" className="h-11 rounded-md border px-4" onClick={locate}>Use my current location</button>
      <MapPicker pin={pin} onPick={setPin} />
      {error && <p role="alert">{error}</p>}
      {!pin && <p className="text-sm opacity-70">Not set: every order pays the same fee.</p>}
      <input type="hidden" name="lat" value={pin?.lat ?? ""} />
      <input type="hidden" name="lng" value={pin?.lng ?? ""} />
    </div>
  );
}
