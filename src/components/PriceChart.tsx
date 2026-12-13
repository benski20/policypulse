"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Milestone, PriceSeries } from "@/lib/types";

const H = 320;
const PAD = { top: 44, right: 12, bottom: 30, left: 48 };
const INK = "#2C1A0E";
const CLAY = "#C9927A";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Deterministic formatting (Intl output differs between Node and browsers, which breaks hydration).
function fmt(d: string, short = false) {
  const [y, m, day] = d.split("-");
  const mon = MONTHS[Number(m) - 1];
  return short ? `${mon} ’${y.slice(2)}` : `${mon} ${Number(day)}, ${y}`;
}

function niceTicks(min: number, max: number, count = 4) {
  const step0 = (max - min || 1) / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

export function PriceChart({ series, milestones }: { series: PriceSeries[]; milestones: Milestone[] }) {
  const [active, setActive] = useState(series[0]?.ticker);
  const [view, setView] = useState<"chart" | "table">("chart");
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(760);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(300, el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);

  const s = series.find((x) => x.ticker === active) ?? series[0];
  const pts = useMemo(() => s?.points ?? [], [s]);

  const g = useMemo(() => {
    if (pts.length < 2) return null;
    const closes = pts.map((p) => p.close);
    const lo = Math.min(...closes);
    const hi = Math.max(...closes);
    const pad = (hi - lo) * 0.1 || 1;
    const [yMin, yMax] = [lo - pad, hi + pad];
    const t0 = Date.parse(pts[0].date);
    const t1 = Date.parse(pts.at(-1)!.date);
    const iw = width - PAD.left - PAD.right;
    const ih = H - PAD.top - PAD.bottom;
    const x = (d: string) => PAD.left + ((Date.parse(d) - t0) / (t1 - t0 || 1)) * iw;
    const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * ih;
    const line = pts.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.close).toFixed(1)}`).join("");
    const area = `${line}L${x(pts.at(-1)!.date).toFixed(1)},${PAD.top + ih}L${PAD.left},${PAD.top + ih}Z`;
    const xCount = Math.max(2, Math.floor(iw / 130));
    const xTicks = Array.from({ length: xCount }, (_, i) => pts[Math.round((i / (xCount - 1)) * (pts.length - 1))].date);
    const marks = milestones
      .map((m, i) => ({ ...m, n: i + 1, x: x(m.date), row: 0 }))
      .filter((m) => m.date >= pts[0].date && m.date <= pts.at(-1)!.date);
    for (let i = 1; i < marks.length; i++) if (marks[i].x - marks[i - 1].x < 20) marks[i].row = marks[i - 1].row ? 0 : 1;
    return { x, y, line, area, yTicks: niceTicks(yMin, yMax), xTicks, marks, iw, ih };
  }, [pts, width, milestones]);

  if (!s || !g) return <p className="py-16 text-sm font-light text-ink/60">Market data is unavailable for these companies right now.</p>;

  const base = pts[0].close;
  const hp = hover != null ? pts[hover] : null;

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left + PAD.left;
    let best = 0;
    for (let i = 1; i < pts.length; i++) if (Math.abs(g.x(pts[i].date) - px) < Math.abs(g.x(pts[best].date) - px)) best = i;
    setHover(best);
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="hide-scrollbar flex gap-5 overflow-x-auto" role="tablist" aria-label="Company">
          {series.map((x) => (
            <button
              key={x.ticker}
              role="tab"
              aria-selected={x.ticker === s.ticker}
              onClick={() => {
                setActive(x.ticker);
                setHover(null);
              }}
              className={`border-b pb-1 text-sm transition-colors ${x.ticker === s.ticker ? "border-ink text-ink" : "border-transparent font-light text-ink/50 hover:text-ink"}`}
            >
              {x.ticker}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-5 text-xs font-light">
          <span className="hidden text-ink/50 sm:inline">{s.name}</span>
          <div className="flex gap-3" role="group" aria-label="View">
            {(["chart", "table"] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} aria-pressed={view === v} className={`capitalize ${view === v ? "text-ink underline underline-offset-4" : "text-ink/50 hover:text-ink"}`}>
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {view === "chart" ? (
        <div ref={ref} className="relative">
          <svg width={width} height={H} className="block max-w-full overflow-visible" role="img" aria-label={`${s.ticker} daily close with policy milestones`}>
            <defs>
              <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={INK} stopOpacity="0.08" />
                <stop offset="100%" stopColor={INK} stopOpacity="0" />
              </linearGradient>
            </defs>
            {g.yTicks.map((v) => (
              <g key={v}>
                <line x1={PAD.left} x2={width - PAD.right} y1={g.y(v)} y2={g.y(v)} stroke={INK} strokeOpacity={0.07} />
                <text x={PAD.left - 10} y={g.y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK} fillOpacity={0.45} className="tabular">
                  {v.toFixed(v < 10 ? 2 : 0)}
                </text>
              </g>
            ))}
            {g.xTicks.map((d, i) => (
              <text key={d + i} x={g.x(d)} y={H - 6} fontSize={11} fill={INK} fillOpacity={0.45} textAnchor={i === 0 ? "start" : i === g.xTicks.length - 1 ? "end" : "middle"}>
                {fmt(d, true)}
              </text>
            ))}

            {g.marks.map((m) => {
              const top = PAD.top - 24 - m.row * 22;
              return (
                <g key={m.label + m.date}>
                  <line x1={m.x} x2={m.x} y1={top + 16} y2={H - PAD.bottom} stroke={INK} strokeOpacity={0.3} strokeDasharray="2 5" />
                  <rect x={m.x - 8} y={top} width={16} height={16} fill={INK} />
                  <text x={m.x} y={top + 8} dy="0.35em" textAnchor="middle" fontSize={10} fill="#FAF7F2">
                    {m.n}
                  </text>
                </g>
              );
            })}

            <path d={g.area} fill="url(#area)" />
            <path d={g.line} fill="none" stroke={INK} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />

            {hp && (
              <g>
                <line x1={g.x(hp.date)} x2={g.x(hp.date)} y1={PAD.top} y2={H - PAD.bottom} stroke={CLAY} strokeOpacity={0.8} />
                <circle cx={g.x(hp.date)} cy={g.y(hp.close)} r={4.5} fill={CLAY} stroke="#FAF7F2" strokeWidth={2} />
              </g>
            )}
            <rect x={PAD.left} y={PAD.top} width={g.iw} height={g.ih} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
          </svg>

          {hp && (
            <div
              className="pointer-events-none absolute top-10 z-10 min-w-44 border border-ink/10 bg-cream px-4 py-3 shadow-[0_20px_40px_-15px_rgba(44,26,14,0.2)]"
              style={g.x(hp.date) > width - 210 ? { right: width - g.x(hp.date) + 14 } : { left: g.x(hp.date) + 14 }}
            >
              <p className="tabular font-serif text-xl">${hp.close.toFixed(2)}</p>
              <p className="tabular text-xs font-light text-ink/60">
                {hp.close >= base ? "+" : "−"}
                {Math.abs((hp.close / base - 1) * 100).toFixed(1)}% in window
              </p>
              <p className="mt-2 text-[11px] uppercase tracking-[0.16em] text-ink/45">{fmt(hp.date)}</p>
              {milestones
                .filter((m) => m.date === hp.date)
                .map((m) => (
                  <p key={m.label} className="mt-1 text-xs text-clay">
                    {m.label}
                  </p>
                ))}
            </div>
          )}
        </div>
      ) : (
        <div className="max-h-[360px] overflow-auto">
          <table className="w-full text-sm font-light">
            <thead className="sticky top-0 bg-cream">
              <tr className="border-b border-ink/15 text-left text-[11px] uppercase tracking-[0.16em] text-ink/50">
                <th className="py-2 font-medium">Date</th>
                <th className="py-2 text-right font-medium">Close</th>
                <th className="py-2 text-right font-medium">In window</th>
                <th className="py-2 pl-6 font-medium">Milestone</th>
              </tr>
            </thead>
            <tbody>
              {[...pts].reverse().map((p) => (
                <tr key={p.date} className="border-b border-ink/5">
                  <td className="tabular py-1.5">{p.date}</td>
                  <td className="tabular py-1.5 text-right">{p.close.toFixed(2)}</td>
                  <td className="tabular py-1.5 text-right">{((p.close / base - 1) * 100).toFixed(1)}%</td>
                  <td className="py-1.5 pl-6 text-clay">{milestones.filter((m) => m.date === p.date).map((m) => m.label).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
