import type { PricePoint } from "./types";

// Pure, dependency-free statistics. Safe to import from client components.

export const TRADING_DAYS = 252;

export function logReturns(points: PricePoint[]) {
  const out: { date: string; r: number }[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1].close;
    const b = points[i].close;
    if (a > 0 && b > 0) out.push({ date: points[i].date, r: Math.log(b / a) });
  }
  return out;
}

export function stdev(xs: number[]) {
  if (xs.length < 2) return 0;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

/** Daily log-return volatility (not annualized). */
export function dailyVol(points: PricePoint[]) {
  return stdev(logReturns(points).map((x) => x.r));
}

/** Returns of `a` and `b` on the dates both have. */
function aligned(a: PricePoint[], b: PricePoint[]) {
  const rb = new Map(logReturns(b).map((x) => [x.date, x.r]));
  const pairs: [number, number][] = [];
  for (const { date, r } of logReturns(a)) {
    const v = rb.get(date);
    if (v != null) pairs.push([r, v]);
  }
  return pairs;
}

export interface RiskStats {
  totalReturn: number;
  benchReturn: number | null;
  annVol: number;
  beta: number | null;
  correlation: number | null;
  maxDrawdown: number;
  best: { date: string; r: number } | null;
  worst: { date: string; r: number } | null;
  upDays: number;
}

export function riskStats(points: PricePoint[], bench?: PricePoint[]): RiskStats {
  const rets = logReturns(points);
  const rs = rets.map((x) => x.r);
  let beta: number | null = null;
  let correlation: number | null = null;
  if (bench?.length) {
    const pairs = aligned(points, bench);
    if (pairs.length > 20) {
      const ma = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
      const mb = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
      let cov = 0;
      let va = 0;
      let vb = 0;
      for (const [x, y] of pairs) {
        cov += (x - ma) * (y - mb);
        va += (x - ma) ** 2;
        vb += (y - mb) ** 2;
      }
      beta = vb ? cov / vb : null;
      correlation = va && vb ? cov / Math.sqrt(va * vb) : null;
    }
  }
  const sorted = [...rets].sort((a, b) => a.r - b.r);
  return {
    totalReturn: points.length > 1 ? points.at(-1)!.close / points[0].close - 1 : 0,
    benchReturn: bench && bench.length > 1 ? bench.at(-1)!.close / bench[0].close - 1 : null,
    annVol: stdev(rs) * Math.sqrt(TRADING_DAYS),
    beta,
    correlation,
    maxDrawdown: Math.min(0, ...drawdowns(points).map((d) => d.value)),
    best: sorted.at(-1) ?? null,
    worst: sorted[0] ?? null,
    upDays: rs.length ? rs.filter((r) => r > 0).length / rs.length : 0,
  };
}

/**
 * Market-model beta from daily returns over `n` trading days ending `gap` days
 * before `beforeDate` (so the event itself does not contaminate the estimate).
 * Shrunk toward 1 when the sample is short, as is standard practice.
 */
export function estimateBeta(points: PricePoint[], bench: PricePoint[], beforeDate: string, n = 120, gap = 10): number | null {
  const end = points.findIndex((p) => p.date >= beforeDate) - gap;
  if (end < 30) return null;
  const slice = points.slice(Math.max(0, end - n), end);
  const pairs = aligned(slice, bench);
  if (pairs.length < 30) return null;
  const ma = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
  const mb = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
  let cov = 0;
  let vb = 0;
  for (const [x, y] of pairs) {
    cov += (x - ma) * (y - mb);
    vb += (y - mb) ** 2;
  }
  if (!vb) return null;
  const raw = cov / vb;
  const w = Math.min(1, pairs.length / n); // shrink toward 1 when short
  return w * (0.67 * raw + 0.33) + (1 - w) * 1; // Blume adjustment
}

export type SeriesPoint = { date: string; value: number };

/** Each close as a percentage below its running peak (0 to -1). */
export function drawdowns(points: PricePoint[]): SeriesPoint[] {
  let peak = -Infinity;
  return points.map((p) => {
    peak = Math.max(peak, p.close);
    return { date: p.date, value: p.close / peak - 1 };
  });
}

/** Annualized volatility over a trailing window of trading days. */
export function rollingVol(points: PricePoint[], window = 21): SeriesPoint[] {
  const rets = logReturns(points);
  const out: SeriesPoint[] = [];
  for (let i = window - 1; i < rets.length; i++) {
    out.push({ date: rets[i].date, value: stdev(rets.slice(i - window + 1, i + 1).map((x) => x.r)) * Math.sqrt(TRADING_DAYS) });
  }
  return out;
}

/** Growth of 100 from the first close. */
export function indexed(points: PricePoint[]): SeriesPoint[] {
  const base = points[0]?.close ?? 1;
  return points.map((p) => ({ date: p.date, value: (p.close / base) * 100 }));
}

export function histogram(values: number[], bins = 24) {
  if (!values.length) return [];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const step = (hi - lo) / bins || 1;
  const counts = Array.from({ length: bins }, (_, i) => ({ from: lo + i * step, to: lo + (i + 1) * step, count: 0 }));
  for (const v of values) counts[Math.min(bins - 1, Math.floor((v - lo) / step))].count++;
  return counts;
}

/* ---------- Normal distribution helpers for projections ---------- */

/** Inverse standard normal CDF (Acklam's approximation, |error| < 1.2e-9). */
export function normInv(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - lo) return -normInv(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** Standard normal CDF. */
export function normCdf(x: number) {
  // Abramowitz-Stegun 7.1.26 via erf
  const t = 1 / (1 + 0.3275911 * Math.abs(x / Math.SQRT2));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/* ---------- Sensitivity to prediction-market odds ---------- */

export interface OddsSensitivity {
  /** Abnormal log return per +1.0 change in the probability the policy takes effect. */
  slope: number;
  se: number;
  t: number;
  /** Trading days used. */
  n: number;
}

/**
 * Regresses a stock's daily market-model abnormal returns on daily changes in
 * the odds that the policy takes effect. A reliable positive slope means the
 * stock rises when the policy becomes more likely, a direct read on how much of
 * the policy the market is pricing.
 */
export function oddsSensitivity(points: PricePoint[], bench: PricePoint[], odds: { date: string; p: number }[], beta: number): OddsSensitivity | null {
  if (odds.length < 10) return null;
  const sorted = [...odds].sort((a, b) => (a.date < b.date ? -1 : 1));
  const oddsOn = (date: string) => {
    let lo = 0;
    let hi = sorted.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid].date <= date) {
        ans = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return ans >= 0 ? sorted[ans].p : null;
  };
  const b = new Map(bench.map((p) => [p.date, p.close]));
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const d0 = points[i - 1].date;
    const d1 = points[i].date;
    if (d0 < sorted[0].date) continue;
    const p0 = oddsOn(d0);
    const p1 = oddsOn(d1);
    const b0 = b.get(d0);
    const b1 = b.get(d1);
    if (p0 == null || p1 == null || !b0 || !b1) continue;
    xs.push(p1 - p0);
    ys.push(Math.log(points[i].close / points[i - 1].close) - beta * Math.log(b1 / b0));
  }
  const n = xs.length;
  if (n < 30) return null;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
  }
  if (sxx < 1e-6) return null; // odds barely moved
  const slope = sxy / sxx;
  let sse = 0;
  for (let i = 0; i < n; i++) sse += (ys[i] - my - slope * (xs[i] - mx)) ** 2;
  const se = Math.sqrt(sse / (n - 2) / sxx);
  return { slope, se, t: se ? slope / se : 0, n };
}
