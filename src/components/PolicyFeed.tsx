"use client";

import Link from "next/link";
import { DateWithUpcoming } from "./RelativeDate";
import { useEffect, useMemo, useState } from "react";
import { INDUSTRIES, industryName } from "@/lib/industries";
import { KIND_LABEL, STAGE_LABEL } from "@/lib/stage";
import type { Policy, PolicyKind } from "@/lib/types";
import { IconArrowRight, IconSearch } from "./ui";

// Ask the server to start analyzing policies the reader is likely to open.
const warmed = new Set<string>();
function warm(ids: string[]) {
  const fresh = ids.filter((id) => !warmed.has(id));
  if (!fresh.length) return;
  fresh.forEach((id) => warmed.add(id));
  fetch("/api/warm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: fresh }), keepalive: true }).catch(() => {});
}

type KindFilter = "all" | PolicyKind | "rules";
const KIND_FILTERS: { value: KindFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "bill", label: "Bills" },
  { value: "executive_order", label: "Executive orders" },
  { value: "rules", label: "Agency rules" },
];
const PAGE = 20;

export function PolicyFeed({ policies }: { policies: Policy[] }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [jurisdiction, setJurisdiction] = useState("all");
  const [industry, setIndustry] = useState("all");
  const [relevantOnly, setRelevantOnly] = useState(true);
  const [limit, setLimit] = useState(PAGE);

  const jurisdictions = useMemo(
    () => [...new Set(policies.map((p) => p.jurisdiction))].sort((a, b) => (a === "Federal" ? -1 : b === "Federal" ? 1 : a.localeCompare(b))),
    [policies],
  );

  const industries = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of policies) for (const i of p.industries) counts.set(i, (counts.get(i) ?? 0) + 1);
    return INDUSTRIES.map((i) => ({ id: i.id, name: i.name, n: counts.get(i.id) ?? 0 }))
      .filter((i) => i.n > 0)
      .sort((a, b) => b.n - a.n);
  }, [policies]);

  useEffect(() => {
    warm(policies.filter((p) => p.industries.length > 0).slice(0, 4).map((p) => p.id));
  }, [policies]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return policies.filter((p) => {
      if (relevantOnly && p.industries.length === 0) return false;
      if (kind === "rules" ? p.kind !== "rule" && p.kind !== "proposed_rule" : kind !== "all" && p.kind !== kind) return false;
      if (jurisdiction !== "all" && p.jurisdiction !== jurisdiction) return false;
      if (industry !== "all" && !p.industries.includes(industry)) return false;
      if (q && !`${p.title} ${p.identifier} ${p.summary ?? ""} ${(p.agencies ?? []).join(" ")}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [policies, query, kind, jurisdiction, industry, relevantOnly]);

  const reset = () => setLimit(PAGE);

  return (
    <div>
      {/* Search + type */}
      <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
        <label className="relative block w-full max-w-md">
          <span className="sr-only">Search the feed</span>
          <IconSearch className="pointer-events-none absolute left-1 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              reset();
            }}
            placeholder="Search titles, agencies, bill numbers"
            className="w-full rounded-none border-b border-ink/20 bg-transparent py-3 pl-8 pr-2 text-sm font-light outline-none transition-colors placeholder:text-ink/40 focus:border-clay"
          />
        </label>

        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="flex gap-6 text-sm font-light" role="group" aria-label="Policy type">
            {KIND_FILTERS.map((k) => (
              <button
                key={k.value}
                aria-pressed={kind === k.value}
                onClick={() => {
                  setKind(k.value);
                  reset();
                }}
                className={`link-underline py-1 transition-colors ${kind === k.value ? "text-ink after:!w-full" : "text-ink/50 hover:text-ink"}`}
              >
                {k.label}
              </button>
            ))}
          </div>
          {jurisdictions.length > 1 && (
            <select
              aria-label="Jurisdiction"
              value={jurisdiction}
              onChange={(e) => {
                setJurisdiction(e.target.value);
                reset();
              }}
              className="border-b border-ink/20 bg-transparent py-1 text-sm font-light outline-none focus:border-clay"
            >
              <option value="all">All jurisdictions</option>
              {jurisdictions.map((j) => (
                <option key={j}>{j}</option>
              ))}
            </select>
          )}
          <label className="flex cursor-pointer items-center gap-3 text-sm font-light text-ink/70">
            <span className="relative inline-flex h-5 w-9 items-center">
              <input type="checkbox" className="peer sr-only" checked={relevantOnly} onChange={(e) => setRelevantOnly(e.target.checked)} />
              <span className="absolute inset-0 rounded-full bg-ink/15 transition-colors peer-checked:bg-ink" />
              <span className="absolute left-0.5 h-4 w-4 rounded-full bg-cream transition-transform duration-300 peer-checked:translate-x-4" />
            </span>
            Market-relevant only
          </label>
        </div>
      </div>

      {/* Industries */}
      <div className="hide-scrollbar mt-10 flex gap-2 overflow-x-auto pb-1">
        {[{ id: "all", name: "All industries", n: null as number | null }, ...industries].map((i) => {
          const on = industry === i.id;
          return (
            <button
              key={i.id}
              aria-pressed={on}
              onClick={() => {
                setIndustry(on && i.id !== "all" ? "all" : i.id);
                reset();
              }}
              className={`flex shrink-0 items-center gap-2 border px-3.5 py-1.5 text-xs transition-colors duration-300 ${
                on ? "border-ink bg-ink text-cream" : "border-ink/15 text-ink/70 hover:border-ink/40 hover:text-ink"
              }`}
            >
              {i.name}
              {i.n != null && <span className={`tabular ${on ? "text-cream/60" : "text-ink/40"}`}>{i.n}</span>}
            </button>
          );
        })}
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="mt-10 border-t border-ink/10 py-24 text-center">
          <p className="font-serif text-xl">Nothing matches these filters</p>
          <p className="mt-2 text-sm font-light text-ink/60">Try a broader search, or turn off “Market-relevant only”.</p>
        </div>
      ) : (
        <ul className="mt-10 border-t border-ink/10">
          {filtered.slice(0, limit).map((p) => (
            <li key={p.id} className="border-b border-ink/10">
              <Link href={`/app/policy/${p.id}`} onMouseEnter={() => warm([p.id])} onFocus={() => warm([p.id])} onTouchStart={() => warm([p.id])} className="group grid grid-cols-1 gap-3 py-7 md:grid-cols-[1fr_12rem] md:gap-10">
                <div className="min-w-0">
                  <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.16em] text-ink/45">
                    {KIND_LABEL[p.kind]} <span className="mx-1.5 text-ink/20">/</span> {p.identifier}
                    {p.jurisdiction !== "Federal" && (
                      <>
                        <span className="mx-1.5 text-ink/20">/</span> {p.jurisdiction}
                      </>
                    )}
                  </p>
                  <h3 className="line-clamp-2 font-serif text-lg font-medium leading-snug tracking-tight transition-colors duration-300 group-hover:text-clay md:text-xl">{p.title}</h3>
                  {p.industries.length > 0 && <p className="mt-2 text-xs font-light text-ink/60">{p.industries.slice(0, 4).map(industryName).join(" · ")}</p>}
                </div>
                <div className="flex items-center justify-between gap-4 md:flex-col md:items-end md:justify-start md:gap-2 md:pt-6">
                  <span className="text-sm font-light">{STAGE_LABEL[p.stage]}</span>
                  <DateWithUpcoming date={p.date} className="tabular text-xs font-light text-ink/50" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-10 flex items-center justify-between">
        <p className="tabular text-xs font-light text-ink/50">
          {Math.min(limit, filtered.length)} of {filtered.length}
        </p>
        {limit < filtered.length && (
          <button onClick={() => setLimit((l) => l + PAGE)} className="group inline-flex items-center gap-2 text-sm font-medium">
            <span className="border-b border-ink/30 pb-1 transition-colors group-hover:border-clay group-hover:text-clay">Show more</span>
            <IconArrowRight className="h-4 w-4 rotate-90 transition-transform group-hover:translate-y-0.5" />
          </button>
        )}
      </div>
    </div>
  );
}
