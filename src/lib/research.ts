import Anthropic from "@anthropic-ai/sdk";
import { cacheLife } from "next/cache";
import { diskCached } from "./diskCache";
import { z } from "zod";
import { getPrices, windowForMilestones } from "./market";
import { BENCHMARK, marketReaction, type Reaction } from "./reaction";
import type { Direction, Milestone, PriceSeries } from "./types";

const MODEL = "claude-opus-5-5";

const ResearchSchema = z.object({
  answer: z.string(),
  event_name: z.string(),
  milestones: z.array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), label: z.string() })),
  companies: z.array(
    z.object({
      ticker: z.string(),
      name: z.string(),
      direction: z.enum(["positive", "negative", "mixed"]),
      why: z.string(),
    }),
  ),
  date_confidence: z.enum(["high", "medium", "low"]),
});

const OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["answer", "event_name", "milestones", "companies", "date_confidence"],
  properties: {
    answer: {
      type: "string",
      description:
        "3-5 sentences of historical context: what the policy did, which companies were exposed and why, and what is known about timing. Do not quote stock returns; the app computes them from price data.",
    },
    event_name: { type: "string" },
    milestones: {
      type: "array",
      description: "2-5 dated milestones (YYYY-MM-DD) of this one event, oldest first: e.g. deal announced, chamber votes, signing, publication, effective date. All within about 12 months of each other. Exclude earlier precedents or background context. Only include dates you are confident about.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["date", "label"],
        properties: { date: { type: "string" }, label: { type: "string" } },
      },
    },
    companies: {
      type: "array",
      description: "3-6 U.S.-listed companies most exposed at the time, using tickers that still trade today.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["ticker", "name", "direction", "why"],
        properties: {
          ticker: { type: "string" },
          name: { type: "string" },
          direction: { type: "string", enum: ["positive", "negative", "mixed"] },
          why: { type: "string" },
        },
      },
    },
    date_confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
} as const;

const SYSTEM = `You are the research desk for PolicyPulse, which studies how past government actions related to stock prices.

The user asks about a historical policy event. Identify the specific law, executive order, or rule they most likely mean, its key dated milestones, and the U.S.-listed companies that were most exposed. If the question is ambiguous, pick the most prominent matching event and say so in the answer.

PolicyPulse will fetch real daily prices for the tickers you name and compute returns around your milestone dates, so accuracy of dates and tickers matters more than breadth. Never state stock returns or price levels yourself. Do not give investment recommendations. If the question is not about a policy event, return empty milestones and companies and explain in the answer.`;

export interface ResearchResult {
  answer: string;
  eventName: string;
  dateConfidence: "high" | "medium" | "low";
  milestones: Milestone[];
  companies: { ticker: string; name: string; direction: Direction; why: string; reaction: Reaction | null }[];
  series: PriceSeries[];
}

async function ask(question: string) {
  "use cache";
  cacheLife("weeks");
  const key = question.trim().toLowerCase().replace(/\s+/g, " ");
  return diskCached("research-v1", key, 90 * 86400_000, () => askClaude(question));
}

async function askClaude(question: string) {
  const client = new Anthropic();
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: { type: "json_schema", schema: OUTPUT_SCHEMA } },
    system: SYSTEM,
    messages: [{ role: "user", content: question }],
  });
  if (response.stop_reason === "refusal") throw new Error("This question could not be answered.");
  if (response.stop_reason === "max_tokens") throw new Error("The answer was cut off.");
  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  return ResearchSchema.parse(JSON.parse(text));
}

export async function research(question: string): Promise<ResearchResult> {
  const r = await ask(question.trim().slice(0, 500));
  // Keep the event window tight: drop anything more than ~13 months before the final milestone.
  const sorted = [...r.milestones].sort((a, b) => a.date.localeCompare(b.date));
  const lastTs = sorted.length ? Date.parse(sorted.at(-1)!.date) : 0;
  const milestones = sorted.filter((m) => lastTs - Date.parse(m.date) <= 400 * 86400_000);
  const companies = r.companies.map((c) => ({ ...c, ticker: c.ticker.toUpperCase() }));
  const window = windowForMilestones(milestones.map((m) => m.date));
  const [bench, ...prices] = await Promise.all([getPrices(BENCHMARK, window), ...companies.map((c) => getPrices(c.ticker, window))]);

  return {
    answer: r.answer,
    eventName: r.event_name,
    dateConfidence: r.date_confidence,
    milestones,
    companies: companies.map((c, i) => ({
      ...c,
      reaction: prices[i] ? marketReaction(prices[i]!.points, milestones, bench?.points) : null,
    })),
    series: prices.filter((p): p is PriceSeries => !!p && p.points.length > 1),
  };
}
