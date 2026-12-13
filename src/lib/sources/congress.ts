import { cacheLife } from "next/cache";
import { tagIndustries } from "../industries";
import { inferBillStage } from "../stage";
import type { Milestone, Policy } from "../types";

const BASE = "https://api.congress.gov/v3";
const TYPE_LABEL: Record<string, string> = {
  HR: "H.R.",
  S: "S.",
  HJRES: "H.J.Res.",
  SJRES: "S.J.Res.",
};
const TYPE_URL: Record<string, string> = {
  HR: "house-bill",
  S: "senate-bill",
  HJRES: "house-joint-resolution",
  SJRES: "senate-joint-resolution",
};

function apiKey() {
  return process.env.CONGRESS_API_KEY || "DEMO_KEY";
}

export function usingDemoKey() {
  return !process.env.CONGRESS_API_KEY;
}

async function get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = new URL(BASE + path);
  url.searchParams.set("format", "json");
  url.searchParams.set("api_key", apiKey());
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Congress.gov ${res.status} for ${path}`);
  return res.json() as Promise<T>;
}

interface ListBill {
  congress: number;
  number: string;
  type: string;
  title: string;
  introducedDate?: string;
  latestAction?: { actionDate: string; text: string };
  updateDate: string;
}

function congressUrl(congress: number, type: string, number: string) {
  return `https://www.congress.gov/bill/${congress}th-congress/${TYPE_URL[type] ?? "bill"}/${number}`;
}

function toPolicy(b: ListBill): Policy {
  const type = b.type.toUpperCase();
  const latest = b.latestAction?.text ?? "";
  return {
    id: `congress-${b.congress}-${type.toLowerCase()}-${b.number}`,
    kind: "bill",
    jurisdiction: "Federal",
    identifier: `${TYPE_LABEL[type] ?? type} ${b.number}`,
    title: b.title,
    latestAction: latest,
    date: b.latestAction?.actionDate ?? b.updateDate,
    introducedDate: b.introducedDate,
    stage: inferBillStage(latest),
    source: "Congress.gov",
    sourceUrl: congressUrl(b.congress, type, b.number),
    industries: tagIndustries(`${b.title} ${latest}`),
  };
}

/** Recently active federal bills (resolutions excluded). */
export async function getRecentBills(): Promise<Policy[]> {
  "use cache";
  cacheLife("hours");
  // The current Congress began on Jan 3 of the most recent odd year.
  const now = new Date();
  const congress = Math.floor((now.getUTCFullYear() - 1789) / 2) + 1;
  const data = await get<{ bills: ListBill[] }>(`/bill/${congress}`, {
    sort: "updateDate+desc",
    limit: "120",
  });
  return data.bills
    .filter((b) => b.type.toUpperCase() in TYPE_LABEL)
    .map(toPolicy);
}

interface BillDetail {
  bill: ListBill & {
    sponsors?: { fullName: string }[];
    cosponsors?: { count: number };
    policyArea?: { name: string };
  };
}
interface Action {
  actionDate: string;
  text: string;
  type?: string;
}

function stripHtml(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

/** Full detail for one bill: actions, summary, sponsor, committees. */
export async function getBill(congress: string, type: string, number: string): Promise<Policy> {
  "use cache";
  cacheLife("hours");
  const path = `/bill/${congress}/${type.toLowerCase()}/${number}`;
  // Three requests per bill: the shared DEMO_KEY allows very few per hour.
  const [detail, actions, summaries] = await Promise.allSettled([
    get<BillDetail>(path),
    get<{ actions: Action[] }>(`${path}/actions`, { limit: "250" }),
    get<{ summaries: { text: string; updateDate: string }[] }>(`${path}/summaries`),
  ]);
  if (detail.status === "rejected") throw detail.reason;
  const b = detail.value.bill;
  const policy = toPolicy({ ...b, type: b.type ?? type });

  const acts = actions.status === "fulfilled" ? actions.value.actions : [];
  const passedChambers = new Set<string>();
  const milestones: Milestone[] = [];
  const committees = new Set<string>();
  for (const a of [...acts].reverse()) {
    const t = a.text;
    let label: string | undefined;
    const committee = t.match(/referred to the (?:house |senate )?(committee on [^.,;]+|[^.,;]*committee[^.,;]*)/i)?.[1];
    if (committee) committees.add(committee.replace(/^committee on/i, "Committee on").trim());
    if (/^introduced in/i.test(t) || (a.type === "IntroReferral" && /introduced/i.test(t))) label = "Introduced";
    else if (/reported by|ordered to be reported/i.test(t)) label = "Committee approval";
    else if (/passed (the )?house|passed\/agreed to in house/i.test(t)) {
      label = "Passed House";
      passedChambers.add("house");
    } else if (/passed (the )?senate|passed\/agreed to in senate/i.test(t)) {
      label = "Passed Senate";
      passedChambers.add("senate");
    } else if (/presented to president/i.test(t)) label = "Sent to President";
    else if (/signed by president/i.test(t)) label = "Signed by President";
    else if (/became public law/i.test(t)) label = "Became law";
    else if (/vetoed/i.test(t)) label = "Vetoed";
    if (label && !milestones.some((m) => m.label === label)) milestones.push({ date: a.actionDate, label });
  }
  if (!milestones.length && b.introducedDate) milestones.push({ date: b.introducedDate, label: "Introduced" });

  const summary =
    summaries.status === "fulfilled" && summaries.value.summaries.length
      ? stripHtml(summaries.value.summaries.at(-1)!.text)
      : undefined;

  return {
    ...policy,
    summary,
    stage: inferBillStage(policy.latestAction ?? "", passedChambers.size),
    sponsor: b.sponsors?.[0]?.fullName,
    cosponsorCount: b.cosponsors?.count,
    policyArea: b.policyArea?.name,
    committees: committees.size ? [...committees] : undefined,
    milestones,
    industries: tagIndustries(`${b.title} ${summary ?? ""} ${b.policyArea?.name ?? ""}`),
  };
}
