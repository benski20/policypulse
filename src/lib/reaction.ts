import { estimateBeta } from "./quant";
import type { Milestone, PricePoint } from "./types";

export interface Reaction {
  /** Raw return from the close before the first milestone to the close on/after the last. */
  duringProcess: number | null;
  /** Same window for the benchmark (SPY). */
  benchmarkDuring: number | null;
  /** duringProcess minus benchmark: a simple market-adjusted (excess) return. */
  excessDuring: number | null;
  /** Raw return from the last milestone to ~30 trading days later. */
  after30d: number | null;
  benchmarkAfter: number | null;
  excessAfter: number | null;
  /** Market-model beta estimated before the first milestone. */
  beta: number | null;
  /** Return minus beta × market return: the market-model abnormal return. */
  abnormalDuring: number | null;
  abnormalAfter: number | null;
  /** Return minus the sector fund's return over the same window. */
  sectorDuring: number | null;
  vsSectorDuring: number | null;
}

export const BENCHMARK = "SPY";

function indexOnOrAfter(points: PricePoint[], date: string) {
  return points.findIndex((p) => p.date >= date);
}

function windowReturn(points: PricePoint[], startDate: string, endDate: string, offsetAfterEnd = 0, startBefore = true) {
  const s = indexOnOrAfter(points, startDate);
  const e = indexOnOrAfter(points, endDate);
  if (s < 0 || e < 0) return null;
  const si = startBefore ? s - 1 : s;
  const ei = e + offsetAfterEnd;
  if (si < 0 || ei >= points.length) return null;
  return points[ei].close / points[si].close - 1;
}

/**
 * Market-adjusted event study around policy milestones. Uses simple excess
 * returns over SPY rather than a fitted beta: easy to explain, and honest
 * about being a first approximation.
 */
export function marketReaction(points: PricePoint[], milestones: Milestone[], benchmark?: PricePoint[], sector?: PricePoint[]): Reaction {
  const empty = {
    duringProcess: null,
    benchmarkDuring: null,
    excessDuring: null,
    after30d: null,
    benchmarkAfter: null,
    excessAfter: null,
    beta: null,
    abnormalDuring: null,
    abnormalAfter: null,
    sectorDuring: null,
    vsSectorDuring: null,
  };
  if (!points.length || !milestones.length) return empty;
  const dates = milestones.map((m) => m.date).sort();
  const first = dates[0];
  const last = dates.at(-1)!;

  const duringProcess = windowReturn(points, first, last);
  const after30d = windowReturn(points, last, last, 30, false);
  const benchmarkDuring = benchmark ? windowReturn(benchmark, first, last) : null;
  const benchmarkAfter = benchmark ? windowReturn(benchmark, last, last, 30, false) : null;

  const beta = benchmark ? estimateBeta(points, benchmark, first, 60, 5) : null;
  const sectorDuring = sector ? windowReturn(sector, first, last) : null;
  return {
    duringProcess,
    benchmarkDuring,
    excessDuring: duringProcess != null && benchmarkDuring != null ? duringProcess - benchmarkDuring : null,
    after30d,
    benchmarkAfter,
    excessAfter: after30d != null && benchmarkAfter != null ? after30d - benchmarkAfter : null,
    beta,
    abnormalDuring: duringProcess != null && benchmarkDuring != null && beta != null ? duringProcess - beta * benchmarkDuring : null,
    abnormalAfter: after30d != null && benchmarkAfter != null && beta != null ? after30d - beta * benchmarkAfter : null,
    sectorDuring,
    vsSectorDuring: duringProcess != null && sectorDuring != null ? duringProcess - sectorDuring : null,
  };
}

export function mean(values: (number | null)[]) {
  const v = values.filter((x): x is number => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
