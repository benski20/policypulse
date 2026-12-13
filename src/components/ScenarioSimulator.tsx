"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { Precedent } from "@/lib/precedents";
import type { ProjectionSet } from "@/lib/projection";
import type { CompanyExposure, Scenarios } from "@/lib/types";
import { ProjectionView, type ScenarioMode } from "./ProjectionView";
import { Change, ExposureMark, Label } from "./ui";

type Mode = ScenarioMode;

export function ScenarioSimulator({
  companies,
  scenarios,
  precedents,
  likelihood,
  projection,
  oddsPanel,
}: {
  companies: CompanyExposure[];
  scenarios?: Scenarios;
  precedents: Precedent[];
  likelihood?: number;
  projection?: ProjectionSet | null;
  oddsPanel?: ReactNode;
}) {
  // Prefer prediction-market odds over the stage baseline when a market matches.
  const prob = projection?.probability ?? likelihood;
  const fromMarket = projection?.probabilitySource?.kind === "market";
  const [mode, setMode] = useState<Mode>("enacted");
  const takesEffect = mode !== "stalled";
  const gain = companies.filter((c) => c.direction === (takesEffect ? "positive" : "negative"));
  const lose = companies.filter((c) => c.direction === (takesEffect ? "negative" : "positive"));
  const mixed = companies.filter((c) => c.direction === "mixed");
  const narrative =
    mode === "weighted" && prob !== undefined
      ? `Blends both outcomes by the ${Math.round(prob * 100)}% ${fromMarket ? "prediction-market" : "stage-based"} chance this takes effect. ${scenarios?.ifEnacted ?? ""}`
      : scenarios
    ? mode === "enacted"
      ? scenarios.ifEnacted
      : scenarios.ifStalled
    : mode === "enacted"
      ? "Companies with positive exposure would benefit; those with negative exposure would face headwinds."
      : "Expected benefits would not materialize, and companies facing headwinds would be spared.";

  return (
    <div className="space-y-14">
      <div>
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex border border-ink/15 p-1" role="tablist" aria-label="Scenario">
            {(
              [
                ["enacted", "If it takes effect"],
                ["stalled", "If it stalls"],
                ...(prob !== undefined ? ([["weighted", "Weighted by likelihood"]] as const) : []),
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={`px-4 py-2 text-sm transition-colors duration-300 ${mode === m ? "bg-ink text-cream" : "font-light text-ink/60 hover:text-ink"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {prob !== undefined && (
            <p className="text-xs font-light text-ink/60">
              {fromMarket ? "Prediction markets" : "Stage baseline"}: <span className="tabular font-medium text-ink">{Math.round(prob * 100)}%</span> chance it takes effect
            </p>
          )}
        </div>
        <p key={mode} className="rise max-w-3xl font-serif text-xl font-medium leading-relaxed md:text-2xl">
          {narrative}
        </p>
        <p className="mt-4 text-xs font-light text-ink/50">A modeled scenario describing direction of exposure. It is not a forecast of prices.</p>
      </div>

      {oddsPanel}

      {projection && projection.inputs.length > 0 && (
        <section>
          <h3 className="font-serif text-2xl font-medium tracking-tight">Projection</h3>
          <p className="mb-8 mt-1 max-w-2xl text-sm font-light text-ink/60">
            Where prices could go under this scenario: 2,000 simulated paths from each stock’s own past daily moves, plus the policy effect where one has been measured.
          </p>
          <ProjectionView set={projection} mode={mode} />
        </section>
      )}

      <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
        <Column title="Potential winners" dot="bg-gain" items={gain} />
        <Column title="Potential losers" dot="bg-loss" items={lose} />
      </div>
      {mixed.length > 0 && (
        <p className="-mt-6 text-xs font-light text-ink/60">
          Mixed either way: <span className="text-ink">{mixed.map((c) => c.ticker).join(", ")}</span>
        </p>
      )}

      {scenarios?.watchFor.length ? (
        <div>
          <Label className="mb-5">Signals to watch</Label>
          <ol className="space-y-4">
            {scenarios.watchFor.map((w, i) => (
              <li key={w} className="flex gap-5 border-b border-ink/10 pb-4 text-sm font-light leading-relaxed">
                <span className="font-serif text-ink/40">0{i + 1}</span>
                {w}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {precedents.length > 0 && (
        <div>
          <Label className="mb-2">Comparable precedents</Label>
          <p className="mb-5 text-xs font-light text-ink/50">Average market-adjusted return (beta vs the S&amp;P 500) of each case’s expected winners and losers, from first milestone to signing.</p>
          <ul className="border-t border-ink/10">
            {precedents.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/10 py-4">
                <Link href={`/app/policy/${p.id}`} className="font-serif text-lg transition-colors hover:text-clay">
                  {p.title}
                </Link>
                <span className="flex gap-8 text-sm font-light">
                  <span>
                    <span className="mr-2 text-xs text-ink/50">Winners</span>
                    <Change value={p.winnersExcessDuring} />
                  </span>
                  <span>
                    <span className="mr-2 text-xs text-ink/50">Losers</span>
                    <Change value={p.losersExcessDuring} />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Column({ title, dot, items }: { title: string; dot: string; items: CompanyExposure[] }) {
  return (
    <div>
      <p className="mb-4 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-ink/60">
        <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
        {title}
      </p>
      {items.length === 0 ? (
        <p className="border-t border-ink/10 pt-4 text-sm font-light text-ink/50">None identified.</p>
      ) : (
        <ul className="border-t border-ink/10">
          {items.map((c) => (
            <li key={c.ticker} className="border-b border-ink/10">
              <Link href={`/app/company/${c.ticker}`} className="group flex items-center justify-between py-3">
                <span>
                  <span className="font-serif text-lg transition-colors group-hover:text-clay">{c.ticker}</span>
                  <span className="ml-3 text-xs font-light text-ink/50">{c.name}</span>
                </span>
                <ExposureMark level={c.exposure} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
