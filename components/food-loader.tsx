// A steaming bowl, centred in whatever height it is given.
export function FoodLoader({ className = "min-h-dvh" }: { className?: string }) {
  return (
    <div role="status" className={`flex w-full flex-col items-center justify-center gap-3 ${className}`}>
      <svg viewBox="0 0 120 110" aria-hidden="true" className="h-32 w-32" fill="none" strokeLinecap="round">
        <g stroke="var(--foreground)" strokeWidth="4">
          <path className="steam" d="M42 46c-8-9 8-14 0-26" />
          <path className="steam" style={{ animationDelay: "0.5s" }} d="M60 44c-8-10 8-16 0-30" />
          <path className="steam" style={{ animationDelay: "1s" }} d="M78 46c-8-9 8-14 0-26" />
        </g>
        {/* Food heaped above the rim. */}
        <path d="M24 62c4-12 16-10 20-6 4-10 22-10 28 0 8-6 20-4 24 6z" fill="var(--brand)" />
        <path d="M14 62h92c0 24-20 38-46 38S14 86 14 62z" fill="var(--primary)" />
        <path d="M44 104h32" stroke="var(--primary)" strokeWidth="6" />
      </svg>
      <p className="font-display text-lg">Loading…</p>
    </div>
  );
}
