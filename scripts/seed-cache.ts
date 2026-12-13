// One-off: copy local .cache entries (Claude analyses, feeds) into Upstash Redis
// so the deployed site reuses them instead of paying for them again.
// Run from app/: npx jiti scripts/seed-cache.ts
import { Redis } from "@upstash/redis";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}
const r = new Redis({ url: process.env.KV_REST_API_URL!, token: process.env.KV_REST_API_TOKEN! });
const DAY = 86400_000;
const KEEP: Record<string, number> = { "analysis-v3": 30 * DAY, "research-v1": 90 * DAY, "pm-judge-v1": 7 * DAY, "feed-congress-v1": 7 * DAY, "feed-fr-v1": 7 * DAY, "feed-openstates-v1": 7 * DAY };

let n = 0;
for (const [ns, keep] of Object.entries(KEEP)) {
  const dir = path.join(".cache", ns);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const saved = JSON.parse(readFileSync(path.join(dir, f), "utf8")) as { t: number; v: unknown };
    const left = saved.t + keep - Date.now();
    if (left <= 0) continue;
    await r.set(`cache:${ns}/${f.replace(/\.json$/, "")}`, saved, { px: Math.round(left) });
    n++;
  }
}
console.log(`Copied ${n} cache entries to Redis.`);
