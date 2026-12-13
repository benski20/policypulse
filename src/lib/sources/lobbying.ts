import { cacheLife } from "next/cache";
import { INDUSTRIES } from "../industries";
import type { CompanyExposure, Policy } from "../types";

// Federal lobbying disclosures (Lobbying Disclosure Act filings) from lda.gov.
// Filings list the specific bills lobbied on, so a company paying to lobby on a
// bill is strong, public evidence that it is exposed. Free and keyless; we keep
// to a few requests per bill and cache for a day.

const BASE = "https://lda.gov/api/v1/filings/";
const PAGES_PER_YEAR = 3; // 25 filings per page

const TYPE_LABEL: Record<string, string> = { hr: "H.R.", s: "S.", hjres: "H.J.Res.", sjres: "S.J.Res." };

interface LdaFiling {
  filing_year: number;
  filing_period: string;
  income: string | null;
  expenses: string | null;
  client: { name: string };
  registrant: { name: string };
  lobbying_activities: { description: string | null }[];
}

export interface LobbyingClient {
  name: string;
  filings: number;
  /** Reported amounts on filings that mention the bill; they cover all issues in each filing. */
  reported: number;
  ticker?: string;
}

export interface LobbyingSummary {
  bill: string;
  years: number[];
  /** Total filings that mention the bill, from the API's count. */
  totalFilings: number;
  /** Filings actually read (capped to limit requests). */
  sampled: number;
  clients: LobbyingClient[];
}

/** Bill label and congress for a federal bill policy, if it is one. */
function billRef(policy: Policy): { label: string; congress: number } | null {
  const live = policy.id.match(/^congress-(\d+)-([a-z]+)-(\d+)$/);
  if (live && TYPE_LABEL[live[2]]) return { label: `${TYPE_LABEL[live[2]]} ${live[3]}`, congress: Number(live[1]) };
  const hist = policy.identifier.match(/^((?:H\.R\.|S\.|H\.J\.Res\.|S\.J\.Res\.) \d+) \((\d+)(?:st|nd|rd|th)\)$/);
  if (hist && policy.kind === "bill" && policy.jurisdiction === "Federal") return { label: hist[1], congress: Number(hist[2]) };
  return null;
}

const SUFFIX = /\b(INCORPORATED|INC|CORPORATION|CORP|CO|COMPANY|LLC|LTD|PLC|LP|THE|HOLDINGS?|GROUP|N\.?A|USA|U\.S\.|AMERICA|OF)\b/g;
function normName(s: string) {
  return s
    .toUpperCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/&/g, " AND ")
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(SUFFIX, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchFilings(label: string, year: number) {
  const out: LdaFiling[] = [];
  let count = 0;
  for (let page = 1; page <= PAGES_PER_YEAR; page++) {
    const url = `${BASE}?filing_specific_lobbying_issues=${encodeURIComponent(label)}&filing_year=${year}&page_size=25&page=${page}`;
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) break;
    const data = (await res.json()) as { count: number; next: string | null; results: LdaFiling[] };
    count = data.count;
    out.push(...data.results);
    if (!data.next) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  return { count, filings: out };
}

async function lobbyingForBill(label: string, congress: number): Promise<Omit<LobbyingSummary, "clients"> & { raw: LdaFiling[] }> {
  "use cache";
  cacheLife("days");
  const first = 2 * congress + 1787; // the 119th Congress began in 2025
  const years = [first, first + 1];
  let total = 0;
  const raw: LdaFiling[] = [];
  for (const y of years) {
    const { count, filings } = await fetchFilings(label, y);
    total += count;
    // Bill numbers are reused each Congress and sometimes reused as vehicles;
    // keep only filings whose description names this exact bill.
    const exact = new RegExp(`(^|[^0-9A-Za-z.])${label.replace(/\./g, "\\.?").replace(/ /g, "\\s*")}(?![0-9])`, "i");
    raw.push(...filings.filter((f) => f.lobbying_activities.some((a) => exact.test(a.description ?? ""))));
  }
  return { bill: label, years, totalFilings: total, sampled: raw.length, raw };
}

/** Who lobbied on this bill, with public companies flagged where names match. */
export async function getLobbying(policy: Policy, companies: CompanyExposure[]): Promise<LobbyingSummary | null> {
  const ref = billRef(policy);
  if (!ref) return null;
  let data;
  try {
    data = await lobbyingForBill(ref.label, ref.congress);
  } catch {
    return null;
  }
  const known = new Map<string, string>();
  for (const c of companies) known.set(normName(c.name), c.ticker);
  for (const i of INDUSTRIES) for (const c of i.companies) if (!known.has(normName(c.name))) known.set(normName(c.name), c.ticker);

  const byClient = new Map<string, LobbyingClient>();
  for (const f of data.raw) {
    const name = f.client.name.trim();
    const key = normName(name);
    const entry = byClient.get(key) ?? { name, filings: 0, reported: 0 };
    entry.filings += 1;
    entry.reported += Number(f.income ?? f.expenses ?? 0) || 0;
    if (!entry.ticker) {
      for (const [n, t] of known) {
        if (n.length >= 3 && (key === n || key.startsWith(n + " "))) {
          entry.ticker = t;
          break;
        }
      }
    }
    byClient.set(key, entry);
  }
  const clients = [...byClient.values()].sort((a, b) => b.filings - a.filings || b.reported - a.reported);
  return { bill: data.bill, years: data.years, totalFilings: data.totalFilings, sampled: data.sampled, clients };
}
