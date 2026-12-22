"use client";

import { useState, type ReactNode } from "react";

type Tab = { id: string; label: string; content: ReactNode };

export function Tabs({ tabs, initial }: { tabs: Tab[]; initial?: string }) {
  const [current, setCurrent] = useState(tabs.some((t) => t.id === initial) ? initial : tabs[0].id);

  return (
    <div className="space-y-6">
      <div role="tablist" className="flex flex-wrap justify-between gap-2 border-t pt-4">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={current === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setCurrent(t.id)}
            // The ribbon's notched shape clips the focus outline, so keyboard focus underlines instead.
            className={`ribbon h-11 text-lg focus-visible:underline ${current === t.id ? "" : "opacity-40"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {/* All stay mounted, so typing is not lost when switching tabs. */}
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={current !== t.id} className="space-y-6">
          {t.content}
        </div>
      ))}
    </div>
  );
}
