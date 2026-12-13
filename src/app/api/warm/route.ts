import { getPolicyBundle } from "@/lib/bundle";

// Starts the analysis for a policy the reader is likely to open next (hovered,
// or at the top of the feed). Results land in the shared cache, so the policy
// page renders from cache. Concurrent calls for the same policy are joined.
export async function POST(req: Request) {
  const { ids } = (await req.json().catch(() => ({}))) as { ids?: unknown };
  const list = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string" && x.length < 120).slice(0, 6) : [];
  await Promise.allSettled(list.map((id) => getPolicyBundle(id)));
  return Response.json({ warmed: list.length });
}
