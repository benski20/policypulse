/*
 * Builds the automated precedent library: how stocks moved, relative to the
 * S&P 500, around past federal laws. The app uses these paths as analogs for
 * projections, alongside the hand-curated case studies.
 *
 * Stages (run from app/ with `npx jiti scripts/precedents.ts <stage>`):
 *   screen    free + about $0.01: lists public laws (113th–118th Congress) from
 *             Congress.gov, drops ceremonial ones by rule, then Claude Haiku
 *             screens titles for laws likely to move specific listed stocks.
 *   fetch     free: CRS summaries for the screened laws.
 *   estimate  free: token and dollar estimate for the analysis batch.
 *   submit    PAID: sends one Message Batch (50% off list price). Requires
 *             --yes. Optional --model sonnet for the cheaper model.
 *   run       PAID: same analysis on the regular API (no batch discount), a
 *             few requests at a time, resumable, with a hard spend cap.
 *             Requires --yes. Use when the Batch API isn't available.
 *   backtest  free: leave-one-out test of the method on the library, written
 *             to data/backtest.json for the Method page.
 *   simulate  free: backtests the Monte Carlo ranges (real-return bootstrap)
 *             against the bell-curve ranges; adds the result to backtest.json.
 *   reaction  free: tests whether a stock's move around a bill's first chamber
 *             passage predicts its later move; adds the result to backtest.json.
 *   swings    free: tests whether stocks move more than usual around a first
 *             chamber passage and signing; adds the result to backtest.json.
 *   collect   free: downloads batch results (or uses run's results), checks every ticker traded at
 *             the time, measures beta-adjusted paths, writes
 *             data/precedents.json.
 *
 * Every stage writes to data/precedents/ so it can resume without repeating
 * paid work.
 */
import Anthropic from "@anthropic-ai/sdk";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ANALOG_DAYS, ANALOG_LEAD, excessPath, rankAnalogs, smoothedMean } from "../src/lib/analogMath";
import { INDUSTRIES } from "../src/lib/industries";
import { estimateBeta } from "../src/lib/quant";
import { simulate, seedFrom, type NoiseMode } from "../src/lib/simulate";
import type { PricePoint } from "../src/lib/types";

const ROOT = process.cwd();
const WORK = path.join(ROOT, "data/precedents");
const OUT = path.join(ROOT, "data/precedents.json");
mkdirSync(WORK, { recursive: true });

// Keys come from .env.local; never print them.
for (const line of existsSync(".env.local") ? readFileSync(".env.local", "utf8").split("\n") : []) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}

const CONGRESSES = [113, 114, 115, 116, 117, 118];
const PRICES = {
  haiku: { in: 0.1, out: 0.5 },
  opus: { in: 4, out: 20 },
  sonnet: { in: 2, out: 10 },
} as const;
const MODELS = { opus: "claude-opus-5-5", sonnet: "claude-sonnet-5-5" } as const;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const read = <T>(f: string): T => JSON.parse(readFileSync(path.join(WORK, f), "utf8")) as T;
const write = (f: string, v: unknown) => writeFileSync(path.join(WORK, f), JSON.stringify(v, null, 1));
const usd = (n: number) => `$${n.toFixed(n < 1 ? 3 : 2)}`;

interface Law {
  id: string; // "117-hr-4346"
  congress: number;
  type: string; // "hr", "s", "hjres"
  number: string;
  identifier: string; // "H.R. 4346 (117th)"
  law: string; // "117-167"
  title: string;
  signed: string; // YYYY-MM-DD
  industries?: string[];
  summary?: string;
}

async function congress<T>(pathname: string, params: Record<string, string> = {}): Promise<T> {
  const key = process.env.CONGRESS_API_KEY;
  if (!key) throw new Error("CONGRESS_API_KEY missing from .env.local");
  const url = new URL(`https://api.congress.gov/v3${pathname}`);
  for (const [k, v] of Object.entries({ format: "json", ...params })) url.searchParams.set(k, v);
  url.searchParams.set("api_key", key);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (res.ok) return (await res.json()) as T;
    if (attempt >= 2 || (res.status !== 429 && res.status < 500)) throw new Error(`Congress.gov ${res.status} for ${pathname}`);
    await sleep(2000 * (attempt + 1));
  }
}

const TYPE_LABEL: Record<string, string> = { HR: "H.R.", S: "S.", HJRES: "H.J.Res.", SJRES: "S.J.Res." };
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 111 ? "st" : n % 10 === 2 && n !== 112 ? "nd" : n % 10 === 3 && n !== 113 ? "rd" : "th"}`;

// Laws that cannot plausibly move a stock: namings, memorials, land swaps.
const CEREMONIAL =
  /post office|postal (facility|service facility)|\bdesignat|\bto (re)?name\b|commemorat|\bmemorial\b|gold medal|\bcoins?\b|recognition act|\bhonou?r|conveyance|\bconvey\b|land (exchange|transfer)|wilderness|national (park|monument|historic|heritage|scenic|memorial)|heritage area|\btrails?\b|tribe|tribal|reservation|courthouse|federal building|clinic|\bmuseum\b|\bholiday\b|anniversary|awareness|smithsonian|\bboundary\b/i;

/* ---------------- screen ---------------- */

async function screen() {
  const all: Law[] = [];
  for (const c of CONGRESSES) {
    for (let offset = 0; ; offset += 250) {
      const data = await congress<{
        bills: { congress: number; type: string; number: string; title: string; laws?: { number: string; type: string }[]; latestAction?: { actionDate: string } }[];
        pagination?: { count: number };
      }>(`/law/${c}/pub`, { limit: "250", offset: String(offset) });
      for (const b of data.bills ?? []) {
        all.push({
          id: `${b.congress}-${b.type.toLowerCase()}-${b.number}`,
          congress: b.congress,
          type: b.type.toLowerCase(),
          number: b.number,
          identifier: `${TYPE_LABEL[b.type] ?? b.type} ${b.number} (${ordinal(b.congress)})`,
          law: b.laws?.[0]?.number ?? "",
          title: b.title,
          signed: b.latestAction?.actionDate ?? "",
        });
      }
      if ((data.bills ?? []).length < 250) break;
      await sleep(300);
    }
  }
  const kept = all.filter((l) => l.signed && !CEREMONIAL.test(l.title));
  console.log(`Public laws: ${all.length}. After dropping ceremonial titles: ${kept.length}.`);

  // Haiku title screen, in chunks so each response stays short.
  const client = new Anthropic();
  const ids = INDUSTRIES.map((i) => i.id).join(", ");
  let tokensIn = 0;
  let tokensOut = 0;
  const picked = new Map<string, string[]>();
  for (let i = 0; i < kept.length; i += 200) {
    const chunk = kept.slice(i, i + 200);
    const res = await client.messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 4000,
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["laws"],
            properties: {
              laws: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["id", "industries"],
                  properties: { id: { type: "string" }, industries: { type: "array", items: { type: "string" } } },
                },
              },
            },
          },
        },
      },
      system: `You screen enacted US federal laws for an equity research tool. Return only laws whose enactment plausibly had a material, identifiable effect on specific publicly traded US companies or sectors (tax changes, subsidies, tariffs and trade, financial regulation, drug pricing, energy, defense procurement, telecom, agriculture, large appropriations aimed at an industry). Skip routine reauthorizations, technical corrections, small programs, and laws with no market relevance. For each law, list the most affected industries using only these ids: ${ids}.`,
      messages: [{ role: "user", content: chunk.map((l) => `${l.id}: ${l.title}`).join("\n") }],
    });
    tokensIn += res.usage.input_tokens;
    tokensOut += res.usage.output_tokens;
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    try {
      for (const l of (JSON.parse(text) as { laws: { id: string; industries: string[] }[] }).laws) picked.set(l.id, l.industries);
    } catch {
      console.warn(`Chunk ${i / 200 + 1}: could not parse (${res.stop_reason}); skipped.`);
    }
  }
  const valid = new Set(INDUSTRIES.map((i) => i.id));
  const candidates = kept
    .filter((l) => picked.has(l.id))
    .map((l) => ({ ...l, industries: (picked.get(l.id) ?? []).filter((x) => valid.has(x)) }))
    .filter((l) => l.industries.length);
  write("candidates.json", candidates);
  const cost = (tokensIn * PRICES.haiku.in + tokensOut * PRICES.haiku.out) / 1e6;
  console.log(`Haiku screen kept ${candidates.length} laws. Tokens ${tokensIn} in / ${tokensOut} out = ${usd(cost)}.`);
  const byIndustry = new Map<string, number>();
  for (const l of candidates) for (const x of l.industries) byIndustry.set(x, (byIndustry.get(x) ?? 0) + 1);
  console.log("By industry:", Object.fromEntries([...byIndustry].sort((a, b) => b[1] - a[1])));
}

/* ---------------- fetch ---------------- */

async function fetchSummaries() {
  const laws = existsSync(path.join(WORK, "details.json")) ? read<Law[]>("details.json") : read<Law[]>("candidates.json");
  let n = 0;
  for (const l of laws) {
    if (l.summary !== undefined) continue;
    try {
      const data = await congress<{ summaries?: { text: string; updateDate: string }[] }>(`/bill/${l.congress}/${l.type}/${l.number}/summaries`);
      const latest = (data.summaries ?? []).sort((a, b) => a.updateDate.localeCompare(b.updateDate)).at(-1);
      l.summary = (latest?.text ?? "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    } catch (e) {
      console.warn(`${l.id}: ${(e as Error).message}`);
    }
    if (++n % 25 === 0) {
      write("details.json", laws);
      console.log(`${n} summaries…`);
    }
    await sleep(250);
  }
  write("details.json", laws);
  console.log(`Summaries saved for ${laws.filter((l) => l.summary).length} of ${laws.length} laws.`);
}

/* ---------------- analysis batch ---------------- */

const SUMMARY_CHARS = 6000;

const ANALYSIS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["material", "companies"],
  properties: {
    material: { type: "boolean", description: "False if the law had no meaningful effect on any listed company." },
    companies: {
      type: "array",
      description: "Up to 6 US-listed companies most directly affected, as they traded on the signing date.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["ticker", "name", "direction", "exposure", "why"],
        properties: {
          ticker: { type: "string", description: "Ticker as it traded on the signing date." },
          name: { type: "string" },
          direction: { type: "string", enum: ["positive", "negative"] },
          exposure: { type: "string", enum: ["high", "medium"] },
          why: { type: "string", description: "One sentence." },
        },
      },
    },
  },
};

function requestFor(l: Law, model: keyof typeof MODELS) {
  return {
    custom_id: l.id.replace(/[^a-zA-Z0-9_-]/g, "_"),
    params: {
      model: MODELS[model],
      max_tokens: 3000,
      thinking: { type: "adaptive" as const },
      output_config: { effort: "low" as const, format: { type: "json_schema" as const, schema: ANALYSIS_SCHEMA } },
      system:
        "You identify which publicly traded US companies were most directly affected by an enacted federal law, for a study of how stocks reacted. Judge from the law's content, not from how the stocks later moved. Use only tickers that were listed on the signing date, and only companies with direct exposure (revenue, costs, subsidies, regulation). Omit 'mixed' cases. If the law had no material effect on listed companies, set material to false and return an empty list.",
      messages: [
        {
          role: "user" as const,
          content: `LAW: ${l.title}\n${l.identifier}, Public Law ${l.law}, signed ${l.signed}\n\nCRS SUMMARY:\n${(l.summary || "(none)").slice(0, SUMMARY_CHARS)}`,
        },
      ],
    },
  };
}

function estimate(model: keyof typeof MODELS = "opus") {
  const laws = read<Law[]>("details.json").filter((l) => l.summary !== undefined);
  // ~4 characters per token for English; system prompt, schema and framing add ~600.
  const inTok = laws.reduce((s, l) => s + 600 + Math.ceil((l.title.length + Math.min(SUMMARY_CHARS, l.summary?.length ?? 0) + 80) / 4), 0);
  const outLow = laws.length * 500;
  const outHigh = laws.length * 1500; // thinking plus up to 6 companies
  const p = PRICES[model];
  const lo = ((inTok * p.in + outLow * p.out) / 1e6) * 0.5;
  const hi = ((inTok * p.in + outHigh * p.out) / 1e6) * 0.5;
  console.log(`${laws.length} laws, ~${inTok.toLocaleString()} input tokens, ~${outLow.toLocaleString()}–${outHigh.toLocaleString()} output tokens.`);
  console.log(`${MODELS[model]} via Batch API (50% off): about ${usd(lo)}–${usd(hi)}. Hard ceiling if every response hit max_tokens: ${usd(((inTok * p.in + laws.length * 3000 * p.out) / 1e6) * 0.5)}.`);
  return { lo, hi };
}

async function submit(model: keyof typeof MODELS) {
  if (!process.argv.includes("--yes")) {
    estimate(model);
    console.log("Not submitted. Re-run with --yes to send the batch.");
    return;
  }
  if (existsSync(path.join(WORK, "batch.json"))) {
    console.log("A batch was already submitted (data/precedents/batch.json). Run collect, or delete that file to resubmit.");
    return;
  }
  const laws = read<Law[]>("details.json").filter((l) => l.summary !== undefined);
  const client = new Anthropic();
  const batch = await client.messages.batches.create({ requests: laws.map((l) => requestFor(l, model)) });
  write("batch.json", { id: batch.id, model: MODELS[model], submitted: new Date().toISOString(), count: laws.length });
  console.log(`Submitted batch ${batch.id} with ${laws.length} requests. Results usually arrive within an hour; then run collect.`);
}

const SPEND_CAP = 3.5; // dollars; run stops before exceeding this

async function runDirect(model: keyof typeof MODELS) {
  if (!process.argv.includes("--yes")) {
    const { lo, hi } = estimate(model);
    console.log(`Regular API (no discount): about ${usd(lo * 2)}–${usd(hi * 2)}. Not started. Re-run with --yes.`);
    return;
  }
  const laws = read<Law[]>("details.json").filter((l) => l.summary !== undefined);
  const resultsFile = path.join(WORK, "results.json");
  const results: Record<string, unknown> = existsSync(resultsFile) ? read("results.json") : {};
  const state = existsSync(path.join(WORK, "run.json")) ? read<{ model: string; spent: number }>("run.json") : { model: MODELS[model], spent: 0 };
  if (state.model !== MODELS[model]) throw new Error(`Earlier run used ${state.model}; finish with the same model or clear run.json and results.json.`);
  const todo = laws.filter((l) => !(requestFor(l, model).custom_id in results));
  console.log(`${todo.length} of ${laws.length} laws left. Spent so far ${usd(state.spent)}.`);
  const client = new Anthropic();
  const p = PRICES[model];
  let i = 0;
  let stop = false;
  const worker = async () => {
    while (!stop && i < todo.length) {
      const req = requestFor(todo[i++], model);
      try {
        const msg = await client.messages.create(req.params);
        state.spent += (msg.usage.input_tokens * p.in + msg.usage.output_tokens * p.out) / 1e6;
        const text = msg.content.flatMap((c) => (c.type === "text" ? [c.text] : [])).join("");
        results[req.custom_id] = msg.stop_reason === "end_turn" ? JSON.parse(text) : { material: false, companies: [] };
      } catch (e) {
        console.warn(`${req.custom_id}: ${(e as Error).message.slice(0, 120)}`);
      }
      write("results.json", results);
      write("run.json", state);
      const done = Object.keys(results).length;
      if (done % 10 === 0) console.log(`${done}/${laws.length} done, ${usd(state.spent)} spent`);
      // Average cost so far, projected one request ahead, must stay under the cap.
      if (state.spent + state.spent / Math.max(1, done) * 4 > SPEND_CAP) {
        stop = true;
        console.log(`Stopping at ${usd(state.spent)} to stay under the ${usd(SPEND_CAP)} cap.`);
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  console.log(`Finished: ${Object.keys(results).length}/${laws.length} analyzed, ${usd(state.spent)} spent in total.`);
}

/* ---------------- collect ---------------- */

const priceCacheDir = path.join(ROOT, ".cache/yahoo-script");
mkdirSync(priceCacheDir, { recursive: true });

async function prices(ticker: string, from: string, to: string): Promise<PricePoint[]> {
  const file = path.join(priceCacheDir, createHash("sha256").update(`${ticker}|${from}|${to}`).digest("hex").slice(0, 24) + ".json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as PricePoint[];
  const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}`);
  url.searchParams.set("interval", "1d");
  url.searchParams.set("period1", String(Math.floor(Date.parse(from) / 1000)));
  url.searchParams.set("period2", String(Math.floor(Date.parse(to) / 1000)));
  let points: PricePoint[] = [];
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 PolicyPulse" }, signal: AbortSignal.timeout(15_000) });
    if (res.ok) {
      const data = (await res.json()) as { chart: { result?: { timestamp?: number[]; indicators: { adjclose?: { adjclose: (number | null)[] }[]; quote: { close: (number | null)[] }[] } }[] } };
      const r = data.chart.result?.[0];
      // Adjusted closes, so dividends and splits don't look like policy effects.
      const closes = r?.indicators.adjclose?.[0]?.adjclose ?? r?.indicators.quote[0]?.close ?? [];
      points = (r?.timestamp ?? [])
        .map((t, i) => ({ date: new Date(t * 1000).toISOString().slice(0, 10), close: closes[i] }))
        .filter((p): p is PricePoint => typeof p.close === "number");
    }
  } catch {
    // treat as no data
  }
  writeFileSync(file, JSON.stringify(points));
  await sleep(150);
  return points;
}

const shift = (date: string, days: number) => {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/**
 * The actual signing date, from the "Became Public Law" / "Signed by President" action.
 * The law list's latest-action date can be a later step (CARES Act: July instead of March 2020).
 */
async function signingDates(laws: Law[]) {
  const file = "signed.json";
  const saved: Record<string, string> = existsSync(path.join(WORK, file)) ? read(file) : {};
  for (const l of laws) {
    const key = `lib-${l.id}`;
    if (key in saved) continue;
    try {
      const data = await congress<{ actions?: { actionDate: string; text: string }[] }>(`/bill/${l.congress}/${l.type}/${l.number}/actions`, { limit: "250" });
      const became = (data.actions ?? []).filter((a) => /^Became Public Law|^Signed by President/.test(a.text)).map((a) => a.actionDate).sort()[0];
      if (became) saved[key] = became;
    } catch (e) {
      console.warn(`${l.id}: ${(e as Error).message}`);
    }
    await sleep(250);
  }
  write(file, saved);
  return saved;
}

async function collect() {
  const laws = new Map(read<Law[]>("details.json").map((l) => [l.id.replace(/[^a-zA-Z0-9_-]/g, "_"), l]));
  let raw: Record<string, unknown> = {};
  let meta: { model: string };
  if (existsSync(path.join(WORK, "batch.json"))) {
    const batch = read<{ id: string; model: string }>("batch.json");
    meta = batch;
    const client = new Anthropic();
    const b = await client.messages.batches.retrieve(batch.id);
    if (b.processing_status !== "ended") {
      console.log(`Batch ${batch.id} is ${b.processing_status}: ${JSON.stringify(b.request_counts)}. Try again later.`);
      return;
    }
    let tokensIn = 0;
    let tokensOut = 0;
    for await (const r of await client.messages.batches.results(batch.id)) {
      if (r.result.type !== "succeeded") continue;
      const msg = r.result.message;
      tokensIn += msg.usage.input_tokens;
      tokensOut += msg.usage.output_tokens;
      const text = msg.content.flatMap((c) => (c.type === "text" ? [c.text] : [])).join("");
      try {
        raw[r.custom_id] = JSON.parse(text);
      } catch {
        // unparseable; skip
      }
    }
    write("results.json", raw);
    const p = batch.model.includes("sonnet") ? PRICES.sonnet : PRICES.opus;
    console.log(`Results: ${Object.keys(raw).length}. Actual cost ${usd(((tokensIn * p.in + tokensOut * p.out) / 1e6) * 0.5)} (${tokensIn} in / ${tokensOut} out).`);
  } else if (existsSync(path.join(WORK, "run.json"))) {
    meta = read<{ model: string }>("run.json");
    raw = read<Record<string, unknown>>("results.json");
  } else {
    console.log("Nothing to collect: run submit or run first.");
    return;
  }

  // Anchor on the real signing date (free Congress.gov lookups, cached).
  const used = Object.keys(raw).flatMap((cid) => (laws.has(cid) && (raw[cid] as { material?: boolean }).material ? [laws.get(cid)!] : []));
  const actual = await signingDates(used);
  let fixed = 0;
  for (const l of used) {
    const d = actual[`lib-${l.id}`];
    if (d && d !== l.signed) {
      l.signed = d;
      fixed++;
    }
  }
  if (fixed) console.log(`Corrected ${fixed} signing dates from the law's actions.`);

  const cases: unknown[] = [];
  const paths: unknown[] = [];
  let dropped = 0;
  for (const [cid, value] of Object.entries(raw)) {
    const law = laws.get(cid);
    const a = value as { material: boolean; companies: { ticker: string; name: string; direction: "positive" | "negative"; exposure: string; why: string }[] };
    if (!law || !a.material || !a.companies.length) continue;
    // Need ~14 months before signing for beta, ~8 months after for the path.
    const from = shift(law.signed, -420);
    const to = shift(law.signed, 240);
    const bench = await prices("SPY", from, to);
    if (bench.length < 200) continue;
    const kept = [];
    for (const c of a.companies.slice(0, 6)) {
      const ticker = c.ticker.toUpperCase().replace(/\./g, "-");
      const pts = await prices(ticker, from, to);
      // Must have traded through the window; otherwise the ticker was wrong or has since been reused.
      const path = pts.length > 200 ? excessPath(pts, bench, law.signed) : [];
      if (path.length < ANALOG_DAYS * 0.8) {
        dropped++;
        continue;
      }
      kept.push({ ...c, ticker });
      paths.push({
        ...vols(pts, bench, law.signed),
        ticker,
        caseId: `lib-${law.id}`,
        caseTitle: law.title,
        direction: c.direction,
        industries: law.industries,
        path: path.map((x) => Math.round(x * 1e4) / 1e4),
      });
    }
    if (kept.length) cases.push({ id: `lib-${law.id}`, title: law.title, identifier: law.identifier, law: law.law, signed: law.signed, industries: law.industries, companies: kept });
  }
  writeFileSync(OUT, JSON.stringify({ generated: new Date().toISOString().slice(0, 10), model: meta.model, cases, paths }));
  console.log(`Wrote ${cases.length} laws and ${paths.length} company paths to data/precedents.json (${dropped} tickers dropped for missing price history).`);
}

/** Daily volatility (total and market-adjusted) over the year before the path starts. */
function vols(pts: PricePoint[], bench: PricePoint[], signed: string) {
  const b = new Map(bench.map((p) => [p.date, p.close]));
  const e = pts.findIndex((p) => p.date >= signed);
  const start = Math.max(0, e - ANALOG_LEAD);
  const rs: number[] = [];
  const rb: number[] = [];
  for (let k = Math.max(1, start - 250); k <= start; k++) {
    const b1 = b.get(pts[k].date);
    const b0 = b.get(pts[k - 1].date);
    if (!b1 || !b0) continue;
    rs.push(Math.log(pts[k].close / pts[k - 1].close));
    rb.push(Math.log(b1 / b0));
  }
  const mean = (x: number[]) => x.reduce((a, v) => a + v, 0) / x.length;
  const sd = (x: number[]) => {
    const m = mean(x);
    return Math.sqrt(x.reduce((a, v) => a + (v - m) ** 2, 0) / Math.max(1, x.length - 1));
  };
  const ms = mean(rs);
  const mb = mean(rb);
  const beta = rb.reduce((a, v, i) => a + (v - mb) * (rs[i] - ms), 0) / rb.reduce((a, v) => a + (v - mb) ** 2, 0);
  const round = (x: number) => Math.round(x * 1e5) / 1e5;
  return { sigma: round(sd(rs)), sigmaAb: round(sd(rs.map((r, i) => r - beta * rb[i]))) };
}

/* ---------------- backtest ---------------- */

const HORIZONS = [
  { label: "1 month", days: 21 },
  { label: "3 months", days: 63 },
  { label: "6 months", days: 126 },
];

function backtest() {
  type P = { ticker: string; caseId: string; direction: "positive" | "negative"; industries: string[]; path: number[]; sigma?: number };
  const lib = JSON.parse(readFileSync(OUT, "utf8")) as { cases: { id: string; signed: string }[]; paths: P[] };
  const at = (path: number[], k: number) => path[Math.min(k, path.length - 1)];
  const mean = (x: number[]) => x.reduce((a, v) => a + v, 0) / Math.max(1, x.length);
  const tstat = (x: number[]) => {
    const m = mean(x);
    const sd = Math.sqrt(x.reduce((a, v) => a + (v - m) ** 2, 0) / Math.max(1, x.length - 1));
    return x.length > 1 && sd ? m / (sd / Math.sqrt(x.length)) : 0;
  };

  // Leave-one-law-out: each company's projection uses only other laws, picked
  // exactly as the app picks them. Measured from one month before signing.
  const tiltCurves = lib.paths.map((p) => {
    const analogs = rankAnalogs(lib.paths, p, { id: p.caseId, industries: p.industries });
    return analogs.length ? smoothedMean(analogs.map((a) => a.path)) : null;
  });

  let num = 0;
  let den = 0;
  const raw = HORIZONS.map(({ label, days }) => {
    const byLaw: Record<"positive" | "negative", Map<string, number[]>> = { positive: new Map(), negative: new Map() };
    let hits = 0;
    let n = 0;
    const pairs: { actual: number; tilt: number; sigma?: number }[] = [];
    lib.paths.forEach((p, i) => {
      if (p.path.length <= days) return;
      const actual = at(p.path, days) - p.path[0];
      n++;
      if ((p.direction === "positive") === actual > 0) hits++;
      const m = byLaw[p.direction];
      m.set(p.caseId, [...(m.get(p.caseId) ?? []), actual]);
      const c = tiltCurves[i];
      if (c) {
        const tilt = at(c, days) - c[0];
        pairs.push({ actual, tilt, sigma: p.sigma });
        num += actual * tilt;
        den += tilt * tilt;
      }
    });
    const dir = (d: "positive" | "negative") => {
      // One number per law, so laws with many companies don't dominate the t-statistic.
      const perLaw = [...byLaw[d].values()].map(mean);
      return { laws: perLaw.length, companies: [...byLaw[d].values()].flat().length, mean: mean(perLaw), t: tstat(perLaw) };
    };
    return { label, days, n, directionHitRate: hits / Math.max(1, n), positive: dir("positive"), negative: dir("negative"), pairs };
  });
  // One weight for the precedent effect across horizons, by least squares, kept within [0, 1].
  const analogWeight = den ? Math.min(1, Math.max(0, num / den)) : 0;

  const horizons = raw.map(({ pairs, ...r }) => {
    const fit = { n: pairs.length, weight: den ? num / den : 0 };
    const maeFull = mean(pairs.map((x) => Math.abs(x.actual - x.tilt)));
    const maeZero = mean(pairs.map((x) => Math.abs(x.actual)));
    // The app's 80% range: ±1.2816 × the stock's own daily volatility × √days around the weighted effect.
    const banded = pairs.filter((x) => x.sigma);
    const covered = banded.filter((x) => Math.abs(x.actual - analogWeight * x.tilt) <= 1.2816 * x.sigma! * Math.sqrt(r.days)).length;
    return { ...r, analog: { n: fit.n, maeFull, maeZero, closerShare: mean(pairs.map((x) => (Math.abs(x.actual - x.tilt) < Math.abs(x.actual) ? 1 : 0))) }, band80: { n: banded.length, coverage: covered / Math.max(1, banded.length) } };
  });

  const signed = lib.cases.map((c) => c.signed).sort();
  const out = { generated: new Date().toISOString().slice(0, 10), laws: lib.cases.length, companies: lib.paths.length, from: signed[0], to: signed.at(-1), analogWeight, horizons };
  writeFileSync(path.join(ROOT, "data/backtest.json"), JSON.stringify(out, null, 1));
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  console.log(`${out.laws} laws, ${out.companies} company paths, ${out.from} to ${out.to}. Fitted precedent weight: ${analogWeight.toFixed(2)}.`);
  for (const h of horizons) {
    console.log(
      `${h.label}: direction right ${pct(h.directionHitRate)} of ${h.n}; per-law mean positive ${pct(h.positive.mean)} (t ${h.positive.t.toFixed(1)}, ${h.positive.laws} laws), negative ${pct(h.negative.mean)} (t ${h.negative.t.toFixed(1)}, ${h.negative.laws} laws); error with full precedent effect ${pct(h.analog.maeFull)} vs none ${pct(h.analog.maeZero)}; 80% range held ${pct(h.band80.coverage)}`,
    );
  }
}

/* ---------------- simulation backtest ---------------- */

async function backtestSimulation() {
  type P = { ticker: string; caseId: string; direction: "positive" | "negative"; industries: string[]; path: number[] };
  const lib = JSON.parse(readFileSync(OUT, "utf8")) as { cases: { id: string; signed: string }[]; paths: P[] };
  const btFile = path.join(ROOT, "data/backtest.json");
  const bt = JSON.parse(readFileSync(btFile, "utf8")) as Record<string, unknown> & { analogWeight: number };
  const signed = new Map(lib.cases.map((c) => [c.id, c.signed]));
  const H = [21, 63, 126];
  const QS = [0.1, 0.25, 0.5, 0.75, 0.9] as const;
  const KEYS = ["p10", "p25", "p50", "p75", "p90"] as const;
  const modes: NoiseMode[] = ["normal", "bootstrap", "studentT", "ewma", "bootstrapScaled"];
  type Acc = { n: number; cov80: number; cov50: number; below10: number; above90: number; pinball: number; brierAbove: number; brierDrop: number; predDrop: number; hitDrop: number };
  const blank = (): Acc[] => H.map(() => ({ n: 0, cov80: 0, cov50: 0, below10: 0, above90: 0, pinball: 0, brierAbove: 0, brierDrop: 0, predDrop: 0, hitDrop: 0 }));
  const acc = Object.fromEntries(modes.map((m) => [m, blank()])) as Record<NoiseMode, Acc[]>;
  const at = (xs: number[], k: number) => xs[Math.min(k, xs.length - 1)];
  let used = 0;

  for (const p of lib.paths) {
    const date = signed.get(p.caseId);
    if (!date) continue;
    const pts = await prices(p.ticker, shift(date, -420), shift(date, 240));
    const e = pts.findIndex((x) => x.date >= date);
    const s0 = e - ANALOG_LEAD;
    if (e < 0 || s0 < 200 || s0 + H.at(-1)! >= pts.length) continue;
    // Only what was known at the start: the year of returns before it.
    const returns: number[] = [];
    for (let k = Math.max(1, s0 - 250); k <= s0; k++) returns.push(Math.log(pts[k].close / pts[k - 1].close));
    const logP = pts.map((x) => Math.log(x.close));

    // Leave this law out, exactly as the precedent backtest does.
    const analogs = rankAnalogs(lib.paths, p, { id: p.caseId, industries: p.industries });
    const curve = analogs.length ? smoothedMean(analogs.map((a) => a.path)) : null;
    const effect = (t: number): [number, number] => [curve ? bt.analogWeight * (at(curve, t) - curve[0]) : 0, 0];

    used++;
    for (const mode of modes) {
      const sim = simulate({ returns, horizon: H.at(-1)!, p: 1, effect, mode, paths: 2000, seed: seedFrom(p.caseId + p.ticker) });
      H.forEach((h, j) => {
        const actual = logP[s0 + h] - logP[s0];
        let peak = 0;
        let hit = false;
        for (let k = 1; k <= h; k++) {
          const v = logP[s0 + k] - logP[s0];
          peak = Math.max(peak, v);
          if (v - peak <= Math.log(0.8)) hit = true;
        }
        const d = sim.days[h];
        const a = acc[mode][j];
        a.n++;
        if (actual >= d.p10 && actual <= d.p90) a.cov80++;
        if (actual >= d.p25 && actual <= d.p75) a.cov50++;
        if (actual < d.p10) a.below10++;
        if (actual > d.p90) a.above90++;
        a.pinball += QS.reduce((sum, q, qi) => {
          const diff = actual - d[KEYS[qi]];
          return sum + Math.max(q * diff, (q - 1) * diff);
        }, 0) / QS.length;
        a.brierAbove += (d.above - (actual > 0 ? 1 : 0)) ** 2;
        a.brierDrop += (d.drop - (hit ? 1 : 0)) ** 2;
        a.predDrop += d.drop;
        a.hitDrop += hit ? 1 : 0;
      });
    }
  }

  const summarize = (mode: NoiseMode) =>
    acc[mode].map((a, j) => ({
      days: H[j],
      n: a.n,
      coverage80: a.cov80 / a.n,
      coverage50: a.cov50 / a.n,
      belowLow: a.below10 / a.n,
      aboveHigh: a.above90 / a.n,
      pinball: a.pinball / a.n,
      brierAbove: a.brierAbove / a.n,
      brierDrop: a.brierDrop / a.n,
      predictedDrop: a.predDrop / a.n,
      observedDrop: a.hitDrop / a.n,
    }));
  const LABELS: Record<NoiseMode, string> = {
    normal: "Bell curve (current)",
    bootstrap: "Real daily moves",
    studentT: "Fat tails",
    ewma: "Recent volatility",
    bootstrapScaled: "Real moves, spread corrected",
  };
  const normal = summarize("normal");
  const total = (rows: ReturnType<typeof summarize>, k: "pinball" | "brierDrop") => rows.reduce((t, h) => t + h[k], 0);
  // Rule, fixed before running: calibrated; overall accuracy no worse than the bell curve;
  // 20% fall predictions strictly better. Among passers, the best at falls ships.
  const variants = modes
    .filter((m) => m !== "normal")
    .map((mode) => {
      const rows = summarize(mode);
      const checks = {
        calibrated: rows.every((h) => Math.abs(h.coverage80 - 0.8) <= 0.05 && Math.abs(h.coverage50 - 0.5) <= 0.06),
        accuracyOk: total(rows, "pinball") <= total(normal, "pinball") * 1.005,
        fallsBetter: total(rows, "brierDrop") < total(normal, "brierDrop"),
      };
      return { mode, label: LABELS[mode], scores: rows, checks, passes: checks.calibrated && checks.accuracyOk && checks.fallsBetter };
    });
  const winner = variants.filter((v) => v.passes).sort((x, y) => total(x.scores, "brierDrop") - total(y.scores, "brierDrop"))[0];
  bt.simulation = {
    cases: used,
    rule: "A method replaces the bell curve if its 80% and 50% ranges are within 5 and 6 points of target at every horizon, its quantile loss is no worse, and its 20% fall predictions are strictly better; among methods that pass, the best at predicting falls is used",
    chosen: winner?.mode ?? "normal",
    normal: { label: LABELS.normal, scores: normal },
    variants,
  };
  writeFileSync(btFile, JSON.stringify(bt, null, 1));
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  console.log(`${used} company cases.`);
  for (const [name, rows] of [[LABELS.normal, normal], ...variants.map((v) => [v.label, v.scores] as const)] as const) {
    console.log(`\n${name}: quantile loss ${(total(rows, "pinball") * 100).toFixed(3)}, fall Brier ${total(rows, "brierDrop").toFixed(4)}`);
    for (const r of rows) {
      console.log(`  ${r.days}d: 80% held ${pct(r.coverage80)} (below ${pct(r.belowLow)}, above ${pct(r.aboveHigh)}), 50% held ${pct(r.coverage50)}, 20% fall predicted ${pct(r.predictedDrop)} vs actual ${pct(r.observedDrop)}`);
    }
  }
  for (const v of variants) console.log(`${v.label}: ${v.passes ? "PASSES" : "fails"} ${JSON.stringify(v.checks)}`);
  console.log(`Chosen: ${winner?.label ?? LABELS.normal}`);
}

/* ---------------- reaction backtest ---------------- */

/** First chamber passage for each library law (Congress.gov actions, free, cached on disk). */
async function firstPassages(cases: { id: string }[]) {
  const file = "passages.json";
  const saved: Record<string, string | null> = existsSync(path.join(WORK, file)) ? read(file) : {};
  for (const c of cases) {
    if (c.id in saved) continue;
    const [, congressNo, type, number] = c.id.match(/^lib-(\d+)-([a-z]+)-(\d+)$/) ?? [];
    if (!congressNo) continue;
    try {
      const data = await congress<{ actions?: { actionDate: string; text: string }[] }>(`/bill/${congressNo}/${type}/${number}/actions`, { limit: "250" });
      const dates = (data.actions ?? []).filter((a) => /^Passed\/agreed to in (House|Senate)/.test(a.text)).map((a) => a.actionDate).sort();
      saved[c.id] = dates[0] ?? null;
    } catch (e) {
      console.warn(`${c.id}: ${(e as Error).message}`);
    }
    await sleep(250);
  }
  write(file, saved);
  return saved;
}

async function backtestReaction() {
  type P = { ticker: string; caseId: string; direction: "positive" | "negative" };
  const lib = JSON.parse(readFileSync(OUT, "utf8")) as { cases: { id: string; signed: string }[]; paths: P[] };
  const btFile = path.join(ROOT, "data/backtest.json");
  const bt = JSON.parse(readFileSync(btFile, "utf8")) as Record<string, unknown>;
  const passed = await firstPassages(lib.cases);
  const signed = new Map(lib.cases.map((c) => [c.id, c.signed]));
  const H = [21, 63, 126];
  const PRE = 2;
  const POST = 5;

  type Obs = { law: string; s: number; a: number[]; dir: number };
  const obs: Obs[] = [];
  let skipped = 0;
  const benchCache = new Map<string, PricePoint[]>();
  for (const p of lib.paths) {
    const m = passed[p.caseId];
    const sd = signed.get(p.caseId);
    if (!m || !sd || m >= sd) {
      skipped++;
      continue;
    }
    const from = shift(m, -420);
    const to = shift(sd > shift(m, 200) ? sd : shift(m, 200), 30);
    const key = `${from}|${to}`;
    if (!benchCache.has(key)) benchCache.set(key, await prices("SPY", from, to));
    const bench = benchCache.get(key)!;
    const pts = await prices(p.ticker, from, to);
    const bmap = new Map(bench.map((x) => [x.date, x.close]));
    const e = pts.findIndex((x) => x.date >= m);
    const t0 = e + POST;
    if (e - PRE < 260 || t0 + H.at(-1)! >= pts.length) {
      skipped++;
      continue;
    }
    // Beta from the year ending 10 days before the passage window.
    const beta = estimateBeta(pts, bench, pts[e - PRE].date, 250, 10) ?? 1;
    const ar = (i: number, j: number) => {
      const b0 = bmap.get(pts[i].date);
      const b1 = bmap.get(pts[j].date);
      return b0 && b1 ? Math.log(pts[j].close / pts[i].close) - beta * Math.log(b1 / b0) : NaN;
    };
    const sig = ar(e - PRE, t0);
    const outs = H.map((h) => ar(t0, t0 + h));
    if (![sig, ...outs].every(Number.isFinite)) {
      skipped++;
      continue;
    }
    obs.push({ law: p.caseId, s: sig, a: outs, dir: p.direction === "positive" ? 1 : -1 });
  }

  const laws = [...new Set(obs.map((o) => o.law))];
  const results = H.map((h, j) => {
    // Pooled slope through the origin, with a law-clustered standard error.
    const sxx = obs.reduce((t, o) => t + o.s * o.s, 0);
    const k = obs.reduce((t, o) => t + o.s * o.a[j], 0) / sxx;
    const byLaw = new Map<string, number>();
    for (const o of obs) byLaw.set(o.law, (byLaw.get(o.law) ?? 0) + o.s * (o.a[j] - k * o.s));
    const se = Math.sqrt([...byLaw.values()].reduce((t, v) => t + v * v, 0)) / sxx;
    // Leave one law out: fit on the others, predict this law's companies.
    let errModel = 0;
    let errZero = 0;
    for (const law of laws) {
      const rest = obs.filter((o) => o.law !== law);
      const kk = rest.reduce((t, o) => t + o.s * o.a[j], 0) / rest.reduce((t, o) => t + o.s * o.s, 0);
      for (const o of obs.filter((x) => x.law === law)) {
        errModel += Math.abs(o.a[j] - kk * o.s);
        errZero += Math.abs(o.a[j]);
      }
    }
    // Secondary (not used to ship): does the move after passage go the way the analysis expected?
    const dirMean = obs.reduce((t, o) => t + o.dir * o.a[j], 0) / obs.length;
    return { days: h, n: obs.length, slope: k, t: k / se, maeModel: errModel / obs.length, maeZero: errZero / obs.length, expectedDirectionMean: dirMean };
  });
  const ships = results.every((r) => r.maeModel < r.maeZero) && results.some((r) => r.slope > 0 && r.t >= 2);
  bt.reaction = {
    laws: laws.length,
    companies: obs.length,
    skipped,
    signal: `Market-adjusted move from ${PRE} trading days before to ${POST} after the first chamber passage`,
    rule: "Ships if, with each law held out, it beats no effect at 1, 3 and 6 months, and the slope is positive with t of at least 2 at some horizon",
    ships,
    horizons: results,
  };
  writeFileSync(btFile, JSON.stringify(bt, null, 1));
  console.log(`${obs.length} company cases from ${laws.length} laws (${skipped} skipped: no earlier passage or too little price history).`);
  for (const r of results) {
    console.log(
      `${r.days}d: slope ${r.slope.toFixed(3)} (t ${r.t.toFixed(1)}), error with signal ${(r.maeModel * 100).toFixed(2)}% vs none ${(r.maeZero * 100).toFixed(2)}%, expected-direction mean ${(r.expectedDirectionMean * 100).toFixed(2)}%`,
    );
  }
  console.log(`Ships: ${ships}`);
}

/* ---------------- event-volatility backtest ---------------- */

async function backtestSwings() {
  type P = { ticker: string; caseId: string };
  const lib = JSON.parse(readFileSync(OUT, "utf8")) as { cases: { id: string; signed: string }[]; paths: P[] };
  const btFile = path.join(ROOT, "data/backtest.json");
  const bt = JSON.parse(readFileSync(btFile, "utf8")) as Record<string, unknown>;
  const passed = await firstPassages(lib.cases);
  const signed = new Map(lib.cases.map((c) => [c.id, c.signed]));
  const W = 2; // event window: 2 trading days either side (5 days)

  type Obs = { law: string; ratio: number; z2: number; sum: number; s2: number };
  const events: Record<"passage" | "signing", Obs[]> = { passage: [], signing: [] };
  const benchCache = new Map<string, PricePoint[]>();
  for (const p of lib.paths) {
    const m = passed[p.caseId];
    const sd = signed.get(p.caseId);
    if (!m || !sd || m >= sd) continue;
    // Same window as the reaction test, so prices come from the local cache.
    const from = shift(m, -420);
    const to = shift(sd > shift(m, 200) ? sd : shift(m, 200), 30);
    const key = `${from}|${to}`;
    if (!benchCache.has(key)) benchCache.set(key, await prices("SPY", from, to));
    const bench = benchCache.get(key)!;
    const bmap = new Map(bench.map((x) => [x.date, x.close]));
    const pts = await prices(p.ticker, from, to);
    const e = pts.findIndex((x) => x.date >= m);
    const baseEnd = e - W - 30; // baseline ends 30 trading days before the first event window
    if (baseEnd < 201) continue;
    const beta = estimateBeta(pts, bench, pts[baseEnd].date, 200, 0) ?? 1;
    const ar = (k: number) => {
      const b0 = bmap.get(pts[k - 1]?.date);
      const b1 = bmap.get(pts[k]?.date);
      return b0 && b1 ? Math.log(pts[k].close / pts[k - 1].close) - beta * Math.log(b1 / b0) : NaN;
    };
    const base: number[] = [];
    for (let k = baseEnd - 199; k <= baseEnd; k++) {
      const v = ar(k);
      if (Number.isFinite(v)) base.push(v);
    }
    if (base.length < 150) continue; // about 200 trading days of normal behaviour
    const mu = base.reduce((a, b) => a + b, 0) / base.length;
    const s2 = base.reduce((a, b) => a + (b - mu) ** 2, 0) / (base.length - 1);
    for (const [kind, date] of [["passage", m], ["signing", sd]] as const) {
      const c = pts.findIndex((x) => x.date >= date);
      if (c < 0 || c + W >= pts.length) continue;
      const win: number[] = [];
      for (let k = c - W; k <= c + W; k++) win.push(ar(k));
      if (!win.every(Number.isFinite)) continue;
      const meanSq = win.reduce((a, v) => a + v * v, 0) / win.length;
      events[kind].push({ law: p.caseId, ratio: meanSq / s2, z2: 0, sum: win.reduce((a, b) => a + b, 0), s2 });
    }
  }

  const logN = (x: number, v: number) => -0.5 * Math.log(2 * Math.PI * v) - (x * x) / (2 * v);
  const summary = Object.fromEntries(
    (["passage", "signing"] as const).map((kind) => {
      const obs = events[kind];
      const laws = [...new Set(obs.map((o) => o.law))];
      // One number per law: the average variance ratio of its companies.
      const lawRatio = (law: string) => {
        const xs = obs.filter((o) => o.law === law).map((o) => o.ratio);
        return xs.reduce((a, b) => a + b, 0) / xs.length;
      };
      const perLaw = laws.map(lawRatio);
      const mean = perLaw.reduce((a, b) => a + b, 0) / perLaw.length;
      const sd = Math.sqrt(perLaw.reduce((a, b) => a + (b - mean) ** 2, 0) / (perLaw.length - 1));
      const t = (mean - 1) / (sd / Math.sqrt(perLaw.length));
      const median = [...perLaw].sort((a, b) => a - b)[Math.floor(perLaw.length / 2)];
      // Leave one law out: estimate the multiplier from the others, score this law's 5-day move.
      let gain = 0;
      let covModel = 0;
      let covBase = 0;
      for (const law of laws) {
        const others = laws.filter((l) => l !== law).map(lawRatio);
        const mult = Math.max(1, others.reduce((a, b) => a + b, 0) / others.length);
        for (const o of obs.filter((x) => x.law === law)) {
          const v = 5 * o.s2;
          gain += logN(o.sum, mult * v) - logN(o.sum, v);
          if (Math.abs(o.sum) <= 1.2816 * Math.sqrt(mult * v)) covModel++;
          if (Math.abs(o.sum) <= 1.2816 * Math.sqrt(v)) covBase++;
        }
      }
      return [
        kind,
        {
          laws: laws.length,
          companies: obs.length,
          varianceRatio: mean,
          medianLawRatio: median,
          t,
          logScoreGainPerCase: gain / obs.length,
          coverage80Widened: covModel / obs.length,
          coverage80Normal: covBase / obs.length,
        },
      ];
    }),
  ) as Record<"passage" | "signing", { laws: number; companies: number; varianceRatio: number; medianLawRatio: number; t: number; logScoreGainPerCase: number; coverage80Widened: number; coverage80Normal: number }>;
  const passes = (k: "passage" | "signing") => summary[k].t >= 2 && summary[k].logScoreGainPerCase > 0;
  bt.swings = {
    window: "5 trading days centred on the event; baseline: market-adjusted daily moves over the 200 trading days ending 30 before the first event",
    rule: "Ships for an event type if its law-level extra variance has t of at least 2 and widening by the held-out multiplier improves the log score",
    passage: { ...summary.passage, ships: passes("passage") },
    signing: { ...summary.signing, ships: passes("signing") },
  };
  writeFileSync(btFile, JSON.stringify(bt, null, 1));
  for (const k of ["passage", "signing"] as const) {
    const r = summary[k];
    console.log(
      `${k}: ${r.companies} cases / ${r.laws} laws; variance ${r.varianceRatio.toFixed(2)}x normal (median law ${r.medianLawRatio.toFixed(2)}x, t ${r.t.toFixed(1)}); log-score gain ${r.logScoreGainPerCase.toFixed(3)} per case; 80% range held ${(r.coverage80Normal * 100).toFixed(0)}% normal vs ${(r.coverage80Widened * 100).toFixed(0)}% widened; ships ${passes(k)}`,
    );
  }
}

/* ---------------- main ---------------- */

const stage = process.argv[2];
const model = process.argv.includes("--model") && process.argv[process.argv.indexOf("--model") + 1] === "sonnet" ? "sonnet" : "opus";
const run: Record<string, () => unknown> = {
  screen,
  fetch: fetchSummaries,
  estimate: () => {
    estimate("opus");
    estimate("sonnet");
  },
  submit: () => submit(model),
  run: () => runDirect(model),
  collect,
  backtest,
  simulate: backtestSimulation,
  reaction: backtestReaction,
  swings: backtestSwings,
};
if (!run[stage]) {
  console.log("Usage: npx jiti scripts/precedents.ts <screen|fetch|estimate|submit|run|collect|backtest|simulate|reaction|swings> [--model sonnet] [--yes]");
  process.exit(1);
}
await run[stage]();
