import { HISTORICAL_CASES } from "./historical";
import { sectorEtfFor } from "./industries";
import { getPrices, windowForMilestones } from "./market";
import { BENCHMARK, marketReaction, mean } from "./reaction";
import type { Direction } from "./types";

export interface PrecedentCompany {
  ticker: string;
  direction: Direction;
  excessDuring: number | null;
  excessAfter: number | null;
  vsSector: number | null;
}

export interface Precedent {
  id: string;
  title: string;
  identifier: string;
  industries: string[];
  signed: string;
  companies: PrecedentCompany[];
  /** Average market-adjusted (beta) return of companies expected to benefit. */
  winnersExcessDuring: number | null;
  winnersExcessAfter: number | null;
  /** Average market-adjusted return of companies expected to be hurt. */
  losersExcessDuring: number | null;
  losersExcessAfter: number | null;
}

/** Computes market-adjusted reactions for every curated case file. */
export async function getPrecedents(): Promise<Precedent[]> {
  return Promise.all(
    HISTORICAL_CASES.map(async ({ policy, analysis }) => {
      const milestones = policy.milestones ?? [];
      const window = windowForMilestones(milestones.map((m) => m.date));
      const etf = (t: string) => sectorEtfFor(t, policy.industries)?.ticker;
      const etfs = [...new Set(analysis.companies.map((c) => etf(c.ticker)).filter((e): e is string => !!e))];
      const [bench, etfSeries, series] = await Promise.all([
        getPrices(BENCHMARK, window),
        Promise.all(etfs.map((e) => getPrices(e, window))),
        Promise.all(analysis.companies.map((c) => getPrices(c.ticker, window))),
      ]);
      const etfPoints = new Map(etfs.map((e, i) => [e, etfSeries[i]?.points]));
      const companies = analysis.companies.map((c, i) => {
        const r = marketReaction(series[i]?.points ?? [], milestones, bench?.points, etfPoints.get(etf(c.ticker) ?? ""));
        // Prefer the beta-adjusted (market-model) figure; fall back to the simple difference.
        return { ticker: c.ticker, direction: c.direction, excessDuring: r.abnormalDuring ?? r.excessDuring, excessAfter: r.abnormalAfter ?? r.excessAfter, vsSector: r.vsSectorDuring };
      });
      const pick = (d: Direction) => companies.filter((c) => c.direction === d);
      return {
        id: policy.id,
        title: policy.title,
        identifier: policy.identifier,
        industries: policy.industries,
        signed: milestones.at(-1)?.date ?? policy.date,
        companies,
        winnersExcessDuring: mean(pick("positive").map((c) => c.excessDuring)),
        winnersExcessAfter: mean(pick("positive").map((c) => c.excessAfter)),
        losersExcessDuring: mean(pick("negative").map((c) => c.excessDuring)),
        losersExcessAfter: mean(pick("negative").map((c) => c.excessAfter)),
      };
    }),
  );
}
