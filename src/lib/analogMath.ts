import { industriesForTicker } from "./industries";
import { estimateBeta } from "./quant";
import type { Direction, PricePoint } from "./types";

// Pure analog-path math, shared by the app and the offline precedent-library
// script (scripts/precedents.ts), so both measure precedents the same way.

export const ANALOG_LEAD = 21;
export const ANALOG_DAYS = 147; // ~1 month before through ~6 months after

/** Cumulative market-model abnormal log return: stock minus beta × market. */
export function excessPath(points: PricePoint[], bench: PricePoint[], anchorDate: string): number[] {
  const b = new Map(bench.map((p) => [p.date, p.close]));
  const e = points.findIndex((p) => p.date >= anchorDate);
  if (e < 0) return [];
  const s = Math.max(0, e - ANALOG_LEAD);
  const startDate = points[s].date;
  const beta = estimateBeta(points, bench, startDate, 250, 10) ?? 1;
  const p0 = points[s].close;
  const b0 = b.get(startDate);
  if (!b0) return [];
  const out: number[] = [];
  for (let k = s; k < Math.min(points.length, s + ANALOG_DAYS + 1); k++) {
    const bk = b.get(points[k].date);
    if (!bk) continue;
    out.push(Math.log(points[k].close / p0) - beta * Math.log(bk / b0));
  }
  return out;
}

/** Most analogs a single projection uses; the closest matches come first. */
export const MAX_ANALOGS = 30;

interface Rankable {
  ticker: string;
  caseId: string;
  direction: Direction;
  industries: string[];
}

/**
 * Precedent paths comparable to one company under one policy: same expected
 * direction, related industry, never the policy's own history. Same company
 * first, then the company's own industry, then overlap with the policy.
 */
export function rankAnalogs<T extends Rankable>(all: T[], company: { ticker: string; direction: Direction }, policy: { id: string; industries: string[] }): T[] {
  if (company.direction === "mixed") return [];
  const own = industriesForTicker(company.ticker).map((i) => i.id);
  const related = new Set([...policy.industries, ...own]);
  return all
    .filter((a) => a.direction === company.direction && a.caseId !== policy.id && a.industries.some((i) => related.has(i)))
    .map((a) => ({
      a,
      score: (a.ticker === company.ticker ? 4 : 0) + (a.industries.some((i) => own.includes(i)) ? 2 : 0) + a.industries.filter((i) => policy.industries.includes(i)).length,
    }))
    .sort((x, y) => y.score - x.score)
    .slice(0, MAX_ANALOGS)
    .map((x) => x.a);
}

/** Smoothed average of analog paths (±7 trading days): noise belongs in the range, not the median. */
export function smoothedMean(paths: number[][], W = 7): number[] {
  const len = Math.max(0, ...paths.map((p) => p.length));
  const avg = Array.from({ length: len }, (_, k) => (paths.length ? paths.reduce((s, path) => s + path[Math.min(k, path.length - 1)], 0) / paths.length : 0));
  return avg.map((_, k) => {
    const lo = Math.max(0, k - W);
    const hi = Math.min(len - 1, k + W);
    let s = 0;
    for (let j = lo; j <= hi; j++) s += avg[j];
    return s / (hi - lo + 1);
  });
}
