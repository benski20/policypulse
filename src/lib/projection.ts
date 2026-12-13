import { HISTORICAL_CASES } from "./historical";
import { getPrices, shift } from "./market";
import { getBacktest, getPrecedentLibrary } from "./precedentLibrary";
import { ANALOG_LEAD, excessPath, rankAnalogs } from "./analogMath";
import { dailyVol, logReturns, type OddsSensitivity } from "./quant";
import { BENCHMARK } from "./reaction";
import type { NoiseMode } from "./simulate";
import type { CompanyExposure, Direction, Policy, PricePoint } from "./types";

export { ANALOG_DAYS, ANALOG_LEAD, excessPath } from "./analogMath";

// Projections are built from analogs: how companies with the same expected
// direction actually moved, relative to the S&P 500, around earlier laws.
// Each analog path is a cumulative excess log return that starts ANALOG_LEAD
// trading days before the decisive milestone (signing), so it includes the
// run-up markets usually price in before the final vote.

export interface AnalogPath {
  ticker: string;
  caseId: string;
  caseTitle: string;
  direction: Direction;
  industries: string[];
  /** Cumulative excess log return vs SPY; index 0 = anchor. */
  path: number[];
}

export interface ProjectionInput {
  ticker: string;
  name: string;
  direction: Direction;
  /** Recent daily closes (about six months) for context. */
  history: PricePoint[];
  /** Daily log-return volatility over the past year. */
  sigma: number;
  /** Daily log returns over the past year, for the Monte Carlo simulation. */
  returns: number[];
  analogs: Pick<AnalogPath, "ticker" | "caseTitle" | "path">[];
  /** "industry": precedents share an industry with this company. "none": no comparable precedent. */
  analogBasis: "industry" | "none";
  /** Measured sensitivity to prediction-market odds, when a matching market exists. */
  odds?: OddsSensitivity;
}

export interface ProjectionSet {
  inputs: ProjectionInput[];
  /** "pending": the decisive step is ahead. "in_effect": already law or in force. */
  phase: "pending" | "in_effect";
  /** Chance the policy takes effect, when it is still pending. */
  probability?: number;
  /** Where the probability comes from. */
  probabilitySource?: { kind: "market"; label: string } | { kind: "stage" };
  /** Where on the analog paths "today" sits: 0 if pending, ANALOG_LEAD once in effect. */
  analogOffset: number;
  /** Weight on the precedent effect, fitted by the backtest (1 when no backtest exists). */
  analogWeight: number;
  /** Size of the backtest behind analogWeight. */
  backtestLaws?: number;
  /** Simulation method that passed its backtest ("normal" if none did). */
  noise: NoiseMode;
}

/** Excess-return paths from the curated case studies plus the precedent library. */
export async function getAnalogPaths(): Promise<AnalogPath[]> {
  const [curated, library] = await Promise.all([getCuratedPaths(), getPrecedentLibrary()]);
  // Curated cases win when both cover the same law.
  const curatedIds = new Set(HISTORICAL_CASES.map((c) => c.policy.identifier));
  const skip = new Set(library.cases.filter((c) => curatedIds.has(c.identifier)).map((c) => c.id));
  return [...curated, ...library.paths.filter((p) => !skip.has(p.caseId))];
}

async function getCuratedPaths(): Promise<AnalogPath[]> {
  const perCase = await Promise.all(
    HISTORICAL_CASES.map(async ({ policy, analysis }) => {
      const anchor = (policy.milestones ?? []).map((m) => m.date).sort().at(-1) ?? policy.date;
      // A year before the event to estimate beta, plus ~8 months after.
      const window = { from: shift(anchor, -420), to: shift(anchor, 240) };
      const [bench, ...series] = await Promise.all([getPrices(BENCHMARK, window), ...analysis.companies.map((c) => getPrices(c.ticker, window))]);
      if (!bench) return [];
      return analysis.companies
        .map((c, i) => ({
          ticker: c.ticker,
          caseId: policy.id,
          caseTitle: policy.title,
          direction: c.direction,
          industries: policy.industries,
          path: series[i] ? excessPath(series[i]!.points, bench.points, anchor) : [],
        }))
        .filter((a) => a.path.length > 60);
    }),
  );
  return perCase.flat();
}

function pickAnalogs(company: CompanyExposure, all: AnalogPath[], policy: Pick<Policy, "id" | "industries">) {
  // Only borrow an effect from precedents in a related industry: a pharma
  // pricing law says little about a food company.
  const near = rankAnalogs(all, company, policy);
  return near.length ? { analogs: near, basis: "industry" as const } : { analogs: [], basis: "none" as const };
}

export async function getProjectionSet(
  policy: Policy,
  companies: CompanyExposure[],
  opts: { probability?: number; probabilitySource?: ProjectionSet["probabilitySource"]; odds?: Record<string, OddsSensitivity> } = {},
): Promise<ProjectionSet> {
  const top = companies.slice(0, 6);
  const [analogs, backtest, ...series] = await Promise.all([
    getAnalogPaths().catch(() => [] as AnalogPath[]),
    getBacktest(),
    ...top.map((c) => getPrices(c.ticker, { range: "1y" })),
  ]);
  const inputs: ProjectionInput[] = [];
  top.forEach((c, i) => {
    const s = series[i];
    if (!s || s.points.length < 60) return;
    const { analogs: picked, basis } = pickAnalogs(c, analogs, policy);
    inputs.push({
      ticker: c.ticker,
      name: c.name,
      direction: c.direction,
      history: s.points.slice(-126),
      sigma: dailyVol(s.points),
      returns: logReturns(s.points)
        .slice(-250)
        .map((x) => Math.round(x.r * 1e5) / 1e5),
      analogs: picked.map(({ ticker, caseTitle, path }) => ({ ticker, caseTitle, path })),
      analogBasis: basis,
      odds: opts.odds?.[c.ticker],
    });
  });
  const inEffect = policy.historical || ["enacted", "final", "signed"].includes(policy.stage);
  return {
    inputs,
    phase: inEffect ? "in_effect" : "pending",
    probability: inEffect ? undefined : opts.probability,
    probabilitySource: inEffect || opts.probability === undefined ? undefined : opts.probabilitySource,
    analogOffset: inEffect ? ANALOG_LEAD : 0,
    analogWeight: backtest?.analogWeight ?? 1,
    backtestLaws: backtest?.laws,
    noise: backtest?.simulation?.chosen ?? "normal",
  };
}
