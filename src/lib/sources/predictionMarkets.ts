import Anthropic from "@anthropic-ai/sdk";
import { cacheLife } from "next/cache";
import { z } from "zod";
import { diskCached } from "../diskCache";
import type { Policy } from "../types";

// Prediction markets (Polymarket, Kalshi) price the odds that a policy happens.
// Keyword search is free; Claude Haiku then checks which candidates actually
// resolve on this policy (about $0.0005 per policy, cached for a week).

export interface OddsPoint {
  date: string;
  /** Probability the policy takes effect (already flipped if YES means it fails). */
  p: number;
}

export interface MarketMatch {
  source: "Polymarket" | "Kalshi";
  id: string;
  question: string;
  url: string;
  /** Current probability the policy takes effect. */
  probability: number;
  yesMeansTakesEffect: boolean;
  volume?: number;
  closes?: string;
  history: OddsPoint[];
}

interface Candidate {
  source: "Polymarket" | "Kalshi";
  id: string;
  question: string;
  url: string;
  yesPrice: number;
  volume?: number;
  closes?: string;
  /** Polymarket YES token, or Kalshi series/market tickers, for history. */
  historyKey: string;
}

const STOP = new Set(
  "a an and or the of to for in on by with from at as is are be act acts bill resolution amend amending amendments provide provides providing certain other purposes united states u.s. federal national program programs year years fiscal relating".split(
    " ",
  ),
);

function keywords(policy: Policy) {
  return [...new Set(policy.title.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/))]
    .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w))
    .slice(0, 8);
}

const toDate = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 10);

/* ---------- Polymarket ---------- */

interface PmMarket {
  id: string;
  question: string;
  outcomes?: string;
  outcomePrices?: string;
  clobTokenIds?: string;
  volume?: string;
  endDate?: string;
  closed?: boolean;
}

async function polymarketSearch(query: string): Promise<Candidate[]> {
  "use cache";
  cacheLife("hours");
  const res = await fetch(`https://gamma-api.polymarket.com/public-search?q=${encodeURIComponent(query)}&limit_per_type=8&events_status=active`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { events?: { slug: string; title: string; markets?: PmMarket[] }[] };
  const out: Candidate[] = [];
  for (const e of data.events ?? []) {
    for (const m of (e.markets ?? []).slice(0, 4)) {
      try {
        const outcomes = JSON.parse(m.outcomes ?? "[]") as string[];
        const prices = (JSON.parse(m.outcomePrices ?? "[]") as string[]).map(Number);
        const tokens = JSON.parse(m.clobTokenIds ?? "[]") as string[];
        const yes = outcomes.findIndex((o) => o.toLowerCase() === "yes");
        if (yes < 0 || m.closed) continue;
        out.push({
          source: "Polymarket",
          id: `pm-${m.id}`,
          question: m.question || e.title,
          url: `https://polymarket.com/event/${e.slug}`,
          yesPrice: prices[yes],
          volume: Number(m.volume) || undefined,
          closes: m.endDate?.slice(0, 10),
          historyKey: tokens[yes],
        });
      } catch {
        // malformed market; skip
      }
    }
  }
  return out;
}

async function polymarketHistory(tokenId: string): Promise<{ date: string; p: number }[]> {
  "use cache";
  cacheLife("hours");
  const res = await fetch(`https://data-api.polymarket.com/v2/prices-history?token_id=${tokenId}&interval=max&bucket_seconds=86400&limit=1000`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { data?: { timestamp: number; price: number }[] };
  return (data.data ?? []).map((d) => ({ date: toDate(d.timestamp), p: d.price }));
}

/* ---------- Kalshi ---------- */

const KALSHI = "https://api.elections.kalshi.com/trade-api/v2";

async function kalshiSeries(): Promise<{ ticker: string; title: string }[]> {
  "use cache";
  cacheLife("hours");
  const lists = await Promise.all(
    ["Politics", "Economics"].map(async (category) => {
      const res = await fetch(`${KALSHI}/series?category=${category}`, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) return [];
      const data = (await res.json()) as { series?: { ticker: string; title: string }[] };
      return data.series ?? [];
    }),
  );
  return lists.flat().map(({ ticker, title }) => ({ ticker, title }));
}

interface KalshiMarket {
  ticker: string;
  title?: string;
  yes_sub_title?: string;
  last_price?: number;
  last_price_dollars?: string;
  yes_bid?: number;
  yes_ask?: number;
  volume?: number;
  volume_fp?: string;
  close_time?: string;
  status?: string;
}

async function kalshiMarkets(seriesTicker: string): Promise<Candidate[]> {
  "use cache";
  cacheLife("hours");
  const res = await fetch(`${KALSHI}/events?series_ticker=${seriesTicker}&status=open&with_nested_markets=true&limit=20`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return [];
  const data = (await res.json()) as { events?: { title: string; event_ticker: string; markets?: KalshiMarket[] }[] };
  const out: Candidate[] = [];
  for (const e of data.events ?? []) {
    for (const m of (e.markets ?? []).slice(0, 4)) {
      const cents = m.last_price ?? (m.yes_bid != null && m.yes_ask != null ? (m.yes_bid + m.yes_ask) / 2 : undefined);
      const price = m.last_price_dollars != null ? Number(m.last_price_dollars) : cents != null ? cents / 100 : NaN;
      if (!Number.isFinite(price)) continue;
      out.push({
        source: "Kalshi",
        id: `ks-${m.ticker}`,
        question: [e.title, m.yes_sub_title].filter(Boolean).join(": "),
        url: `https://kalshi.com/markets/${seriesTicker.toLowerCase()}`,
        yesPrice: price,
        volume: m.volume_fp != null ? Number(m.volume_fp) : m.volume,
        closes: m.close_time?.slice(0, 10),
        historyKey: `${seriesTicker}/${m.ticker}`,
      });
    }
  }
  return out;
}

async function kalshiHistory(key: string): Promise<{ date: string; p: number }[]> {
  "use cache";
  cacheLife("hours");
  const [series, ticker] = key.split("/");
  const end = Math.floor(Date.now() / 1000);
  const start = end - 400 * 86400;
  const res = await fetch(`${KALSHI}/series/${series}/markets/${ticker}/candlesticks?start_ts=${start}&end_ts=${end}&period_interval=1440`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { candlesticks?: { end_period_ts: number; price?: { close?: number; close_dollars?: string } }[] };
  return (data.candlesticks ?? [])
    .map((c) => ({ date: toDate(c.end_period_ts), p: c.price?.close_dollars != null ? Number(c.price.close_dollars) : (c.price?.close ?? NaN) / 100 }))
    .filter((d) => Number.isFinite(d.p));
}

/* ---------- Relevance check (Claude Haiku) ---------- */

const JudgeSchema = z.object({
  matches: z.array(z.object({ id: z.string(), yes_means: z.enum(["takes_effect", "fails"]), confidence: z.number() })),
});

async function judge(policyText: string, candidates: Candidate[]) {
  const list = candidates.map((c) => `${c.id}: ${c.question}`).join("\n");
  return diskCached("pm-judge-v1", `${policyText}\n---\n${list}`, 7 * 86400_000, async () => {
    const client = new Anthropic();
    const res = await client.messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 1500,
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["matches"],
            properties: {
              matches: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["id", "yes_means", "confidence"],
                  properties: {
                    id: { type: "string" },
                    yes_means: { type: "string", enum: ["takes_effect", "fails"] },
                    confidence: { type: "number", description: "0 to 1" },
                  },
                },
              },
            },
          },
        },
      },
      system:
        "You match prediction markets to a government policy. Return only markets whose outcome is decided by whether THIS policy (or its core provision) is enacted, finalized, takes effect, or is blocked. Exclude markets that are merely on the same topic. For each match, say whether a YES outcome means the policy takes effect or fails. Return an empty list when nothing qualifies.",
      messages: [{ role: "user", content: `POLICY:\n${policyText}\n\nCANDIDATE MARKETS:\n${list}` }],
    });
    if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") return { matches: [] };
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    return JudgeSchema.parse(JSON.parse(text));
  });
}

/** Prediction markets that resolve on this policy, with odds history. */
export async function getPredictionMarkets(policy: Policy): Promise<MarketMatch[]> {
  if (policy.historical) return [];
  const words = keywords(policy);
  if (words.length < 2) return [];
  try {
    const query = words.slice(0, 5).join(" ");
    const series = await kalshiSeries().catch(() => []);
    const seriesHits = series
      .map((s) => ({ s, score: words.filter((w) => s.title.toLowerCase().includes(w)).length }))
      .filter((x) => x.score >= 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    // A long query is precise but often finds nothing; a short one widens recall.
    const queries = [...new Set([query, words.slice(0, 2).join(" "), words.slice(-2).join(" ")])];
    const [pmLists, ks] = await Promise.all([
      Promise.all(queries.map((q) => polymarketSearch(q).catch(() => []))),
      Promise.all(seriesHits.map((x) => kalshiMarkets(x.s.ticker).catch(() => []))),
    ]);
    const seen = new Set<string>();
    const candidates = [...pmLists.flat(), ...ks.flat()].filter((c) => !seen.has(c.id) && seen.add(c.id)).slice(0, 20);
    if (!candidates.length) return [];

    const policyText = [policy.title, policy.identifier, policy.jurisdiction, policy.summary?.slice(0, 600)].filter(Boolean).join("\n");
    const { matches } = await judge(policyText, candidates);
    const kept = matches.filter((m) => m.confidence >= 0.7);
    const byId = new Map(candidates.map((c) => [c.id, c]));

    const out = await Promise.all(
      kept.slice(0, 3).flatMap((m) => {
        const c = byId.get(m.id);
        if (!c) return [];
        const flip = m.yes_means === "fails";
        return [
          (async (): Promise<MarketMatch> => {
            const raw = await (c.source === "Polymarket" ? polymarketHistory(c.historyKey) : kalshiHistory(c.historyKey)).catch(() => []);
            return {
              source: c.source,
              id: c.id,
              question: c.question,
              url: c.url,
              probability: flip ? 1 - c.yesPrice : c.yesPrice,
              yesMeansTakesEffect: !flip,
              volume: c.volume,
              closes: c.closes,
              history: raw.map((h) => ({ date: h.date, p: flip ? 1 - h.p : h.p })),
            };
          })(),
        ];
      }),
    );
    return out.sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));
  } catch {
    return [];
  }
}
