import { cacheLife } from "next/cache";
import { tagIndustries } from "../industries";
import type { Milestone, Policy, PolicyKind } from "../types";

const BASE = "https://www.federalregister.gov/api/v1";
const FIELDS = [
  "title",
  "abstract",
  "document_number",
  "html_url",
  "publication_date",
  "agencies",
  "type",
  "executive_order_number",
  "effective_on",
  "comments_close_on",
  "signing_date",
];

interface FrDoc {
  title: string;
  abstract: string | null;
  document_number: string;
  html_url: string;
  publication_date: string;
  agencies: { name?: string; raw_name?: string }[];
  type: string;
  executive_order_number?: number | null;
  effective_on?: string | null;
  comments_close_on?: string | null;
  signing_date?: string | null;
}

function kindOf(type: string): PolicyKind {
  if (type === "Presidential Document") return "executive_order";
  if (type === "Proposed Rule") return "proposed_rule";
  return "rule";
}

function toPolicy(d: FrDoc): Policy {
  const kind = kindOf(d.type);
  const milestones: Milestone[] = [];
  if (d.signing_date) milestones.push({ date: d.signing_date, label: "Signed" });
  milestones.push({ date: d.publication_date, label: "Published" });
  if (d.comments_close_on) milestones.push({ date: d.comments_close_on, label: "Comments close" });
  if (d.effective_on) milestones.push({ date: d.effective_on, label: "Takes effect" });
  milestones.sort((a, b) => a.date.localeCompare(b.date));

  return {
    id: `fr-${d.document_number}`,
    kind,
    jurisdiction: "Federal",
    identifier:
      kind === "executive_order" && d.executive_order_number
        ? `EO ${d.executive_order_number}`
        : `FR ${d.document_number}`,
    title: d.title,
    summary: d.abstract ?? undefined,
    date: d.publication_date,
    stage: kind === "executive_order" ? "signed" : kind === "proposed_rule" ? "proposed" : "final",
    source: "Federal Register",
    sourceUrl: d.html_url,
    agencies: d.agencies.map((a) => a.name ?? a.raw_name ?? "").filter(Boolean),
    industries: tagIndustries(`${d.title} ${d.abstract ?? ""}`),
    milestones,
  };
}

async function query(conditions: Record<string, string | string[]>, perPage: number): Promise<FrDoc[]> {
  const url = new URL(`${BASE}/documents.json`);
  url.searchParams.set("per_page", String(perPage));
  url.searchParams.set("order", "newest");
  for (const f of FIELDS) url.searchParams.append("fields[]", f);
  for (const [k, v] of Object.entries(conditions)) {
    for (const value of Array.isArray(v) ? v : [v]) url.searchParams.append(`conditions[${k}]${Array.isArray(v) ? "[]" : ""}`, value);
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Federal Register ${res.status}`);
  const data = (await res.json()) as { results?: FrDoc[] };
  return data.results ?? [];
}

/** Recent executive orders and economically significant agency rules. */
export async function getRecentFederalRegister(): Promise<Policy[]> {
  "use cache";
  cacheLife("hours");
  const [eos, rules] = await Promise.all([
    query({ type: ["PRESDOCU"], presidential_document_type: ["executive_order"] }, 25),
    query({ type: ["RULE", "PRORULE"], significant: "1" }, 60),
  ]);
  return [...eos, ...rules].map(toPolicy);
}

export async function getFederalRegisterDoc(documentNumber: string): Promise<Policy> {
  "use cache";
  cacheLife("days");
  const url = new URL(`${BASE}/documents/${encodeURIComponent(documentNumber)}.json`);
  for (const f of FIELDS) url.searchParams.append("fields[]", f);
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Federal Register ${res.status}`);
  return toPolicy((await res.json()) as FrDoc);
}
