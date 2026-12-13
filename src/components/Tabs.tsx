"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";

const subscribeHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

/** Underlined text tabs. Panels stay mounted so streamed content is kept. A URL hash (#outlook) opens a tab directly. */
export function Tabs({ tabs }: { tabs: { id: string; label: string; content: ReactNode }[] }) {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash.slice(1), () => "");
  const [chosen, setChosen] = useState<string | null>(null);
  const active = chosen ?? (tabs.some((t) => t.id === hash) ? hash : tabs[0]?.id);
  const setActive = (id: string) => {
    setChosen(id);
    history.replaceState(null, "", `#${id}`);
  };
  return (
    <div>
      <div role="tablist" className="hide-scrollbar mb-10 flex gap-8 overflow-x-auto border-b border-ink/10">
        {tabs.map((t) => {
          const on = t.id === active;
          return (
            <button
              key={t.id}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={on}
              aria-controls={`panel-${t.id}`}
              onClick={() => setActive(t.id)}
              className={`-mb-px whitespace-nowrap border-b pb-3 text-sm transition-colors duration-300 ${on ? "border-ink text-ink" : "border-transparent font-light text-ink/50 hover:text-ink"}`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={t.id !== active}>
          {t.content}
        </div>
      ))}
    </div>
  );
}
