"use client";

import { useState } from "react";
import type { OddsSensitivity } from "@/lib/quant";
import type { MarketMatch } from "@/lib/sources/predictionMarkets";
import { IconExternal, Label } from "./ui";

const INK = "#2C1A0E";
const CLAY = "#C9927A";
const pct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(1)}%`;

/** Prediction-market odds that this policy takes effect, and how stocks move with them. */
export function MarketOdds({ markets, primaryId, odds }: { markets: MarketMatch[]; primaryId?: string; odds: Record<string, OddsSensitivity> }) {
  const sens = Object.entries(odds).sort((a, b) => Math.abs(b[1].t) - Math.abs(a[1].t));
  return (
    <section>
      <h3 className="font-serif text-2xl font-medium tracking-tight">Market odds</h3>
      <p className="mb-8 mt-1 max-w-2xl text-sm font-light text-ink/60">
        Prediction markets that resolve on this policy, matched by keyword search and checked by AI. Odds are shown as the chance the policy takes effect.
      </p>
      <ul className="border-t border-ink/10">
        {markets.map((m) => (
          <li key={m.id} className="grid grid-cols-1 items-center gap-4 border-b border-ink/10 py-5 md:grid-cols-[1fr_10rem_6rem]">
            <div>
              <a href={m.url} target="_blank" rel="noreferrer" className="group inline-flex items-start gap-1.5 text-sm leading-snug hover:text-clay">
                {m.question}
                <IconExternal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink/40 group-hover:text-clay" />
              </a>
              <p className="mt-1 text-[11px] font-light text-ink/50">
                {m.source}
                {m.volume ? ` · $${Math.round(m.volume).toLocaleString("en-US")} traded` : ""}
                {m.closes ? ` · closes ${m.closes}` : ""}
                {!m.yesMeansTakesEffect && " · “No” means it takes effect"}
                {m.id === primaryId && " · used for sensitivity"}
              </p>
            </div>
            <Spark points={m.history} />
            <p className="tabular font-serif text-3xl md:text-right">{Math.round(m.probability * 100)}%</p>
          </li>
        ))}
      </ul>

      {sens.length > 0 && (
        <div className="mt-10">
          <Label className="mb-2">How stocks move with the odds</Label>
          <p className="mb-5 max-w-3xl text-xs font-light leading-relaxed text-ink/50">
            Daily market-adjusted returns regressed on daily changes in the odds. “Reliable” means the link is statistically clear (|t| ≥ 2); otherwise the odds have not moved these
            stocks in a measurable way.
          </p>
          <table className="w-full max-w-2xl text-sm font-light">
            <thead>
              <tr className="border-b border-ink/15 text-left text-[11px] uppercase tracking-[0.16em] text-ink/50">
                <th className="pb-3 font-medium">Company</th>
                <th className="pb-3 text-right font-medium">Per +10 pts odds</th>
                <th className="pb-3 text-right font-medium">t</th>
                <th className="pb-3 text-right font-medium">Days</th>
                <th className="pb-3 pl-6 font-medium">Link</th>
              </tr>
            </thead>
            <tbody>
              {sens.map(([t, s]) => {
                const reliable = Math.abs(s.t) >= 2;
                return (
                  <tr key={t} className="border-b border-ink/10">
                    <td className="py-3 font-serif text-base">{t}</td>
                    <td className={`tabular py-3 text-right ${reliable ? (s.slope > 0 ? "text-gain" : "text-loss") : "text-ink/50"}`}>{pct(Math.exp(s.slope * 0.1) - 1)}</td>
                    <td className="tabular py-3 text-right text-ink/60">{s.t.toFixed(1)}</td>
                    <td className="tabular py-3 text-right text-ink/60">{s.n}</td>
                    <td className="py-3 pl-6 text-xs">{reliable ? "Reliable" : <span className="text-ink/45">Not measurable</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Spark({ points }: { points: { date: string; p: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length < 2) return <span className="text-xs font-light text-ink/40">No history</span>;
  const W = 160;
  const H = 40;
  const x = (i: number) => (i / (points.length - 1)) * W;
  const y = (p: number) => H - p * H;
  const d = points.map((pt, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(pt.p).toFixed(1)}`).join("");
  const h = hover != null ? points[hover] : null;
  return (
    <div className="relative">
      <svg
        width={W}
        height={H}
        role="img"
        aria-label="Odds history"
        className="overflow-visible"
        onPointerMove={(e) => setHover(Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - e.currentTarget.getBoundingClientRect().left) / W) * (points.length - 1)))))}
        onPointerLeave={() => setHover(null)}
      >
        <line x1={0} x2={W} y1={y(0.5)} y2={y(0.5)} stroke={INK} strokeOpacity={0.1} strokeDasharray="2 3" />
        <path d={d} fill="none" stroke={INK} strokeWidth={1.25} />
        {h && <circle cx={x(hover!)} cy={y(h.p)} r={3} fill={CLAY} />}
      </svg>
      <p className="tabular mt-1 text-[10px] font-light text-ink/45">{h ? `${h.date}: ${Math.round(h.p * 100)}%` : `${points[0].date} → now`}</p>
    </div>
  );
}
