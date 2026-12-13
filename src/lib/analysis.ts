import Anthropic from "@anthropic-ai/sdk";
import { cacheLife } from "next/cache";
import { cache } from "react";
import { z } from "zod";
import { diskCached } from "./diskCache";
import { HISTORICAL_BY_ID } from "./historical";
import { keywordAnalysis } from "./industries";
import { getPrices } from "./market";
import { getPolicyText, normalizeForMatch } from "./sources/text";
import type { Analysis, Policy } from "./types";

const MODEL = "claude-opus-5-5";

const AnalysisSchema = z.object({
  summary: z.string(),
  industries: z.array(
    z.object({
      name: z.string(),
      direction: z.enum(["positive", "negative", "mixed"]),
      rationale: z.string(),
    }),
  ),
  companies: z.array(
    z.object({
      ticker: z.string(),
      name: z.string(),
      exposure: z.enum(["high", "medium", "low"]),
      direction: z.enum(["positive", "negative", "mixed"]),
      reasons: z.array(z.enum(["products", "subsidies", "regulation", "supply_chain", "contracts"])),
      explanation: z.string(),
      evidence: z.string(),
    }),
  ),
  caveats: z.string(),
  scenarios: z.object({
    if_enacted: z.string(),
    if_stalled: z.string(),
    watch_for: z.array(z.string()),
  }),
});

// JSON Schema sent to the API as the structured output format.
const OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "industries", "companies", "caveats"],
  properties: {
    summary: { type: "string", description: "2-3 sentence plain-English explanation of what the policy does economically." },
    industries: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "direction", "rationale"],
        properties: {
          name: { type: "string" },
          direction: { type: "string", enum: ["positive", "negative", "mixed"] },
          rationale: { type: "string" },
        },
      },
    },
    companies: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["ticker", "name", "exposure", "direction", "reasons", "explanation", "evidence"],
        properties: {
          ticker: { type: "string", description: "U.S.-listed ticker symbol" },
          name: { type: "string" },
          exposure: { type: "string", enum: ["high", "medium", "low"] },
          direction: { type: "string", enum: ["positive", "negative", "mixed"] },
          reasons: {
            type: "array",
            items: { type: "string", enum: ["products", "subsidies", "regulation", "supply_chain", "contracts"] },
          },
          explanation: { type: "string", description: "One or two sentences on why this company is exposed." },
          evidence: {
            type: "string",
            description: "A verbatim quote of at most 30 words from the OFFICIAL TEXT that supports this link, copied exactly. Empty string if no official text was given or nothing in it supports the link directly.",
          },
        },
      },
    },
    caveats: { type: "string", description: "What is uncertain: timing, implementation, likelihood, what may already be priced in." },
    scenarios: {
      type: "object",
      additionalProperties: false,
      required: ["if_enacted", "if_stalled", "watch_for"],
      properties: {
        if_enacted: {
          type: "string",
          description: "2-3 sentences: who gains and who loses if this takes effect as written, and over what time frame. For an action already in effect, describe the effect as implemented.",
        },
        if_stalled: {
          type: "string",
          description: "2-3 sentences: what changes for the exposed companies if this stalls, is struck down, or is withdrawn.",
        },
        watch_for: {
          type: "array",
          items: { type: "string" },
          description: "2-4 concrete upcoming signals: votes, comment deadlines, effective dates, litigation, implementing guidance.",
        },
      },
    },
  },
} as const;

const SYSTEM = `You are a policy analyst for PolicyPulse, a research tool that explains how government actions could affect publicly traded companies.

Given a bill, executive order, or agency rule, identify the industries it could affect and the U.S.-listed companies with meaningful exposure. For each company, explain the mechanism: it makes affected products, receives subsidies or tax incentives, is directly regulated, depends on an affected supply chain or trade flow, or holds government contracts.

Ground every claim in the policy text you were given. If the text is too thin to judge (for example, only a title), say so in the summary and caveats and list fewer companies rather than guessing. Many bills are ceremonial or procedural; for those, return empty industry and company lists.

Also sketch two scenarios (takes effect as written, or stalls / is withdrawn / is struck down) and the concrete signals to watch next.

When official text is provided, support each company link with a short verbatim quote from it. Never paraphrase inside the quote; leave it empty rather than invent one.

Do not give buy, sell, or hold recommendations, price targets, or predictions of stock moves. Describe exposure and direction of impact only. List at most 6 companies, most exposed first. Keep every field brief: one sentence per rationale and explanation, two sentences per scenario.`;

function describe(policy: Policy, text: string | null): string {
  const lines = [
    `Type: ${policy.kind.replace("_", " ")}`,
    `Jurisdiction: ${policy.jurisdiction}`,
    `Identifier: ${policy.identifier}`,
    `Title: ${policy.title}`,
    policy.policyArea && `Policy area: ${policy.policyArea}`,
    policy.agencies?.length && `Agencies: ${policy.agencies.join(", ")}`,
    policy.latestAction && `Latest action: ${policy.latestAction}`,
    policy.summary && `Summary:\n${policy.summary}`,
    text && `OFFICIAL TEXT (excerpt):\n${text}`,
  ];
  return lines.filter(Boolean).join("\n");
}

/** Cached per policy text; throws on failure so errors are not cached. */
async function analyzeWithClaude(policyText: string): Promise<Analysis> {
  "use cache";
  cacheLife("weeks");
  return diskCached("analysis-v3", policyText, 30 * 86400_000, () => callClaude(policyText));
}

async function callClaude(policyText: string): Promise<Analysis> {
  const client = new Anthropic();
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: {
      // Low effort roughly halves latency with the same company picks in our tests.
      effort: "low",
      format: { type: "json_schema", schema: OUTPUT_SCHEMA },
    },
    system: SYSTEM,
    messages: [{ role: "user", content: `Analyze the market exposure of this policy.\n\n${policyText}` }],
  });

  if (response.stop_reason === "refusal") throw new Error("This policy could not be analyzed.");
  if (response.stop_reason === "max_tokens") throw new Error("Analysis was cut off.");

  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  const { scenarios, ...parsed } = AnalysisSchema.parse(JSON.parse(text));
  return {
    ...parsed,
    companies: parsed.companies.map((c) => ({ ...c, ticker: c.ticker.toUpperCase() })),
    scenarios: { ifEnacted: scenarios.if_enacted, ifStalled: scenarios.if_stalled, watchFor: scenarios.watch_for },
    method: "claude",
  };
}

/**
 * Keeps only what can be checked: tickers must return market data, and quotes
 * must appear in the official text. Unverifiable quotes are dropped, not shown.
 */
async function verify(analysis: Analysis, official: string | null): Promise<Analysis> {
  const haystack = official ? normalizeForMatch(official) : "";
  const checked = await Promise.all(
    analysis.companies.map(async (c) => {
      const prices = await getPrices(c.ticker, { range: "5d" });
      if (!prices?.points.length) return null;
      const quote = c.evidence?.trim();
      const verified = !!quote && quote.length > 12 && haystack.includes(normalizeForMatch(quote));
      return { ...c, evidence: verified ? quote : undefined };
    }),
  );
  const companies = checked.filter((c): c is NonNullable<typeof c> => !!c);
  return { ...analysis, companies, droppedTickers: analysis.companies.length - companies.length, hadText: !!official };
}

export interface AnalysisResult {
  analysis: Analysis;
  /** Set when Claude was attempted but failed and we fell back. */
  fallbackReason?: string;
}

/** Deduplicated per request so several sections can share one Claude call. */
export const getAnalysis = cache(async function getAnalysis(policy: Policy): Promise<AnalysisResult> {
  const curated = HISTORICAL_BY_ID.get(policy.id);
  if (curated) return { analysis: curated.analysis };

  const official = await getPolicyText(policy);
  try {
    const raw = await analyzeWithClaude(describe(policy, official));
    return { analysis: await verify(raw, official) };
  } catch (err) {
    let reason = "AI analysis is unavailable right now.";
    if (err instanceof Anthropic.AuthenticationError) {
      reason = "AI analysis is unavailable right now.";
    } else if (err instanceof Anthropic.RateLimitError) {
      reason = "AI analysis is busy right now.";
    } else if (err instanceof Anthropic.APIError) {
      reason = "AI analysis hit an error.";
    } else if (err instanceof Error && /authentication|api key|credentials/i.test(err.message)) {
      reason = "AI analysis is unavailable right now.";
    } else if (err instanceof Error) {
      reason = err.message;
    }
    return { analysis: keywordAnalysis(`${policy.title} ${policy.summary ?? ""} ${policy.policyArea ?? ""}`), fallbackReason: reason };
  }
});
