import { cacheLife } from "next/cache";
import type { PriceSeries } from "./types";

// Daily closes from Yahoo Finance's public chart endpoint. It is unofficial and
// unauthenticated; swap in a licensed provider (Polygon, Tiingo, etc.) before
// launching publicly.

interface ChartResponse {
  chart: {
    result?: {
      meta: { symbol: string; longName?: string; shortName?: string };
      timestamp?: number[];
      indicators: { quote: { close: (number | null)[] }[] };
    }[];
    error?: { description: string } | null;
  };
}

export type PriceWindow = { from: string; to: string } | { range: "5d" | "1mo" | "6mo" | "1y" | "2y" };

export async function getPrices(ticker: string, window: PriceWindow): Promise<PriceSeries | null> {
  "use cache";
  cacheLife("hours");
  const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}`);
  url.searchParams.set("interval", "1d");
  if ("range" in window) {
    url.searchParams.set("range", window.range);
  } else {
    url.searchParams.set("period1", String(Math.floor(Date.parse(window.from) / 1000)));
    url.searchParams.set("period2", String(Math.floor(Date.parse(window.to) / 1000)));
  }
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 PolicyPulse" } });
    if (!res.ok) return null;
    const data = (await res.json()) as ChartResponse;
    const r = data.chart.result?.[0];
    if (!r?.timestamp) return null;
    const closes = r.indicators.quote[0]?.close ?? [];
    const points = r.timestamp
      .map((t, i) => ({ date: new Date(t * 1000).toISOString().slice(0, 10), close: closes[i] }))
      .filter((p): p is { date: string; close: number } => typeof p.close === "number");
    return { ticker: r.meta.symbol, name: r.meta.longName ?? r.meta.shortName ?? ticker, points };
  } catch {
    return null;
  }
}

export function shift(date: string, days: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * A price window that frames a policy's milestones. Windows that extend past
 * today are clamped by the data provider, so no clock read is needed here.
 */
export function windowForMilestones(dates: string[]): PriceWindow {
  if (!dates.length) return { range: "1y" };
  const sorted = [...dates].sort();
  return { from: shift(sorted[0], -120), to: shift(sorted.at(-1)!, 120) };
}
