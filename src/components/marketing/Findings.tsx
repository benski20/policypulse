"use client";

import { useState } from "react";
import { IconQuote } from "../ui";

export interface Finding {
  quote: string;
  source: string;
}

/** Quiet carousel of findings computed from real event studies. */
export function Findings({ findings }: { findings: Finding[] }) {
  const [i, setI] = useState(0);
  if (!findings.length) return null;
  const f = findings[i];
  return (
    <div className="mx-auto max-w-4xl text-center">
      <IconQuote className="mx-auto mb-8 h-10 w-10 text-clay/50" />
      <div className="flex min-h-[220px] flex-col items-center justify-center md:min-h-[180px]">
        <p key={i} className="rise mb-8 font-serif text-2xl font-medium leading-normal md:text-3xl">
          {f.quote}
        </p>
        <span className="text-xs font-medium uppercase tracking-widest text-ink/60">— {f.source}</span>
      </div>
      <div className="mt-10 flex justify-center gap-2">
        {findings.map((_, k) => (
          <button
            key={k}
            onClick={() => setI(k)}
            aria-label={`Show finding ${k + 1}`}
            aria-current={k === i}
            className={`h-2 w-2 rounded-full transition-colors ${k === i ? "bg-ink" : "bg-ink/20 hover:bg-ink/40"}`}
          />
        ))}
      </div>
    </div>
  );
}
