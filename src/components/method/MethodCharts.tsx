import type { Backtest, SimulationScore } from "@/lib/precedentLibrary";

// Small server-rendered SVG charts for the Method page. Two-series charts use
// ink (filled marks) and deep clay (hollow marks), validated for colour-blind
// separation, with direct labels so identity never rests on colour alone.
// Native <title> elements give every mark a hover tooltip.

const INK = "#2C1A0E";
const CLAY = "#A65F45";
const BAND = "#E8DDD0";
const W = 640;
const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;
const HL: Record<number, string> = { 21: "1 month", 63: "3 months", 126: "6 months" };

/** Did the ranges hold? Share of outcomes inside the 80% and 50% ranges, against target bands. */
export function CalibrationChart({ scores }: { scores: SimulationScore[] }) {
  const L = 96;
  const R = 24;
  const rowH = 44;
  const top = 34;
  const H = top + scores.length * rowH + 30;
  const x = (v: number) => L + ((v - 0.3) / 0.7) * (W - L - R); // axis 30%–100%
  const targets = [
    { v: 0.5, tol: 0.06, label: "50% range target" },
    { v: 0.8, tol: 0.05, label: "80% range target" },
  ];
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Share of past outcomes inside the projected ranges, by horizon">
        {targets.map((t) => (
          <g key={t.v}>
            <rect x={x(t.v - t.tol)} y={top - 8} width={x(t.v + t.tol) - x(t.v - t.tol)} height={scores.length * rowH} fill={BAND} fillOpacity={0.6} />
            <line x1={x(t.v)} x2={x(t.v)} y1={top - 8} y2={top - 8 + scores.length * rowH} stroke={INK} strokeOpacity={0.35} strokeDasharray="2 3" />
            <text x={x(t.v)} y={top - 16} textAnchor="middle" fontSize={11} fill={INK} fillOpacity={0.55}>
              {t.label}
            </text>
          </g>
        ))}
        {scores.map((s, i) => {
          const cy = top + i * rowH + rowH / 2 - 8;
          return (
            <g key={s.days}>
              <text x={L - 14} y={cy} dy="0.32em" textAnchor="end" fontSize={12} fill={INK}>
                {HL[s.days] ?? `${s.days} days`}
              </text>
              <line x1={x(0.3)} x2={W - R} y1={cy} y2={cy} stroke={INK} strokeOpacity={0.08} />
              <g>
                <title>{`${HL[s.days]}: the 50% range held ${pct(s.coverage50, 1)} of outcomes (target 50%)`}</title>
                <circle cx={x(s.coverage50)} cy={cy} r={6} fill="#FAF7F2" stroke={CLAY} strokeWidth={2} />
                <text x={x(s.coverage50)} y={cy - 12} textAnchor="middle" fontSize={11} fill={INK} fillOpacity={0.75}>
                  {pct(s.coverage50)}
                </text>
              </g>
              <g>
                <title>{`${HL[s.days]}: the 80% range held ${pct(s.coverage80, 1)} of outcomes (target 80%)`}</title>
                <circle cx={x(s.coverage80)} cy={cy} r={6} fill={INK} stroke="#FAF7F2" strokeWidth={2} />
                <text x={x(s.coverage80)} y={cy - 12} textAnchor="middle" fontSize={11} fill={INK} fillOpacity={0.75}>
                  {pct(s.coverage80)}
                </text>
              </g>
            </g>
          );
        })}
        {[0.3, 0.5, 0.7, 0.9, 1].map((v) => (
          <text key={v} x={x(v)} y={H - 8} textAnchor="middle" fontSize={11} fill={INK} fillOpacity={0.45}>
            {pct(v)}
          </text>
        ))}
      </svg>
      <figcaption className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs font-light text-ink/60">
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-ink" /> 80% range
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-[#A65F45]" /> 50% range
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-4 bg-sand" /> Allowed tolerance
        </span>
      </figcaption>
    </figure>
  );
}

/** Chance of a 20% fall along the way: predicted vs what happened. */
export function FallChart({ scores }: { scores: SimulationScore[] }) {
  const L = 96;
  const R = 24;
  const rowH = 44;
  const top = 16;
  const H = top + scores.length * rowH + 30;
  const max = Math.max(0.6, ...scores.map((s) => Math.max(s.predictedDrop, s.observedDrop))) + 0.05;
  const x = (v: number) => L + (v / max) * (W - L - R);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Predicted versus actual share of stocks that fell 20% from a high, by horizon">
        {scores.map((s, i) => {
          const cy = top + i * rowH + rowH / 2;
          return (
            <g key={s.days}>
              <text x={L - 14} y={cy} dy="0.32em" textAnchor="end" fontSize={12} fill={INK}>
                {HL[s.days]}
              </text>
              <line x1={x(0)} x2={W - R} y1={cy} y2={cy} stroke={INK} strokeOpacity={0.08} />
              <line x1={x(s.predictedDrop)} x2={x(s.observedDrop)} y1={cy} y2={cy} stroke={INK} strokeOpacity={0.35} strokeWidth={2} />
              <g>
                <title>{`${HL[s.days]}: predicted ${pct(s.predictedDrop, 1)} of stocks would fall 20% at some point`}</title>
                <circle cx={x(s.predictedDrop)} cy={cy} r={6} fill="#FAF7F2" stroke={CLAY} strokeWidth={2} />
                <text x={x(s.predictedDrop) - 10} y={cy} dy="0.32em" textAnchor="end" fontSize={11} fill={INK} fillOpacity={0.75}>
                  {pct(s.predictedDrop)}
                </text>
              </g>
              <g>
                <title>{`${HL[s.days]}: ${pct(s.observedDrop, 1)} actually fell 20% at some point`}</title>
                <circle cx={x(s.observedDrop)} cy={cy} r={6} fill={INK} stroke="#FAF7F2" strokeWidth={2} />
                <text x={x(s.observedDrop) + 10} y={cy} dy="0.32em" fontSize={11} fill={INK} fillOpacity={0.75}>
                  {pct(s.observedDrop)}
                </text>
              </g>
            </g>
          );
        })}
        {[0, 0.2, 0.4, 0.6].filter((v) => v <= max).map((v) => (
          <text key={v} x={x(v)} y={H - 8} textAnchor="middle" fontSize={11} fill={INK} fillOpacity={0.45}>
            {pct(v)}
          </text>
        ))}
      </svg>
      <figcaption className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs font-light text-ink/60">
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-[#A65F45]" /> Predicted
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-ink" /> Actual
        </span>
      </figcaption>
    </figure>
  );
}

/** Average market-adjusted move, per law, for companies expected to gain vs lose. */
export function ExposureChart({ horizons }: { horizons: Backtest["horizons"] }) {
  const L = 96;
  const R = 24;
  const rowH = 56;
  const top = 12;
  const H = top + horizons.length * rowH + 30;
  const simple = (v: number) => Math.exp(v) - 1;
  const vals = horizons.flatMap((h) => [simple(h.positive.mean), simple(h.negative.mean)]);
  const lim = Math.max(0.05, ...vals.map(Math.abs)) * 1.25;
  const x = (v: number) => L + ((v + lim) / (2 * lim)) * (W - L - R);
  const barH = 14;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Average move versus the market for companies expected to gain or lose, by horizon">
        <line x1={x(0)} x2={x(0)} y1={top} y2={top + horizons.length * rowH} stroke={INK} strokeOpacity={0.35} />
        {horizons.map((h, i) => {
          const y0 = top + i * rowH + 8;
          const bars = [
            { key: "gain", v: simple(h.positive.mean), t: h.positive.t, laws: h.positive.laws, fill: INK, name: "Expected to gain" },
            { key: "lose", v: simple(h.negative.mean), t: h.negative.t, laws: h.negative.laws, fill: CLAY, name: "Expected to lose" },
          ];
          return (
            <g key={h.days}>
              <text x={L - 14} y={y0 + barH} dy="0.32em" textAnchor="end" fontSize={12} fill={INK}>
                {h.label}
              </text>
              {bars.map((b, j) => {
                const y = y0 + j * (barH + 2);
                const x0 = Math.min(x(0), x(b.v));
                const w = Math.max(1, Math.abs(x(b.v) - x(0)));
                return (
                  <g key={b.key}>
                    <title>{`${h.label}, ${b.name.toLowerCase()}: ${b.v >= 0 ? "+" : "−"}${Math.abs(b.v * 100).toFixed(1)}% vs the market (t ${b.t.toFixed(1)}, ${b.laws} laws)`}</title>
                    <rect x={x0} y={y} width={w} height={barH} rx={2} fill={b.fill} />
                    <text x={b.v < 0 ? x0 - 6 : x0 + w + 6} y={y + barH / 2} dy="0.32em" textAnchor={b.v < 0 ? "end" : "start"} fontSize={11} fill={INK} fillOpacity={0.75}>
                      {b.v >= 0 ? "+" : "−"}
                      {Math.abs(b.v * 100).toFixed(1)}%{Math.abs(b.t) >= 2 ? "" : " · noise"}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}
        <text x={x(0)} y={H - 8} textAnchor="middle" fontSize={11} fill={INK} fillOpacity={0.45}>
          0 = moved with the market
        </text>
      </svg>
      <figcaption className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs font-light text-ink/60">
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-4 bg-ink" /> Expected to gain
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-4 bg-[#A65F45]" /> Expected to lose
        </span>
        <span>“noise” = not statistically reliable (|t| below 2)</span>
      </figcaption>
    </figure>
  );
}

/** Laws in the precedent library, by year signed. */
export function LibraryYears({ years }: { years: { year: number; n: number }[] }) {
  const H = 120;
  const top = 18;
  const bottom = 24;
  const max = Math.max(1, ...years.map((y) => y.n));
  const bw = (W - 8) / years.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Number of laws in the precedent library by year signed">
      {years.map((y, i) => {
        const h = ((H - top - bottom) * y.n) / max;
        const bx = 4 + i * bw + 3;
        return (
          <g key={y.year}>
            <title>{`${y.year}: ${y.n} laws`}</title>
            <rect x={bx} y={H - bottom - h} width={bw - 6} height={h} rx={2} fill={INK} fillOpacity={0.8} />
            <text x={bx + (bw - 6) / 2} y={H - bottom - h - 5} textAnchor="middle" fontSize={11} fill={INK} fillOpacity={0.7}>
              {y.n}
            </text>
            <text x={bx + (bw - 6) / 2} y={H - 6} textAnchor="middle" fontSize={11} fill={INK} fillOpacity={0.45}>
              {y.year}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Tiny paired bar: error with an idea vs with no effect (shorter is better). */
export function ErrorPair({ withIt, without, unit = "%" }: { withIt: number; without: number; unit?: "%" | "" }) {
  const max = Math.max(withIt, without);
  const fmt = (v: number) => (unit === "%" ? `${(v * 100).toFixed(1)}%` : v.toFixed(3));
  return (
    <div className="space-y-1.5 text-[11px] font-light text-ink/60">
      {[
        { label: "With it", v: withIt, cls: "bg-[#A65F45]" },
        { label: "Without", v: without, cls: "bg-ink" },
      ].map((r) => (
        <div key={r.label} className="flex items-center gap-2">
          <span className="w-12 shrink-0">{r.label}</span>
          <span className={`h-2 shrink-0 rounded-sm ${r.cls}`} style={{ width: `${Math.max(2, (r.v / max) * 120)}px` }} />
          <span className="tabular">{fmt(r.v)}</span>
        </div>
      ))}
    </div>
  );
}
