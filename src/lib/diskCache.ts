import { Redis } from "@upstash/redis";
import { waitUntil } from "@vercel/functions";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// A small persistent cache for expensive work (Claude calls, slow feeds). The
// in-memory "use cache" layer is lost on every restart or new server instance;
// this one survives. It uses Upstash Redis when KV_REST_API_URL/TOKEN are set
// (on Vercel, where the disk is temporary) and local files otherwise. It also
// joins concurrent calls for the same key, so a background warm-up and a real
// page view never pay for the same analysis twice.

const DIR = process.env.POLICYPULSE_CACHE_DIR ?? path.join(process.cwd(), ".cache");
const inflight = new Map<string, Promise<unknown>>();
// Wall-clock time for cache ages. Date.now() is flagged during prerendering
// because it would freeze into the static shell; this only decides whether a
// saved value is fresh, so it uses the timing clock instead.
const now = () => performance.timeOrigin + performance.now();

type Saved<T> = { t: number; v: T };

let redisClient: Redis | null | undefined;
/** Shared Redis client, or null when not configured (local development). */
export function redis(): Redis | null {
  if (redisClient === undefined) {
    const url = process.env.KV_REST_API_URL;
    const token = process.env.KV_REST_API_TOKEN;
    redisClient = url && token ? new Redis({ url, token }) : null;
  }
  return redisClient;
}

async function load<T>(id: string): Promise<Saved<T> | null> {
  try {
    const r = redis();
    if (r) return (await r.get<Saved<T>>(`cache:${id}`)) ?? null;
    return JSON.parse(await readFile(path.join(DIR, `${id}.json`), "utf8")) as Saved<T>;
  } catch {
    return null; // missing or unreadable: compute instead
  }
}

/** Save a value; Redis entries expire after `keepMs` so old keys clean themselves up. */
async function save<T>(id: string, v: T, keepMs: number) {
  try {
    const r = redis();
    if (r) {
      await r.set(`cache:${id}`, { t: now(), v }, { px: Math.round(keepMs) });
      return;
    }
    const file = path.join(DIR, `${id}.json`);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ t: now(), v }));
  } catch {
    // Read-only filesystem or Redis unavailable: the in-memory layer still applies.
  }
}

const idOf = (namespace: string, key: string) => `${namespace}/${createHash("sha256").update(key).digest("hex").slice(0, 32)}`;

function once<T>(id: string, run: () => Promise<T>): Promise<T> {
  const pending = inflight.get(id) as Promise<T> | undefined;
  if (pending) return pending;
  const p = run().finally(() => inflight.delete(id));
  inflight.set(id, p);
  return p;
}

export async function diskCached<T>(namespace: string, key: string, maxAgeMs: number, compute: () => Promise<T>): Promise<T> {
  const id = idOf(namespace, key);
  const saved = await load<T>(id);
  if (saved && now() - saved.t < maxAgeMs) return saved.v;
  return once(id, async () => {
    const v = await compute();
    await save(id, v, maxAgeMs);
    return v;
  });
}

/**
 * Stale-while-revalidate: return the last saved value immediately (whatever its
 * age) and refresh it in the background when older than `maxAgeMs`. Only the
 * very first load ever waits for the source. Failures keep the old value.
 */
export async function diskCachedSWR<T>(namespace: string, key: string, maxAgeMs: number, compute: () => Promise<T>): Promise<T> {
  const id = idOf(namespace, key);
  const saved = await load<T>(id);
  // Keep stale copies for a week so a quiet site still loads instantly.
  const refresh = () =>
    once(id, async () => {
      const v = await compute();
      await save(id, v, Math.max(maxAgeMs, 7 * 86400_000));
      return v;
    });
  if (!saved) return refresh();
  if (now() - saved.t > maxAgeMs) {
    const bg = refresh().catch(() => {});
    // On Vercel, keep the function alive until the refresh finishes.
    try {
      waitUntil(bg);
    } catch {
      // not in a request context
    }
  }
  return saved.v;
}
