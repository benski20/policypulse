"use client";

import { useEffect, useRef, useState } from "react";
import { drawdowns, histogram, indexed, logReturns, riskStats, rollingVol, type SeriesPoint } from "@/lib/quant";
import type { PricePoint } from "@/lib/types";

const EMPTY: PricePoint[] = [];
const INK = "#2C1A0E";
const CLAY = "#C9927A";
const pct = (v: number | null | undefined, d = 1) => (v == null ? "—" : `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(d)}%`);
const plain = (v: number | null | undefined, d = 2) => (v == null ? "—" : v.toFixed(d));

/**
 * Detailed statistics for one stock against the S&P 500. Collapsed by default so
 * the page stays calm; everything inside is optional depth.
 */
export function QuantPanel({
  series,
  bench,
  defaultOpen = false,
}: {
  series: { ticker: string; points: PricePoint[] }[];
  bench?: PricePoint[];
  defaultOpen?: boolean;
}) {
  const usable = series.filter((s) => s.points.length >= 30);
  const [open, setOpen] = useState(defaultOpen);
  const [active, setActive] = useState(usable[0]?.ticker);
  const current = usable.find((s) => s.ticker === active) ?? usable[0];
  const points = current?.points ?? EMPTY;
  const ticker = current?.ticker ?? "";
  const stats = riskStats(points, bench);
  if (!current) return null;

  const excess = stats.benchReturn != null ? stats.totalReturn - stats.benchReturn : null;
  const cells: { label: string; value: string; hint: string; tone?: number | null }[] = [
    { label: "Return", value: pct(stats.totalReturn), hint: `${points[0].date} to ${points.at(-1)!.date}`, tone: stats.totalReturn },
    { label: "vs S&P 500", value: pct(excess), hint: "Return minus SPY", tone: excess },
    { label: "Volatility", value: `${(stats.annVol * 100).toFixed(0)}%`, hint: "Annualized, daily moves" },
    { label: "Beta", value: plain(stats.beta), hint: "Move per 1% market move" },
    { label: "Correlation", value: plain(stats.correlation), hint: "With SPY, daily" },
    { label: "Max drawdown", value: pct(stats.maxDrawdown), hint: "Worst fall from a peak", tone: stats.maxDrawdown },
    { label: "Best day", value: pct(stats.best ? Math.exp(stats.best.r) - 1 : null), hint: stats.best?.date ?? "", tone: 1 },
    { label: "Worst day", value: pct(stats.worst ? Math.exp(stats.worst.r) - 1 : null), hint: stats.worst?.date ?? "", tone: -1 },
  ];

  return (
    <section className="border-t border-ink/10 pt-6">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="group flex w-full items-center justify-between text-left">
        <span>
          <span className="block font-serif text-xl">Detailed statistics</span>
          <span className="text-xs font-light text-ink/50">
            Risk, drawdowns and return distribution against the S&amp;P 500{usable.length === 1 ? ` for ${ticker}` : ""}
          </span>
        </span>
        <span className={`text-2xl font-light text-ink/40 transition-transform duration-300 group-hover:text-ink ${open ? "rotate-45" : ""}`} aria-hidden>
          +
        </span>
      </button>

      {open && (
        <div className="rise mt-10 space-y-12">
          {usable.length > 1 && (
            <div className="hide-scrollbar flex gap-5 overflow-x-auto" role="tablist" aria-label="Company">
              {usable.map((s) => (
                <button
                  key={s.ticker}
                  role="tab"
                  aria-selected={s.ticker === ticker}
                  onClick={() => setActive(s.ticker)}
                  className={`border-b pb-1 text-sm transition-colors ${s.ticker === ticker ? "border-ink text-ink" : "border-transparent font-light text-ink/50 hover:text-ink"}`}
                >
                  {s.ticker}
                </button>
              ))}
            </div>
          )}
          <dl className="grid grid-cols-2 gap-x-8 gap-y-8 md:grid-cols-4">
            {cells.map((c) => (
              <div key={c.label}>
                <dt className="text-[11px] font-medium uppercase tracking-[0.16em] text-ink/45">{c.label}</dt>
                <dd className={`tabular mt-1 font-serif text-2xl ${c.tone == null ? "" : c.tone > 0 ? "text-gain" : c.tone < 0 ? "text-loss" : ""}`}>{c.value}</dd>
                <dd className="text-[11px] font-light text-ink/45">{c.hint}</dd>
              </div>
            ))}
          </dl>

          <div className="grid grid-cols-1 gap-x-12 gap-y-14 md:grid-cols-2">
            <MiniChart
              title="Growth of $100"
              lines={[
                { name: ticker, points: indexed(points), color: INK },
                ...(bench?.length ? [{ name: "S&P 500", points: indexed(bench), color: CLAY, dashed: true }] : []),
              ]}
              format={(v) => `$${v.toFixed(0)}`}
            />
            <MiniChart title="Drawdown from peak" lines={[{ name: ticker, points: drawdowns(points), color: INK, area: true }]} format={(v) => pct(v)} zero />
            <MiniChart
              title="Volatility, rolling one month"
              lines={[
                { name: ticker, points: rollingVol(points), color: INK },
                ...(bench?.length ? [{ name: "S&P 500", points: rollingVol(bench), color: CLAY, dashed: true }] : []),
              ]}
              format={(v) => `${(v * 100).toFixed(0)}%`}
            />
            <Distribution ticker={ticker} points={points} />
          </div>
        </div>
      )}
    </section>
  );
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(420);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const m = () => setW(Math.max(240, el.clientWidth));
    m();
    const ro = new ResizeObserver(m);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

type Line = { name: string; points: SeriesPoint[]; color: string; dashed?: boolean; area?: boolean };
const MH = 170;
const MP = { top: 10, right: 6, bottom: 22, left: 44 };

function MiniChart({ title, lines, format, zero }: { title: string; lines: Line[]; format: (v: number) => string; zero?: boolean }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const main = lines[0].points;
  if (main.length < 2) return null;

  const all = lines.flatMap((l) => l.points.map((p) => p.value));
  const lo = Math.min(...all, zero ? 0 : Infinity);
  const hi = Math.max(...all, zero ? 0 : -Infinity);
  const pad = (hi - lo) * 0.08 || 1;
  const iw = width - MP.left - MP.right;
  const ih = MH - MP.top - MP.bottom;
  const t0 = Date.parse(main[0].date);
  const t1 = Date.parse(main.at(-1)!.date);
  const x = (d: string) => MP.left + ((Date.parse(d) - t0) / (t1 - t0 || 1)) * iw;
  const y = (v: number) => MP.top + (1 - (v - (lo - pad)) / (hi - lo + 2 * pad)) * ih;
  const path = (pts: SeriesPoint[]) => pts.filter((p) => p.date >= main[0].date).map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const hp = hover != null ? main[hover] : null;
  const readout = hp ? lines.map((l) => ({ name: l.name, color: l.color, v: l.points.find((p) => p.date === hp.date)?.value })) : lines.map((l) => ({ name: l.name, color: l.color, v: l.points.at(-1)?.value }));

  return (
    <figure>
      <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-ink/55">{title}</span>
        <span className="flex gap-4 text-xs font-light text-ink/60">
          {readout.map((r) => (
            <span key={r.name} className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: r.color }} />
              {r.name} <span className="tabular text-ink">{r.v == null ? "—" : format(r.v)}</span>
            </span>
          ))}
          <span className="tabular text-ink/40">{hp?.date ?? "latest"}</span>
        </span>
      </figcaption>
      <div ref={ref}>
        <svg width={width} height={MH} className="block max-w-full" role="img" aria-label={title}>
          {[lo, (lo + hi) / 2, hi].map((v) => (
            <g key={v}>
              <line x1={MP.left} x2={width - MP.right} y1={y(v)} y2={y(v)} stroke={INK} strokeOpacity={0.06} />
              <text x={MP.left - 8} y={y(v)} dy="0.32em" textAnchor="end" fontSize={10} fill={INK} fillOpacity={0.4} className="tabular">
                {format(v)}
              </text>
            </g>
          ))}
          {zero && <line x1={MP.left} x2={width - MP.right} y1={y(0)} y2={y(0)} stroke={INK} strokeOpacity={0.25} />}
          {lines.map((l) =>
            l.area ? (
              <path key={l.name + "a"} d={`${path(l.points)}L${x(main.at(-1)!.date)},${y(0)}L${MP.left},${y(0)}Z`} fill={l.color} fillOpacity={0.1} />
            ) : null,
          )}
          {[...lines].reverse().map((l) => (
            <path key={l.name} d={path(l.points)} fill="none" stroke={l.color} strokeWidth={l.dashed ? 1.25 : 1.5} strokeDasharray={l.dashed ? "4 3" : undefined} strokeLinejoin="round" />
          ))}
          <text x={MP.left} y={MH - 4} fontSize={10} fill={INK} fillOpacity={0.4}>
            {main[0].date.slice(0, 7)}
          </text>
          <text x={width - MP.right} y={MH - 4} fontSize={10} fill={INK} fillOpacity={0.4} textAnchor="end">
            {main.at(-1)!.date.slice(0, 7)}
          </text>
          {hp && <line x1={x(hp.date)} x2={x(hp.date)} y1={MP.top} y2={MH - MP.bottom} stroke={CLAY} strokeOpacity={0.8} />}
          <rect
            x={MP.left}
            y={MP.top}
            width={iw}
            height={ih}
            fill="transparent"
            onPointerLeave={() => setHover(null)}
            onPointerMove={(e) => {
              const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
              setHover(Math.max(0, Math.min(main.length - 1, Math.round((px / iw) * (main.length - 1)))));
            }}
          />
        </svg>
      </div>
    </figure>
  );
}

function Distribution({ ticker, points }: { ticker: string; points: PricePoint[] }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const rets = logReturns(points).map((r) => Math.exp(r.r) - 1);
  const bins = histogram(rets, 28);
  if (!bins.length) return null;
  const max = Math.max(...bins.map((b) => b.count));
  const iw = width - MP.left - MP.right;
  const ih = MH - MP.top - MP.bottom;
  const bw = iw / bins.length;
  const lo = bins[0].from;
  const hi = bins.at(-1)!.to;
  const xv = (v: number) => MP.left + ((v - lo) / (hi - lo || 1)) * iw;
  const hb = hover != null ? bins[hover] : null;

  return (
    <figure>
      <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-ink/55">Daily moves</span>
        <span className="tabular text-xs font-light text-ink/60">
          {hb ? `${pct(hb.from)} to ${pct(hb.to)}: ${hb.count} days` : `${rets.length} trading days · ${ticker}`}
        </span>
      </figcaption>
      <div ref={ref}>
        <svg width={width} height={MH} className="block max-w-full" role="img" aria-label={`Distribution of ${ticker} daily returns`}>
          {bins.map((b, i) => {
            const h = (b.count / max) * ih;
            return (
              <rect
                key={i}
                x={MP.left + i * bw + 1}
                y={MP.top + ih - h}
                width={Math.max(1, bw - 2)}
                height={h}
                fill={b.to <= 0 ? CLAY : INK}
                fillOpacity={hover === i ? 0.9 : 0.55}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
              />
            );
          })}
          {lo < 0 && hi > 0 && <line x1={xv(0)} x2={xv(0)} y1={MP.top} y2={MP.top + ih} stroke={INK} strokeOpacity={0.4} strokeDasharray="2 3" />}
          <text x={MP.left} y={MH - 4} fontSize={10} fill={INK} fillOpacity={0.4}>
            {pct(lo, 0)}
          </text>
          {lo < 0 && hi > 0 && (
            <text x={xv(0)} y={MH - 4} fontSize={10} fill={INK} fillOpacity={0.5} textAnchor="middle">
              0
            </text>
          )}
          <text x={width - MP.right} y={MH - 4} fontSize={10} fill={INK} fillOpacity={0.4} textAnchor="end">
            {pct(hi, 0)}
          </text>
        </svg>
      </div>
    </figure>
  );
}
