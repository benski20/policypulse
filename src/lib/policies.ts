import { diskCachedSWR } from "./diskCache";
import { HISTORICAL_BY_ID } from "./historical";
import { getBill, getRecentBills } from "./sources/congress";
import { getFederalRegisterDoc, getRecentFederalRegister } from "./sources/federalRegister";
import { getRecentStateBills, getStateBill } from "./sources/openStates";
import type { Policy } from "./types";

export interface Feed {
  policies: Policy[];
  errors: string[];
}

/** Live feed across all configured sources, newest activity first. */
export async function getFeed(): Promise<Feed> {
  const sources = [
    // Last good results are kept on disk so a slow or rate-limited source never blocks the feed.
    { name: "Congress.gov", load: () => diskCachedSWR("feed-congress-v1", "list", 60 * 60_000, getRecentBills) },
    { name: "Federal Register", load: () => diskCachedSWR("feed-fr-v1", "list", 60 * 60_000, getRecentFederalRegister) },
    { name: "Open States", load: getRecentStateBills },
  ];
  const results = await Promise.allSettled(
    sources.map(async (s) => {
      const t = performance.now();
      try {
        return await s.load();
      } finally {
        if (process.env.PP_TIMING) console.log(`[timing] ${s.name}: ${Math.round(performance.now() - t)}ms`);
      }
    }),
  );
  const policies: Policy[] = [];
  const errors: string[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") policies.push(...r.value);
    else errors.push(`${sources[i].name} is unavailable right now.`);
  });
  const unique = new Map(policies.map((p) => [p.id, p]));
  return {
    policies: [...unique.values()].sort((a, b) => b.date.localeCompare(a.date)),
    errors,
  };
}

/** Resolve a policy id to full detail from its source. */
export async function getPolicy(id: string): Promise<Policy | null> {
  const historical = HISTORICAL_BY_ID.get(id);
  if (historical) return historical.policy;

  const bill = id.match(/^congress-(\d+)-([a-z]+)-(\d+)$/);
  if (bill) {
    try {
      return await getBill(bill[1], bill[2], bill[3]);
    } catch {
      // Detail endpoints are rate limited on the shared demo key. Fall back to the feed entry.
      const listed = (await getRecentBills().catch(() => [])).find((p) => p.id === id);
      return listed
        ? { ...listed, notice: "Full bill detail (summary, actions, sponsor) is temporarily unavailable from Congress.gov. Showing the latest listing." }
        : null;
    }
  }

  const fr = id.match(/^fr-(.+)$/);
  if (fr) return getFederalRegisterDoc(fr[1]).catch(() => null);

  const os = id.match(/^os-(.+)$/);
  if (os) return getStateBill(os[1]).catch(() => null);

  return null;
}
