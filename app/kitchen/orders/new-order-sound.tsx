"use client";

import { useEffect, useRef, useState } from "react";

const KEY = "chopwella-kitchen-sound";
// Optional recording in public/. Without it, the browser speaks the words.
const CLIP = "/sounds/new-order.mp3";

function remember(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {}
}

// Announces when an order appears that was not on the board before.
// The choice is remembered, but after a reload browsers stay silent until the page is tapped once.
export function NewOrderSound({ ids }: { ids: number[] }) {
  const [state, setState] = useState<"off" | "blocked" | "on">("off");
  const audio = useRef<AudioContext | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const seen = useRef(new Set(ids));
  const clip = useRef<Promise<AudioBuffer | null>>(Promise.resolve(null));

  async function announce() {
    const ctx = audio.current;
    if (ctx?.state !== "running") return;
    const buffer = await clip.current;
    if (ctx.state !== "running") return;

    if (buffer) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start();
      return;
    }

    // Two rising notes to get attention, then the words.
    [880, 1320].forEach((frequency, i) => {
      const tone = ctx.createOscillator();
      tone.frequency.value = frequency;
      tone.connect(ctx.destination);
      tone.start(ctx.currentTime + i * 0.2);
      tone.stop(ctx.currentTime + i * 0.2 + 0.2);
    });
    if ("speechSynthesis" in window) {
      setTimeout(() => speechSynthesis.speak(new SpeechSynthesisUtterance("New order received")), 500);
    }
  }

  function start() {
    const ctx = new AudioContext();
    const sync = () => setState(ctx.state === "running" ? "on" : "blocked");
    ctx.onstatechange = sync;
    audio.current = ctx;
    clip.current = fetch(CLIP)
      .then(async (res) => (res.ok ? ctx.decodeAudioData(await res.arrayBuffer()) : null))
      .catch(() => null);
    Promise.resolve().then(sync);
    return ctx;
  }

  function stop() {
    if (!audio.current) return;
    audio.current.onstatechange = null;
    audio.current.close();
    audio.current = null;
  }

  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(KEY) === "on";
    } catch {}
    if (saved) start();
    // Any tap or key elsewhere on the page wakes a blocked sound. The button handles its own.
    const wake = (e: Event) => {
      if (!button.current?.contains(e.target as Node)) audio.current?.resume();
    };
    window.addEventListener("click", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.removeEventListener("click", wake);
      window.removeEventListener("keydown", wake);
      stop();
    };
  }, []);

  useEffect(() => {
    if (ids.some((id) => !seen.current.has(id))) announce();
    ids.forEach((id) => seen.current.add(id));
  }, [ids]);

  async function toggle() {
    if (state === "on") {
      stop();
      remember(false);
      return setState("off");
    }
    const ctx = audio.current ?? start();
    remember(true);
    await ctx.resume();
    setState("on");
    announce();
  }

  return (
    <button ref={button} type="button" className="rounded-md border px-4 py-2" onClick={toggle}>
      {state === "on" ? "Sound is on" : state === "blocked" ? "Tap to resume sound" : "Turn on sound"}
    </button>
  );
}
