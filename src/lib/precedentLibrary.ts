import { cacheLife } from "next/cache";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { NoiseMode } from "./simulate";
import type { Direction } from "./types";

// The automated precedent library, built offline by scripts/precedents.ts:
// past federal laws, the listed companies they most directly affected, and
// each company's beta-adjusted return path around signing.

export interface LibraryCase {
  id: string;
  title: string;
  identifier: string;
  law: string;
  signed: string;
  industries: string[];
  companies: { ticker: string; name: string; direction: Exclude<Direction, "mixed">; exposure: string; why: string }[];
}

export interface LibraryPath {
  ticker: string;
  caseId: string;
  caseTitle: string;
  direction: Exclude<Direction, "mixed">;
  industries: string[];
  path: number[];
}

export interface PrecedentLibrary {
  generated?: string;
  model?: string;
  cases: LibraryCase[];
  paths: LibraryPath[];
}

export async function getPrecedentLibrary(): Promise<PrecedentLibrary> {
  "use cache";
  cacheLife("days");
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), "data/precedents.json"), "utf8")) as PrecedentLibrary;
  } catch {
    return { cases: [], paths: [] }; // not built yet
  }
}

export interface BacktestHorizon {
  label: string;
  days: number;
  n: number;
  directionHitRate: number;
  positive: { laws: number; companies: number; mean: number; t: number };
  negative: { laws: number; companies: number; mean: number; t: number };
  analog: { n: number; maeFull: number; maeZero: number; closerShare: number };
  band80: { n: number; coverage: number };
}

export interface Backtest {
  generated: string;
  laws: number;
  companies: number;
  from: string;
  to: string;
  /** Least-squares weight on the precedent effect, within [0, 1]. */
  analogWeight: number;
  horizons: BacktestHorizon[];
  /** Does the move around a bill's first chamber passage predict the later move? */
  reaction?: {
    laws: number;
    companies: number;
    signal: string;
    rule: string;
    ships: boolean;
    horizons: { days: number; n: number; slope: number; t: number; maeModel: number; maeZero: number }[];
  };
  /** Do stocks swing more than usual around a first chamber passage or a signing? */
  swings?: {
    window: string;
    rule: string;
    passage: SwingScore;
    signing: SwingScore;
  };
  /** Monte Carlo range backtest (scripts/precedents.ts simulate). */
  simulation?: {
    cases: number;
    rule: string;
    /** Method the charts use. */
    chosen: NoiseMode;
    normal: { label: string; scores: SimulationScore[] };
    variants: { mode: NoiseMode; label: string; scores: SimulationScore[]; checks: Record<string, boolean>; passes: boolean }[];
  };
}

export interface SwingScore {
  laws: number;
  companies: number;
  varianceRatio: number;
  medianLawRatio: number;
  t: number;
  logScoreGainPerCase: number;
  coverage80Widened: number;
  coverage80Normal: number;
  ships: boolean;
}

export interface SimulationScore {
  days: number;
  n: number;
  coverage80: number;
  coverage50: number;
  belowLow: number;
  aboveHigh: number;
  pinball: number;
  brierAbove: number;
  brierDrop: number;
  predictedDrop: number;
  observedDrop: number;
}

/** Leave-one-law-out test of the projection method (scripts/precedents.ts backtest). */
export async function getBacktest(): Promise<Backtest | null> {
  "use cache";
  cacheLife("days");
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), "data/backtest.json"), "utf8")) as Backtest;
  } catch {
    return null;
  }
}
