"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { companyName, INDUSTRIES, industriesForTicker, industryName } from "@/lib/industries";
import { KIND_LABEL, STAGE_LABEL } from "@/lib/stage";
import type { Policy } from "@/lib/types";
import { formatDate, IconArrowRight, Label } from "./ui";

interface Watchlist {
  id: string;
  name: string;
  industries: string[];
  tickers: string[];
  lastSeen: string;
}
type Draft = Omit<Watchlist, "id" | "lastSeen">;

const LEGACY_KEY = "policypulse.watchlists.v1";
const STARTERS: Draft[] = [
  { name: "Clean energy", industries: ["renewables", "utilities", "ev"], tickers: ["FSLR", "NEE"] },
  { name: "Real estate & lending", industries: ["housing", "banking"], tickers: ["DHI", "JPM"] },
  { name: "Defense & aerospace", industries: ["defense"], tickers: ["LMT", "RTX"] },
];

/* Account-backed store: loaded from /api/watchlists (Clerk privateMetadata). */
type StoreState = { status: "loading" | "ready" | "error"; lists: Watchlist[]; saveError?: boolean };
const listeners = new Set<() => void>();
const INITIAL: StoreState = { status: "loading", lists: [] };
let state: StoreState = INITIAL;
let loadStarted = false;
let seenMarked = false;
const baseline: Record<string, string> = {}; // lastSeen as of page load, for "new" flags

function emit(next: StoreState) {
  state = next;
  listeners.forEach((l) => l());
}

async function load() {
  if (loadStarted) return;
  loadStarted = true;
  try {
    const res = await fetch("/api/watchlists");
    if (!res.ok) throw new Error(String(res.status));
    let { lists } = (await res.json()) as { lists: Watchlist[] };
    // One-time import of lists saved in this browser before accounts existed.
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (!lists.length && legacy) {
      try {
        lists = (JSON.parse(legacy) as Watchlist[]).slice(0, 12);
        await save(lists);
      } catch {}
    }
    localStorage.removeItem(LEGACY_KEY);
    for (const l of lists) baseline[l.id] ??= l.lastSeen;
    emit({ status: "ready", lists });
  } catch {
    emit({ status: "error", lists: [] });
  }
}

async function save(lists: Watchlist[]) {
  const res = await fetch("/api/watchlists", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ lists }) });
  if (!res.ok) throw new Error(String(res.status));
}

function write(lists: Watchlist[]) {
  emit({ ...state, lists, saveError: false });
  save(lists).catch(() => emit({ ...state, saveError: true }));
}
function read() {
  return state.lists;
}
function markAllSeen() {
  if (seenMarked || state.status !== "ready" || !state.lists.length) return;
  seenMarked = true;
  const now = new Date().toISOString();
  write(read().map((l) => ({ ...l, lastSeen: now })));
}
function newList(d: Draft): Watchlist {
  const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
  const id = crypto.randomUUID();
  baseline[id] = weekAgo;
  return { ...d, id, lastSeen: weekAgo };
}
function useWatchlists() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      load();
      return () => listeners.delete(cb);
    },
    () => state,
    () => INITIAL,
  );
}
function matches(l: Watchlist, p: Policy) {
  const inds = new Set([...l.industries, ...l.tickers.flatMap((t) => industriesForTicker(t).map((i) => i.id))]);
  return p.industries.some((i) => inds.has(i)) || l.tickers.some((t) => new RegExp(`\\b${t}\\b`).test(p.title));
}

export function Watchlists() {
  const store = useWatchlists();
  const lists = store.lists;
  const [policies, setPolicies] = useState<Policy[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    fetch("/api/feed")
      .then((r) => r.json())
      .then((d: { policies: Policy[] }) => {
        setPolicies(d.policies);
      })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    if (policies) markAllSeen();
  }, [policies, store.status]);

  const active = lists.find((l) => l.id === activeId) ?? lists[0];
  const stats = useMemo(() => {
    const out: Record<string, { total: number; fresh: number }> = {};
    for (const l of lists) {
      const m = (policies ?? []).filter((p) => matches(l, p));
      const since = (baseline[l.id] ?? l.lastSeen).slice(0, 10);
      out[l.id] = { total: m.length, fresh: m.filter((p) => p.date > since).length };
    }
    return out;
  }, [lists, policies]);
  const items = useMemo(() => (active && policies ? policies.filter((p) => matches(active, p)) : []), [active, policies]);
  const since = active ? (baseline[active.id] ?? active.lastSeen).slice(0, 10) : "";

  function create(d: Draft) {
    if (read().length >= 12) return;
    const l = newList(d);
    write([...read(), l]);
    setActiveId(l.id);
    setCreating(false);
  }

  if (store.status === "loading") return <p className="text-sm font-light text-ink/50">Loading your watchlists…</p>;
  if (store.status === "error") return <p className="text-sm text-loss">Could not load your watchlists. Refresh to try again.</p>;

  if (!lists.length && !creating) {
    return (
      <div>
        <p className="mb-10 max-w-xl text-sm font-light leading-relaxed text-ink/70">Start from a suggested list or build your own. Lists are saved to your account.</p>
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          {STARTERS.map((s, i) => (
            <button key={s.name} onClick={() => create(s)} className="group text-left">
              <div className="mb-5 flex aspect-[4/3] flex-col justify-between bg-sand p-7 transition-all duration-500 ease-out group-hover:-translate-y-2 group-hover:shadow-[0_20px_40px_-15px_rgba(44,26,14,0.15)]">
                <span className="font-serif text-sm text-ink/40">0{i + 1}</span>
                <span className="font-serif text-2xl leading-snug">{s.name}</span>
              </div>
              <p className="text-xs font-light text-ink/60">{s.industries.map(industryName).join(" · ")}</p>
            </button>
          ))}
          <button onClick={() => setCreating(true)} className="group text-left">
            <div className="mb-5 flex aspect-[4/3] flex-col justify-between bg-ink p-7 text-cream transition-all duration-500 ease-out group-hover:-translate-y-2">
              <span className="font-serif text-sm text-cream/40">+</span>
              <span className="font-serif text-2xl leading-snug">Build your own</span>
            </div>
            <p className="text-xs font-light text-ink/60">Choose industries and tickers</p>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-16 lg:grid-cols-12">
      <aside className="lg:col-span-4">
        <Label className="mb-4">Your lists</Label>
        <ul className="border-t border-ink/10">
          {lists.map((l) => {
            const on = active?.id === l.id && !creating;
            const s = stats[l.id];
            return (
              <li key={l.id} className="border-b border-ink/10">
                <button
                  onClick={() => {
                    setActiveId(l.id);
                    setCreating(false);
                  }}
                  className="flex w-full items-center justify-between gap-4 py-4 text-left"
                >
                  <span>
                    <span className={`block font-serif text-lg transition-colors ${on ? "text-ink" : "text-ink/60 hover:text-ink"}`}>{l.name}</span>
                    <span className="text-xs font-light text-ink/50">{policies ? `${s?.total ?? 0} matching` : "Loading…"}</span>
                  </span>
                  {policies && (s?.fresh ?? 0) > 0 && <span className="tabular bg-clay px-2 py-0.5 text-xs text-cream">{s.fresh} new</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {store.saveError && <p className="mt-4 text-xs text-loss">Your last change could not be saved.</p>}
        <button onClick={() => setCreating(true)} disabled={lists.length >= 12} className="mt-6 disabled:hidden text-sm font-light text-ink/70 underline decoration-ink/20 underline-offset-4 hover:text-clay hover:decoration-clay">
          + New watchlist
        </button>
      </aside>

      <section className="min-w-0 lg:col-span-8">
        {creating ? (
          <CreateForm onCreate={create} onCancel={() => setCreating(false)} />
        ) : active ? (
          <>
            <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-serif text-3xl font-medium tracking-tight">{active.name}</h2>
                <p className="mt-2 text-xs font-light text-ink/60">
                  {[...active.industries.map(industryName), ...active.tickers].join(" · ")}
                </p>
              </div>
              <button
                onClick={() => {
                  if (confirm(`Delete “${active.name}”?`)) write(read().filter((l) => l.id !== active.id));
                }}
                className="text-xs font-light text-ink/50 hover:text-loss"
              >
                Delete list
              </button>
            </div>
            {failed && <p className="text-sm text-loss">Could not load the feed.</p>}
            {!policies && !failed && <p className="text-sm font-light text-ink/50">Loading the feed…</p>}
            {policies && items.length === 0 && <p className="border-t border-ink/10 py-10 text-sm font-light text-ink/60">Nothing in the current feed touches this list.</p>}
            <ul className="border-t border-ink/10">
              {items.slice(0, 30).map((p) => (
                <li key={p.id} className="border-b border-ink/10">
                  <Link href={`/app/policy/${p.id}`} className="group block py-5">
                    <p className="mb-1 flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.16em] text-ink/45">
                      {p.date > since && <span className="bg-clay px-1.5 py-0.5 tracking-normal text-cream normal-case">New</span>}
                      {KIND_LABEL[p.kind]} · {STAGE_LABEL[p.stage]} · {formatDate(p.date)}
                    </p>
                    <p className="line-clamp-2 font-serif text-lg leading-snug transition-colors group-hover:text-clay">{p.title}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>
    </div>
  );
}

function CreateForm({ onCreate, onCancel }: { onCreate: (d: Draft) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [industries, setIndustries] = useState<string[]>([]);
  const [tickerText, setTickerText] = useState("");
  const tickers = [...new Set(tickerText.toUpperCase().split(/[\s,]+/).filter((t) => /^[A-Z.\-]{1,10}$/.test(t)))];
  const valid = name.trim() && (industries.length || tickers.length);

  return (
    <form
      className="space-y-12"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onCreate({ name: name.trim(), industries, tickers });
      }}
    >
      <h2 className="font-serif text-3xl font-medium tracking-tight">New watchlist</h2>
      <label className="block">
        <Label className="mb-2">Name</Label>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Semiconductors"
          className="w-full rounded-none border-b border-ink/25 bg-transparent px-1 py-3 font-serif text-2xl outline-none placeholder:text-ink/25 focus:border-clay"
        />
      </label>
      <fieldset>
        <Label className="mb-4">Industries</Label>
        <div className="flex flex-wrap gap-2">
          {INDUSTRIES.map((i) => {
            const on = industries.includes(i.id);
            return (
              <button
                type="button"
                key={i.id}
                aria-pressed={on}
                onClick={() => setIndustries((s) => (on ? s.filter((x) => x !== i.id) : [...s, i.id]))}
                className={`border px-3.5 py-1.5 text-xs transition-colors ${on ? "border-ink bg-ink text-cream" : "border-ink/15 text-ink/70 hover:border-ink/40"}`}
              >
                {i.name}
              </button>
            );
          })}
        </div>
      </fieldset>
      <label className="block">
        <Label className="mb-2">Tickers</Label>
        <input
          value={tickerText}
          onChange={(e) => setTickerText(e.target.value)}
          placeholder="INTC, MU, NVDA"
          className="w-full rounded-none border-b border-ink/25 bg-transparent px-1 py-3 text-lg uppercase outline-none placeholder:normal-case placeholder:text-ink/25 focus:border-clay"
        />
        {tickers.length > 0 && <p className="mt-3 text-xs font-light text-ink/60">{tickers.map((t) => `${t}${companyName(t) ? ` (${companyName(t)})` : ""}`).join(" · ")}</p>}
      </label>
      <div className="flex items-center gap-8">
        <button
          type="submit"
          disabled={!valid}
          className="group inline-flex items-center gap-3 bg-ink px-6 py-3 text-sm font-medium tracking-wide text-cream transition-colors hover:bg-ink/85 disabled:opacity-40"
        >
          Create watchlist <IconArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </button>
        <button type="button" onClick={onCancel} className="text-sm font-light text-ink/60 hover:text-ink">
          Cancel
        </button>
      </div>
    </form>
  );
}
