import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { smoothedMean } from "./analogMath";
import { redis } from "./diskCache";
import type { ProjectionSet } from "./projection";
import type { Policy } from "./types";

// Forward track record: every projection shown for a pending policy is logged
// once per policy, company and day, with what is needed to grade it later
// (price, volatility, probability, the applied effect). Nothing is rewritten
// after the fact. Stored in Redis when configured (Vercel), else a local JSONL file.

const DIR = path.join(process.env.POLICYPULSE_CACHE_DIR ?? path.join(process.cwd(), ".cache"), "track");
const FILE = path.join(DIR, "projections.jsonl");
const HORIZONS = [21, 63, 126];
// The analysis cache is shared with local development, but only the live site's projections count toward the record.
const NS = process.env.VERCEL_ENV === "production" ? "track" : "track-dev";
const LIST = `${NS}:projections`;
const SEEN = `${NS}:seen`;

export interface TrackEntry {
  recorded: string; // YYYY-MM-DD, the last close used
  policyId: string;
  title: string;
  ticker: string;
  direction: string;
  price: number;
  /** Daily log-return volatility. */
  sigma: number;
  /** Chance the policy takes effect, when pending. */
  probability?: number;
  probabilitySource?: string;
  /** Expected log return if it takes effect / if it fails, at 21, 63 and 126 trading days. */
  ifEffect: number[];
  ifFails: number[];
  basis: "odds" | "precedents" | "none";
}

let seen: Promise<Set<string>> | null = null;
const keyOf = (e: Pick<TrackEntry, "recorded" | "policyId" | "ticker">) => `${e.recorded}|${e.policyId}|${e.ticker}`;

async function loadSeen() {
  try {
    const text = await readFile(FILE, "utf8");
    return new Set(
      text
        .split("\n")
        .filter(Boolean)
        .map((l) => keyOf(JSON.parse(l) as TrackEntry)),
    );
  } catch {
    return new Set<string>();
  }
}

/** Log today's projection for each company. Never throws; never blocks the page. */
export async function recordProjection(policy: Policy, set: ProjectionSet | null) {
  if (!set || set.phase !== "pending" || policy.historical) return;
  try {
    seen ??= redis() ? Promise.resolve(new Set<string>()) : loadSeen();
    const known = await seen;
    const lines: string[] = [];
    for (const input of set.inputs) {
      const last = input.history.at(-1);
      if (!last) continue;
      const odds = input.odds && Math.abs(input.odds.t) >= 2 && set.probability !== undefined ? input.odds : null;
      const smooth = smoothedMean(input.analogs.map((a) => a.path));
      const at = (k: number) => smooth[Math.min(k, smooth.length - 1)];
      const tilt = (t: number) => (smooth.length ? set.analogWeight * (at(set.analogOffset + t) - at(set.analogOffset)) : 0);
      const p = set.probability ?? 0.5;
      const entry: TrackEntry = {
        recorded: last.date,
        policyId: policy.id,
        title: policy.title,
        ticker: input.ticker,
        direction: input.direction,
        price: last.close,
        sigma: input.sigma,
        probability: set.probability,
        probabilitySource: set.probabilitySource?.kind,
        ifEffect: HORIZONS.map((t) => (odds ? odds.slope * (1 - p) : tilt(t))),
        ifFails: HORIZONS.map(() => (odds ? -odds.slope * p : 0)),
        basis: odds ? "odds" : input.analogBasis === "industry" ? "precedents" : "none",
      };
      const k = keyOf(entry);
      if (known.has(k)) continue;
      known.add(k);
      const r = redis();
      // SADD returns 1 only the first time, so concurrent servers never log twice.
      if (r && !(await r.sadd(SEEN, k))) continue;
      lines.push(JSON.stringify(entry));
    }
    if (!lines.length) return;
    const r = redis();
    if (r) {
      await r.rpush(LIST, ...lines);
      return;
    }
    await mkdir(DIR, { recursive: true });
    await appendFile(FILE, lines.join("\n") + "\n");
  } catch {
    // Recording is best-effort.
  }
}

/** Summary for the Method page. */
export async function trackSummary() {
  try {
    const r = redis();
    const raw = r ? (await r.lrange<TrackEntry | string>(LIST, 0, -1)) : (await readFile(FILE, "utf8")).split("\n").filter(Boolean);
    // Upstash returns parsed JSON; files give strings.
    const entries = raw.map((l) => (typeof l === "string" ? (JSON.parse(l) as TrackEntry) : l));
    const dates = entries.map((e) => e.recorded).sort();
    return {
      entries: entries.length,
      policies: new Set(entries.map((e) => e.policyId)).size,
      companies: new Set(entries.map((e) => e.ticker)).size,
      first: dates[0],
    };
  } catch {
    return { entries: 0, policies: 0, companies: 0, first: undefined };
  }
}
