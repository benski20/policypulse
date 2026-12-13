import { cacheLife } from "next/cache";
import { INDUSTRIES } from "../industries";
import type { Policy } from "../types";

// Full policy text, reduced to a focused excerpt so each analysis stays cheap
// (about 6k tokens) while still letting Claude quote the operative language.

const EXCERPT_CHARS = 24_000;
const HEAD_CHARS = 9_000;

function htmlToText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#8217;|&rsquo;/g, "’")
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
    .replace(/&#\d+;/g, " ")
    .replace(/\[\[Page \d+\]\]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

const SIGNAL = new RegExp(
  [String.raw`\$\s?\d`, String.raw`\btax credit\b`, String.raw`\btariff`, String.raw`\bgrant`, String.raw`\bprohibit`, String.raw`\brequire`, ...INDUSTRIES.map((i) => i.keywords.source)].join("|"),
  "i",
);

/** The opening of the text plus the paragraphs most likely to carry economic effect. */
export function excerpt(text: string, limit = EXCERPT_CHARS) {
  if (text.length <= limit) return text;
  const head = text.slice(0, HEAD_CHARS);
  const rest = text.slice(HEAD_CHARS).split(/\n{2,}/);
  const picked: string[] = [];
  let used = head.length;
  for (const para of rest) {
    const p = para.trim();
    if (p.length < 80 || !SIGNAL.test(p)) continue;
    const clipped = p.length > 1500 ? p.slice(0, 1500) + " …" : p;
    if (used + clipped.length > limit) break;
    picked.push(clipped);
    used += clipped.length;
  }
  return `${head}\n\n[… selected passages …]\n\n${picked.join("\n\n")}`;
}

async function fetchText(url: string) {
  const res = await fetch(url, { headers: { "User-Agent": "PolicyPulse" } });
  if (!res.ok) throw new Error(`text ${res.status}`);
  return htmlToText(await res.text());
}

async function congressText(congress: string, type: string, number: string): Promise<string | null> {
  "use cache";
  cacheLife("days");
  const key = process.env.CONGRESS_API_KEY || "DEMO_KEY";
  const res = await fetch(`https://api.congress.gov/v3/bill/${congress}/${type}/${number}/text?format=json&api_key=${key}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { textVersions?: { formats: { type: string; url: string }[] }[] };
  const url = data.textVersions?.[0]?.formats.find((f) => f.type === "Formatted Text")?.url;
  return url ? excerpt(await fetchText(url)) : null;
}

async function federalRegisterText(doc: string): Promise<string | null> {
  "use cache";
  cacheLife("days");
  const res = await fetch(`https://www.federalregister.gov/api/v1/documents/${encodeURIComponent(doc)}.json?fields[]=raw_text_url`);
  if (!res.ok) return null;
  const { raw_text_url } = (await res.json()) as { raw_text_url?: string };
  return raw_text_url ? excerpt(await fetchText(raw_text_url)) : null;
}

/** Excerpted official text for a policy, or null when none is available. */
export async function getPolicyText(policy: Policy): Promise<string | null> {
  try {
    const bill = policy.id.match(/^congress-(\d+)-([a-z]+)-(\d+)$/);
    if (bill) return await congressText(bill[1], bill[2], bill[3]);
    const fr = policy.id.match(/^fr-(.+)$/);
    if (fr) return await federalRegisterText(fr[1]);
  } catch {
    // text is an enhancement; analysis falls back to title and summary
  }
  return null;
}

/** Loose match so quotes survive whitespace, quote-style and case differences. */
export function normalizeForMatch(s: string) {
  return s
    .toLowerCase()
    .replace(/[“”"’'`]/g, "")
    .replace(/[^a-z0-9$%.,;:()\- ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
