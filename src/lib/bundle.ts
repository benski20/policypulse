import { cache } from "react";
import { getAnalysis } from "./analysis";
import { industriesForTicker, sectorEtfFor } from "./industries";
import { getPrices, windowForMilestones } from "./market";
import { getPolicy } from "./policies";
import { getPrecedents, type Precedent } from "./precedents";
import { getProjectionSet } from "./projection";
import { estimateBeta, oddsSensitivity, type OddsSensitivity } from "./quant";
import { BENCHMARK, marketReaction, type Reaction } from "./reaction";
import { getLobbying } from "./sources/lobbying";
import { recordProjection } from "./trackRecord";
import { getPredictionMarkets } from "./sources/predictionMarkets";
import { passageLikelihood } from "./stage";
import type { PriceSeries } from "./types";

/**
 * Everything the policy page tabs need, loaded once per request.
 * Keyed by id so every tab shares the same Claude call and price fetches.
 */
/** Just the policy and its analysis: what the Overview and Exposure tabs need. */
export const getPolicyAnalysis = cache(async (id: string) => {
  const policy = await getPolicy(id);
  if (!policy) return null;
  return { policy, ...(await getAnalysis(policy)) };
});

export const getPolicyBundle = cache(async (id: string) => {
  const base = await getPolicyAnalysis(id);
  if (!base) return null;
  const { policy, analysis, fallbackReason } = base;
  const milestones = policy.milestones ?? [];
  const tickers = analysis.companies.map((c) => c.ticker).slice(0, 8);
  const window = windowForMilestones(milestones.map((m) => m.date));

  const sectors = new Map(tickers.map((t) => [t, sectorEtfFor(t, policy.industries)]));
  const etfs = [...new Set([...sectors.values()].filter((e) => !!e).map((e) => e!.ticker))];
  const [bench, etfSeries, raw] = await Promise.all([
    getPrices(BENCHMARK, window),
    Promise.all(etfs.map((e) => getPrices(e, window))),
    Promise.all(tickers.map((t) => getPrices(t, window))),
  ]);
  const etfPoints = new Map(etfs.map((e, i) => [e, etfSeries[i]?.points]));
  const series = raw.filter((s): s is PriceSeries => !!s && s.points.length > 1);
  const reactions: Record<string, Reaction> = Object.fromEntries(
    series.map((s) => [s.ticker, marketReaction(s.points, milestones, bench?.points, etfPoints.get(sectors.get(s.ticker)?.ticker ?? ""))]),
  );
  const sectorOf: Record<string, string> = Object.fromEntries(tickers.flatMap((t) => (sectors.get(t) ? [[t, sectors.get(t)!.ticker]] : [])));

  const likelihood = policy.kind === "bill" && !policy.historical ? passageLikelihood(policy.stage) : undefined;
  // One year of daily closes (cached), prediction markets and lobbying, in parallel.
  const [markets, lobbying, benchYear, yearly] = await Promise.all([
    getPredictionMarkets(policy),
    getLobbying(policy, analysis.companies),
    getPrices(BENCHMARK, { range: "1y" }),
    Promise.all(tickers.map((t) => getPrices(t, { range: "1y" }))),
  ]);

  // How much each stock moves with the odds of the best-traded matching market.
  const primary = markets.find((m) => m.history.length >= 30);
  const odds: Record<string, OddsSensitivity> = {};
  if (primary && benchYear) {
    for (const y of yearly) {
      if (!y || y.points.length < 60) continue;
      const beta = estimateBeta(y.points, benchYear.points, y.points.at(-1)!.date, 250, 0) ?? 1;
      const sens = oddsSensitivity(y.points, benchYear.points, primary.history, beta);
      if (sens) odds[y.ticker] = sens;
    }
  }
  const probability = primary?.probability ?? markets[0]?.probability ?? likelihood;
  const probabilitySource = markets.length
    ? ({ kind: "market", label: `${(primary ?? markets[0]).source}: ${(primary ?? markets[0]).question}` } as const)
    : likelihood !== undefined
      ? ({ kind: "stage" } as const)
      : undefined;
  const projection = policy.historical ? null : await getProjectionSet(policy, analysis.companies, { probability, probabilitySource, odds });
  void recordProjection(policy, projection);

  const related = new Set([...policy.industries, ...tickers.flatMap((t) => industriesForTicker(t).map((i) => i.id))]);
  const precedents: Precedent[] = policy.historical
    ? []
    : (await getPrecedents().catch(() => [] as Precedent[])).filter((p) => p.industries.some((i) => related.has(i)));

  return {
    policy,
    analysis,
    fallbackReason,
    series,
    reactions,
    sectorOf,
    precedents,
    likelihood,
    projection,
    markets,
    primaryMarketId: primary?.id,
    odds,
    lobbying,
    year: {
      bench: benchYear?.points ?? [],
      series: yearly.filter((s): s is PriceSeries => !!s && s.points.length > 30).map((s) => ({ ticker: s.ticker, points: s.points })),
    },
  };
});
