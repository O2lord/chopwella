"use client";

import { useEffect, useRef, useState } from "react";

export type Pin = { lat: number; lng: number };

// Only the parts of the Maps JavaScript API used here.
type GMap = {
  setCenter(p: Pin): void;
  getZoom(): number;
  setZoom(z: number): void;
  addListener(name: "click", fn: (e: { latLng: { toJSON(): Pin } | null }) => void): { remove(): void };
};
type GMarker = { position: Pin | null };
type Google = {
  maps: {
    importLibrary(name: string): Promise<unknown>;
    Map: new (el: HTMLElement, options: object) => GMap;
    marker: { AdvancedMarkerElement: new (options: { map: GMap }) => GMarker };
  };
};
type MapsWindow = Window & { google?: Google; mapsReady?: () => void; gm_authFailure?: () => void };

const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
let loading: Promise<Google> | null = null;

function loadGoogle() {
  loading ??= new Promise<Google>((resolve, reject) => {
    const w = window as MapsWindow;
    w.mapsReady = () => resolve(w.google!);
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${key}&loading=async&callback=mapsReady`;
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("Maps did not load"));
    };
    document.head.append(script);
  });
  return loading;
}

export function MapPicker({ pin, onPick }: { pin: Pin | null; onPick: (pin: Pin) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState<{ map: GMap; marker: GMarker } | null>(null);
  const [failed, setFailed] = useState(!key);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    (window as MapsWindow).gm_authFailure = () => setFailed(true);
    loadGoogle()
      .then(async (google) => {
        await Promise.all([google.maps.importLibrary("maps"), google.maps.importLibrary("marker")]);
        if (cancelled || !el.current) return;
        // Kano city centre until a pin is chosen.
        const map = new google.maps.Map(el.current, {
          center: { lat: 12.0022, lng: 8.592 },
          zoom: 13,
          mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_ID || "DEMO_MAP_ID",
          gestureHandling: "greedy",
          clickableIcons: false,
        });
        setReady({ map, marker: new google.maps.marker.AdvancedMarkerElement({ map }) });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const listener = ready?.map.addListener("click", (e) => e.latLng && onPick(e.latLng.toJSON()));
    return () => listener?.remove();
  }, [ready, onPick]);

  useEffect(() => {
    if (!ready || !pin) return;
    const position = { lat: pin.lat, lng: pin.lng };
    ready.marker.position = position;
    ready.map.setCenter(position);
    if (ready.map.getZoom() < 17) ready.map.setZoom(17);
  }, [ready, pin]);

  return (
    <>
      {failed && <p role="alert">The map could not load. Use your current location instead.</p>}
      <div ref={el} hidden={failed} className="h-72 w-full rounded-md border" />
    </>
  );
}
