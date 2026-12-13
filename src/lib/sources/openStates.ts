import { cacheLife } from "next/cache";
import { diskCachedSWR } from "../diskCache";
import { tagIndustries } from "../industries";
import { inferBillStage } from "../stage";
import type { Milestone, Policy } from "../types";

// State legislation via Open States (https://open.pluralpolicy.com/).
// Optional: active only when OPENSTATES_API_KEY is set.

const BASE = "https://v3.openstates.org";

export function openStatesEnabled() {
  return Boolean(process.env.OPENSTATES_API_KEY);
}

export function trackedStates(): string[] {
  return (process.env.OPENSTATES_JURISDICTIONS || "Pennsylvania,California,Texas,New York")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

interface OsBill {
  id: string; // "ocd-bill/<uuid>"
  identifier: string;
  title: string;
  jurisdiction: { name: string };
  subject?: string[];
  latest_action_date?: string;
  latest_action_description?: string;
  latest_passage_date?: string | null;
  first_action_date?: string;
  openstates_url: string;
  abstracts?: { abstract: string }[];
  sponsorships?: { name: string; primary: boolean }[];
  actions?: { date: string; description: string; classification?: string[] }[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The free tier allows roughly one request per second, so back off on 429.
async function get<T>(path: string, params: [string, string][]): Promise<T> {
  const url = new URL(BASE + path);
  for (const [k, v] of params) url.searchParams.append(k, v);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { "X-API-KEY": process.env.OPENSTATES_API_KEY ?? "" }, signal: AbortSignal.timeout(8000) });
    if (res.status === 429 && attempt < 2) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    if (!res.ok) throw new Error(`Open States ${res.status}`);
    return res.json() as Promise<T>;
  }
}

function toPolicy(b: OsBill): Policy {
  const latest = b.latest_action_description ?? "";
  const summary = b.abstracts?.[0]?.abstract;
  const milestones: Milestone[] = [];
  for (const a of b.actions ?? []) {
    const c = a.classification ?? [];
    let label: string | undefined;
    if (c.includes("introduction")) label = "Introduced";
    else if (c.includes("committee-passage")) label = "Committee approval";
    else if (c.includes("passage")) label = "Passed chamber";
    else if (c.includes("executive-signature")) label = "Governor signs";
    else if (c.includes("became-law")) label = "Became law";
    if (label) milestones.push({ date: a.date.slice(0, 10), label });
  }
  // Detail responses include actions; list responses only carry the latest passage date.
  const passages = b.actions ? milestones.filter((m) => m.label === "Passed chamber").length : b.latest_passage_date ? 1 : 0;
  return {
    id: `os-${b.id.replace(/^ocd-bill\//, "")}`,
    kind: "bill",
    jurisdiction: b.jurisdiction.name,
    identifier: b.identifier,
    title: b.title,
    summary,
    latestAction: latest,
    date: (b.latest_action_date ?? b.first_action_date ?? "").slice(0, 10),
    introducedDate: b.first_action_date?.slice(0, 10),
    stage: inferBillStage(latest, passages),
    source: "Open States",
    sourceUrl: b.openstates_url,
    sponsor: b.sponsorships?.find((s) => s.primary)?.name,
    industries: tagIndustries(`${b.title} ${summary ?? ""} ${(b.subject ?? []).join(" ")}`),
    milestones: milestones.length ? milestones : undefined,
  };
}

export async function getRecentStateBills(): Promise<Policy[]> {
  "use cache";
  cacheLife("hours");
  if (!openStatesEnabled()) return [];
  const states = trackedStates();
  return diskCachedSWR("feed-openstates-v1", states.join(","), 60 * 60_000, () => fetchStateBills(states));
}

async function fetchStateBills(states: string[]): Promise<Policy[]> {
  // Sequential, not parallel: parallel bursts trip the per-second rate limit.
  const bills: Policy[] = [];
  const deadline = Date.now() + 90_000; // runs in the background (stale-while-revalidate), so it can be patient
  for (const [i, state] of states.entries()) {
    if (Date.now() > deadline) break;
    if (i) await sleep(3000);
    try {
      const { results } = await get<{ results: OsBill[] }>("/bills", [
        ["jurisdiction", state],
        // Order by legislative activity, not by when the record was last edited.
        ["sort", "latest_action_desc"],
        ["per_page", "20"],
        ["include", "abstracts"],
      ]);
      bills.push(...results.map(toPolicy));
    } catch {
      // one state failing should not hide the others
    }
  }
  return bills;
}

export async function getStateBill(uuid: string): Promise<Policy> {
  "use cache";
  cacheLife("hours");
  const b = await get<OsBill>(`/bills/ocd-bill/${encodeURIComponent(uuid)}`, [
    ["include", "abstracts"],
    ["include", "actions"],
    ["include", "sponsorships"],
  ]);
  return toPolicy(b);
}
