"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ProjectionSet } from "@/lib/projection";
import { smoothedMean } from "@/lib/analogMath";
import { rankAmong, seedFrom, simulate } from "@/lib/simulate";
import { Label } from "./ui";

export type ScenarioMode = "enacted" | "stalled" | "weighted";

const INK = "#2C1A0E";
const CLAY = "#C9927A";
const H = 300;
const PAD = { top: 20, right: 16, bottom: 30, left: 52 };
/** Extra right margin for the path labels. */
const LABEL_PAD = 84;
const DROP = Math.log(0.8);
const HORIZONS = [
  { days: 21, label: "1M" },
  { days: 63, label: "3M" },
  { days: 126, label: "6M" },
] as const;
const MAX_H = 126;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDate = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ’${d.slice(2, 4)}`;
const money = (v: number) => `$${v >= 1000 ? v.toFixed(0) : v.toFixed(2)}`;
const pctPts = (slope: number) => pct(Math.exp(slope * 0.1) - 1);
const pct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(1)}%`;

export function ProjectionView({ set, mode }: { set: ProjectionSet; mode: ScenarioMode }) {
  const [ticker, setTicker] = useState(set.inputs[0]?.ticker);
  const [horizon, setHorizon] = useState<number>(126);
  const [showAnalogs, setShowAnalogs] = useState(false);
  const [showSims, setShowSims] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const [hoverLine, setHoverLine] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(760);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(300, el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const input = set.inputs.find((i) => i.ticker === ticker) ?? set.inputs[0];
  const p = mode === "enacted" ? 1 : mode === "stalled" ? 0 : (set.probability ?? 1);
  const off = set.analogOffset;
  const usesOdds = !!input?.odds && Math.abs(input.odds.t) >= 2 && set.probability !== undefined;

  // One simulation per company and scenario mode, always to six months; the horizon buttons only crop it.
  const sim = useMemo(() => {
    if (!input) return null;
    const paths = input.analogs.map((a) => a.path);
    const smooth = smoothedMean(paths);
    const len = smooth.length;
    // Scaled by the weight the backtest supports: precedents have not reliably predicted the next law's effect.
    const tilt = (t: number) => (len ? set.analogWeight * (smooth[Math.min(off + t, len - 1)] - smooth[Math.min(off, len - 1)]) : 0);
    // When the stock reliably moves with prediction-market odds, use that instead:
    // resolving to "takes effect" moves it by slope × (1 − p), to "fails" by −slope × p.
    const implied = usesOdds ? input.odds! : null;
    const pNow = set.probability ?? 0.5;
    const effect = (t: number): [number, number] =>
      implied ? (t === 0 ? [0, 0] : [implied.slope * (1 - pNow), -implied.slope * pNow]) : [tilt(t), 0];
    const result = simulate({ returns: input.returns, horizon: MAX_H, p, effect, mode: set.noise, paths: 2000, seed: seedFrom(input.ticker), samples: 200, finalsAt: HORIZONS.map((h) => h.days) });
    return { result, effect, paths };
  }, [input, p, off, usesOdds, set.probability, set.analogWeight, set.noise]);

  const model = (() => {
    if (!input || !sim) return null;
    const P0 = input.history.at(-1)!.close;
    const at = (t: number) => {
      const d = sim.result.days[t];
      const [m1, m0] = sim.effect(t);
      return {
        t,
        median: P0 * Math.exp(d.p50),
        p25: P0 * Math.exp(d.p25),
        p75: P0 * Math.exp(d.p75),
        p10: P0 * Math.exp(d.p10),
        p90: P0 * Math.exp(d.p90),
        above: d.above,
        drop: d.drop,
        tilt: p * m1 + (1 - p) * m0,
      };
    };
    const future = Array.from({ length: horizon + 1 }, (_, t) => at(t));
    const table = HORIZONS.map((h) => ({ ...h, ...at(h.days) }));
    const analogLines = sim.paths.map((path) => Array.from({ length: horizon + 1 }, (_, t) => P0 * Math.exp(path[Math.min(off + t, path.length - 1)] - path[Math.min(off, path.length - 1)])));
    // Example paths. Every simulated path is equally likely; three are picked because they end
    // near the 90th, 50th and 10th percentile at this horizon, so they read as good, typical
    // and bad cases. A dozen others are drawn faintly for texture.
    const pool = sim.result.samples;
    const finals = sim.result.finals[horizon];
    const end = sim.result.days[horizon];
    const used = new Set<number>();
    const closest = (target: number) => {
      let best = -1;
      for (let i = 0; i < pool.length; i++) if (!used.has(i) && (best < 0 || Math.abs(pool[i][horizon] - target) < Math.abs(pool[best][horizon] - target))) best = i;
      used.add(best);
      return best;
    };
    const describe = (i: number, id: string, label?: string) => {
      const path = pool[i].slice(0, horizon + 1);
      let peak = 0;
      let fell = false;
      for (const v of path) {
        peak = Math.max(peak, v);
        if (v - peak <= DROP) fell = true;
      }
      return { id, label, values: path.map((v) => P0 * Math.exp(v)), endPrice: P0 * Math.exp(path[horizon]), rank: finals ? rankAmong(finals, path[horizon]) : 0.5, fell };
    };
    const reps = pool.length
      ? [
          describe(closest(end.p90), "good", "Good case"),
          describe(closest(end.p50), "typical", "Typical case"),
          describe(closest(end.p10), "bad", "Bad case"),
        ]
      : [];
    const background = pool
      .map((_, i) => i)
      .filter((i) => !used.has(i))
      .slice(0, 12)
      .map((i) => describe(i, `bg${i}`));
    return { P0, future, table, analogLines, reps, background };
  })();

  if (!input || !model) return null;

  const hist = input.history;
  const nHist = hist.length - 1;
  const padRight = showSims ? LABEL_PAD : PAD.right;
  const iw = width - PAD.left - padRight;
  const ih = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + ((i + nHist) / (nHist + horizon)) * iw; // i: -nHist..horizon
  const values = [...hist.map((h) => h.close), ...model.future.flatMap((f) => [f.p10, f.p90]), ...(showAnalogs ? model.analogLines.flat() : []), ...(showSims ? [...model.reps, ...model.background].flatMap((l) => l.values) : [])];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const padv = (hi - lo) * 0.08 || 1;
  const y = (v: number) => PAD.top + (1 - (v - (lo - padv)) / (hi - lo + 2 * padv)) * ih;

  const histPath = hist.map((h, i) => `${i ? "L" : "M"}${x(i - nHist).toFixed(1)},${y(h.close).toFixed(1)}`).join("");
  const band = (a: "p10" | "p25", b: "p90" | "p75") =>
    model.future.map((f, i) => `${i ? "L" : "M"}${x(f.t).toFixed(1)},${y(f[b]).toFixed(1)}`).join("") +
    [...model.future].reverse().map((f) => `L${x(f.t).toFixed(1)},${y(f[a]).toFixed(1)}`).join("") +
    "Z";
  const medianPath = model.future.map((f, i) => `${i ? "L" : "M"}${x(f.t).toFixed(1)},${y(f.median).toFixed(1)}`).join("");
  const yTicks = (() => {
    const step0 = (hi - lo) / 4 || 1;
    const mag = 10 ** Math.floor(Math.log10(step0));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
    const out: number[] = [];
    for (let v = Math.ceil((lo - padv) / step) * step; v <= hi + padv; v += step) out.push(v);
    return out;
  })();

  const onMove = (e: React.PointerEvent<SVGElement>) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return;
    const px = e.clientX - box.left - PAD.left;
    setHover(Math.round((px / iw) * (nHist + horizon)) - nHist);
  };
  const lines = showSims ? [...model.background, ...model.reps] : [];
  const activeLine = lines.find((l) => l.id === hoverLine) ?? null;
  const horizonLabel = HORIZONS.find((h) => h.days === horizon)?.label ?? "";
  const hv = hover == null ? null : hover <= 0 ? { kind: "past" as const, h: hist[hover + nHist] } : { kind: "future" as const, f: model.future[hover] };

  const noAnalogs = input.analogBasis === "none" && !usesOdds;
  const cases = [...new Set(input.analogs.map((a) => a.caseTitle))];

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="hide-scrollbar flex gap-5 overflow-x-auto" role="tablist" aria-label="Company">
          {set.inputs.map((i) => (
            <button
              key={i.ticker}
              role="tab"
              aria-selected={i.ticker === input.ticker}
              onClick={() => {
                setTicker(i.ticker);
                setHover(null);
              }}
              className={`border-b pb-1 text-sm transition-colors ${i.ticker === input.ticker ? "border-ink text-ink" : "border-transparent font-light text-ink/50 hover:text-ink"}`}
            >
              {i.ticker}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-5 text-xs font-light">
          <div className="flex gap-3" role="group" aria-label="Horizon">
            {HORIZONS.map((h) => (
              <button key={h.days} onClick={() => setHorizon(h.days)} aria-pressed={horizon === h.days} className={horizon === h.days ? "text-ink underline underline-offset-4" : "text-ink/50 hover:text-ink"}>
                {h.label}
              </button>
            ))}
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-ink/60">
            <input
              type="checkbox"
              checked={showSims}
              onChange={(e) => {
                setShowSims(e.target.checked);
                setHoverLine(null);
              }}
              className="accent-ink"
            />
            Example paths
          </label>
          {!noAnalogs && (
            <label className="flex cursor-pointer items-center gap-2 text-ink/60">
              <input type="checkbox" checked={showAnalogs} onChange={(e) => setShowAnalogs(e.target.checked)} className="accent-ink" />
              Precedent paths
            </label>
          )}
        </div>
      </div>

      <div ref={ref} className="relative">
        <svg ref={svgRef} width={width} height={H} className="block max-w-full overflow-visible" role="img" aria-label={`Projected price range for ${input.ticker}`}>
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={width - padRight} y1={y(v)} y2={y(v)} stroke={INK} strokeOpacity={0.07} />
              <text x={PAD.left - 10} y={y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK} fillOpacity={0.45} className="tabular">
                {v < 10 ? v.toFixed(2) : v.toFixed(0)}
              </text>
            </g>
          ))}
          <text x={x(-nHist)} y={H - 6} fontSize={11} fill={INK} fillOpacity={0.45}>
            {fmtDate(hist[0].date)}
          </text>
          <text x={x(0)} y={H - 6} fontSize={11} fill={INK} fillOpacity={0.7} textAnchor="middle">
            Today
          </text>
          {HORIZONS.filter((h) => h.days <= horizon).map((h) => (
            <text key={h.days} x={x(h.days)} y={H - 6} fontSize={11} fill={INK} fillOpacity={0.45} textAnchor={h.days === horizon ? "end" : "middle"}>
              +{h.label}
            </text>
          ))}
          <line x1={x(0)} x2={x(0)} y1={PAD.top} y2={H - PAD.bottom} stroke={INK} strokeOpacity={0.25} strokeDasharray="2 5" />

          <path d={band("p10", "p90")} fill={CLAY} fillOpacity={0.14} />
          <path d={band("p25", "p75")} fill={CLAY} fillOpacity={0.26} />
          {lines.map((l) => {
            const strong = !!l.label;
            const active = l.id === hoverLine;
            return (
              <path
                key={l.id}
                d={l.values.map((v, t) => `${t ? "L" : "M"}${x(t).toFixed(1)},${y(v).toFixed(1)}`).join("")}
                fill="none"
                stroke={INK}
                strokeOpacity={active ? 0.9 : strong ? 0.6 : 0.14}
                strokeWidth={active ? 2 : strong ? 1.5 : 1}
              />
            );
          })}
          {model.reps.length > 0 &&
            showSims &&
            (() => {
              // Labels at the right edge, nudged apart so they never overlap.
              const placed = model.reps.map((l) => ({ l, y: y(l.endPrice) })).sort((a, b) => a.y - b.y);
              for (let i = 1; i < placed.length; i++) placed[i].y = Math.max(placed[i].y, placed[i - 1].y + 14);
              return placed.map(({ l, y: ly }) => (
                <text key={l.id} x={x(horizon) + 8} y={ly} dy="0.32em" fontSize={11} fill={INK} fillOpacity={l.id === hoverLine ? 1 : 0.7}>
                  {l.label}
                </text>
              ));
            })()}
          {showAnalogs &&
            model.analogLines.map((line, k) => (
              <path
                key={k}
                d={line.map((v, t) => `${t ? "L" : "M"}${x(t).toFixed(1)},${y(v).toFixed(1)}`).join("")}
                fill="none"
                stroke={INK}
                strokeOpacity={0.35}
                strokeWidth={1}
                strokeDasharray="2 3"
              />
            ))}
          <path d={histPath} fill="none" stroke={INK} strokeWidth={1.75} strokeLinejoin="round" />
          <path d={medianPath} fill="none" stroke={CLAY} strokeWidth={2} strokeDasharray="5 4" />
          <circle cx={x(0)} cy={y(model.P0)} r={4} fill={INK} stroke="#FAF7F2" strokeWidth={2} />

          {hv && hover != null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke={CLAY} strokeOpacity={0.8} />
              <circle cx={x(hover)} cy={y(hv.kind === "past" ? hv.h.close : hv.f.median)} r={4.5} fill={CLAY} stroke="#FAF7F2" strokeWidth={2} />
            </g>
          )}
          <rect x={PAD.left} y={PAD.top} width={iw} height={ih} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
          {lines.map((l) => (
            <path
              key={`hit-${l.id}`}
              d={l.values.map((v, t) => `${t ? "L" : "M"}${x(t).toFixed(1)},${y(v).toFixed(1)}`).join("")}
              fill="none"
              stroke="transparent"
              strokeWidth={10}
              pointerEvents="stroke"
              onPointerEnter={() => setHoverLine(l.id)}
              onPointerLeave={() => setHoverLine(null)}
              onPointerMove={onMove}
            />
          ))}
        </svg>

        {activeLine && (
          <div
            className="pointer-events-none absolute top-4 z-20 min-w-56 border border-ink/10 bg-cream px-4 py-3 shadow-[0_20px_40px_-15px_rgba(44,26,14,0.2)]"
            style={(hover != null ? x(hover) : x(horizon)) > width - 260 ? { right: width - (hover != null ? x(hover) : x(horizon)) + 14 } : { left: (hover != null ? x(hover) : x(horizon)) + 14 }}
          >
            <p className="text-[11px] uppercase tracking-[0.16em] text-ink/45">{activeLine.label ?? "One simulation"}</p>
            <p className="tabular mt-1 font-serif text-xl">
              {money(activeLine.endPrice)} <span className="text-xs font-light text-ink/60">at +{horizonLabel}</span>
            </p>
            <p className="tabular mt-2 text-xs font-light text-ink/70">
              Ends higher than {Math.round(activeLine.rank * 100)}% of 2,000 simulations
              <br />
              {activeLine.fell ? "Falls 20% below its high along the way" : "Never falls 20% below its high"}
            </p>
            <p className="mt-2 text-[11px] font-light text-ink/50">Equally likely as any other simulated path.</p>
          </div>
        )}
        {!activeLine && hv && hover != null && (
          <div
            className="pointer-events-none absolute top-4 z-10 min-w-48 border border-ink/10 bg-cream px-4 py-3 shadow-[0_20px_40px_-15px_rgba(44,26,14,0.2)]"
            style={x(hover) > width - 230 ? { right: width - x(hover) + 14 } : { left: x(hover) + 14 }}
          >
            {hv.kind === "past" ? (
              <>
                <p className="tabular font-serif text-xl">{money(hv.h.close)}</p>
                <p className="mt-1 text-[11px] uppercase tracking-[0.16em] text-ink/45">{hv.h.date}</p>
              </>
            ) : (
              <>
                <p className="tabular font-serif text-xl">{money(hv.f.median)}</p>
                <p className="tabular text-xs font-light text-ink/60">Median path · {pct(hv.f.median / model.P0 - 1)}</p>
                <p className="tabular mt-2 text-xs font-light text-ink/70">
                  Middle half: {money(hv.f.p25)} – {money(hv.f.p75)}
                  <br />8 in 10: {money(hv.f.p10)} – {money(hv.f.p90)}
                </p>
                <p className="tabular mt-2 text-xs font-light text-ink/70">Chance of a 20% fall by now: {Math.round(hv.f.drop * 100)}%</p>
                <p className="mt-2 text-[11px] uppercase tracking-[0.16em] text-ink/45">+{hv.f.t} trading days</p>
              </>
            )}
          </div>
        )}
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs font-light text-ink/60" aria-label="Legend">
        <li className="flex items-center gap-2">
          <span className="h-px w-5 bg-ink" /> Actual
        </li>
        <li className="flex items-center gap-2">
          <span className="w-5 border-t-2 border-dashed border-clay" /> Median path
        </li>
        <li className="flex items-center gap-2">
          <span className="h-3 w-5 bg-clay/40" /> Middle half of outcomes
        </li>
        <li className="flex items-center gap-2">
          <span className="h-3 w-5 bg-clay/15" /> 8 in 10 outcomes
        </li>
        {showSims && (
          <>
            <li className="flex items-center gap-2">
              <span className="h-[1.5px] w-5 bg-ink/60" /> Good, typical and bad case
            </li>
            <li className="flex items-center gap-2">
              <span className="h-px w-5 bg-ink/20" /> Other simulations
            </li>
          </>
        )}
        {showAnalogs && (
          <li className="flex items-center gap-2">
            <span className="w-5 border-t border-dashed border-ink/50" /> Precedent companies, as if enacted
          </li>
        )}
      </ul>

      {showSims && (
        <p className="mt-3 max-w-2xl text-xs font-light leading-relaxed text-ink/55">
          Each line is one equally likely simulation, not a prediction. Where lines bunch is more likely, and the shaded bands show how much. The labelled lines end near the 90th, 50th and
          10th percentile at +{horizonLabel}. Hover any line to see where it ranks.
        </p>
      )}

      {noAnalogs && input.direction !== "mixed" && (
        <p className="mt-6 border-l border-clay pl-4 text-xs font-light text-ink/60">
          No comparable precedent in {input.ticker}’s industry yet, so this shows the typical range of outcomes without a policy effect.
        </p>
      )}

      <div className="mt-10 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm font-light">
          <thead>
            <tr className="border-b border-ink/15 text-left text-[11px] uppercase tracking-[0.16em] text-ink/50">
              <th className="pb-3 font-medium">Horizon</th>
              <th className="pb-3 text-right font-medium">Low (10%)</th>
              <th className="pb-3 text-right font-medium">Median</th>
              <th className="pb-3 text-right font-medium">High (90%)</th>
              <th className="pb-3 text-right font-medium">Above today</th>
              <th className="pb-3 text-right font-medium" title="Share of simulated paths that fall 20% below their high at some point by this horizon">
                20% fall
              </th>
              <th className="pb-3 text-right font-medium">Policy effect</th>
            </tr>
          </thead>
          <tbody>
            {model.table.map((r) => (
              <tr key={r.days} className="border-b border-ink/10">
                <td className="py-3 font-serif text-base">{r.label}</td>
                <td className="tabular py-3 text-right">{money(r.p10)}</td>
                <td className="tabular py-3 text-right text-ink">{money(r.median)}</td>
                <td className="tabular py-3 text-right">{money(r.p90)}</td>
                <td className="tabular py-3 text-right">{Math.round(r.above * 100)}%</td>
                <td className="tabular py-3 text-right">{Math.round(r.drop * 100)}%</td>
                <td className={`tabular py-3 text-right ${Math.abs(r.tilt) < 0.005 ? "text-ink/50" : r.tilt > 0 ? "text-gain" : "text-loss"}`}>{pct(Math.exp(r.tilt) - 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="group mt-8">
        <summary className="cursor-pointer list-none text-xs font-light text-ink/60 hover:text-ink">
          <span className="underline underline-offset-4">How this projection is built</span>
          <span className="ml-1 inline-block transition-transform group-open:rotate-90">›</span>
        </summary>
        <div className="mt-5 grid grid-cols-1 gap-8 border-l border-clay pl-5 text-xs font-light leading-relaxed text-ink/70 md:grid-cols-2">
          <div>
            <Label className="mb-2">Policy effect</Label>
            {usesOdds ? (
              <p>
                {input.ticker}’s market-adjusted return has moved with the prediction-market odds: about {pctPts(input.odds!.slope)} for every 10-point rise in the chance this takes
                effect (t = {input.odds!.t.toFixed(1)}, {input.odds!.n} trading days). With the odds at {Math.round((set.probability ?? 0) * 100)}%, taking effect implies about{" "}
                {pct(Math.exp(input.odds!.slope * (1 - (set.probability ?? 0))) - 1)} from here and failing about {pct(Math.exp(-input.odds!.slope * (set.probability ?? 0)) - 1)}. This
                assumes the question resolves within the horizon.
              </p>
            ) : noAnalogs ? (
              <p>
                {input.direction === "mixed"
                  ? "This company’s exposure is mixed, so no policy effect is applied."
                  : "None of the case studies covers this company’s industry with the same direction of exposure, so no policy effect is applied rather than borrowing one from an unrelated law."}{" "}
                The range reflects the stock’s own volatility only.
              </p>
            ) : (
              <p>
                The median path starts from the smoothed average return, relative to the S&amp;P 500, of {input.analogs.length}{" "}
                {input.analogs.length === 1 ? "company" : "companies"} in related industries with the same expected direction (
                {listSome([...new Set(input.analogs.map((a) => a.ticker))], 8)}) around {cases.length > 3 ? `${cases.length} earlier laws, including ${listSome(cases, 3)}` : cases.join(", ")}
                {set.phase === "pending" ? ", starting a month before signing" : ", from signing onward"}.{" "}
                {set.backtestLaws && set.analogWeight < 1 ? (
                  <>
                    In a test on {set.backtestLaws} past laws, that average did not predict the next law’s effect better than assuming no effect, so the median uses it at only{" "}
                    {Math.round(set.analogWeight * 100)}% weight (<a href="/app/method" className="underline underline-offset-2">see the track record</a>).{" "}
                  </>
                ) : null}
                {mode === "weighted"
                  ? `It is applied with the ${Math.round(p * 100)}% ${set.probabilitySource?.kind === "market" ? "prediction-market" : "stage-based"} chance this takes effect, so the range blends both outcomes.`
                  : mode === "stalled"
                    ? "Under “stalls”, no policy effect is applied."
                    : "Under “takes effect”, the effect is applied in full."}
              </p>
            )}
          </div>
          <div>
            <Label className="mb-2">Range</Label>
            <p>
              {set.noise === "bootstrap" || set.noise === "bootstrapScaled" ? (
                <>
                  2,000 simulated six-month paths, each stitched together from runs of {input.ticker}’s actual daily moves over the past year, with last year’s trend removed
                  {set.noise === "bootstrapScaled" ? ` and the spread matched to its ${(input.sigma * Math.sqrt(252) * 100).toFixed(0)}% annualized volatility` : ""}. Keeping real runs of days
                  preserves calm stretches, sharp drops and lopsided risk. The 20% fall column counts paths that drop that far below their high at any point; in testing it ran slightly low.
                </>
              ) : (
                <>
                  2,000 simulated paths using {input.ticker}’s daily volatility over the past year ({(input.sigma * Math.sqrt(252) * 100).toFixed(0)}% annualized).
                </>
              )}{" "}
              The broader market is assumed flat, so the chart isolates the policy effect. Tested on past laws:{" "}
              <a href="/app/method" className="underline underline-offset-2">see how often the ranges held</a>.
            </p>
          </div>
          <p className="md:col-span-2 text-ink/50">
            An illustration built from a few precedents, not a forecast or a recommendation. Earlier laws differ from this one, markets often price policy in early, and many other things move
            stock prices.
          </p>
        </div>
      </details>
    </div>
  );
}

/** "a, b, c and 5 more" */
function listSome(items: string[], n: number) {
  return items.length <= n ? items.join(", ") : `${items.slice(0, n).join(", ")} and ${items.length - n} more`;
}
