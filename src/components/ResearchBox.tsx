"use client";

import Link from "next/link";
import { useState } from "react";
import type { ResearchResult } from "@/lib/research";
import { PriceChart } from "./PriceChart";
import { Change, DirectionMark, formatDate, IconArrowRight, Label } from "./ui";

const PROMPTS = [
  "How did health insurers react when the 2017 Affordable Care Act repeal failed in the Senate?",
  "What happened to private prison stocks after the 2021 executive order on DOJ contracts?",
  "How did solar manufacturers respond to the 2018 Section 201 solar tariffs?",
];

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; result: ResearchResult }
  | { status: "error"; error: string; suggestions: { id: string; title: string }[] };

export function ResearchBox() {
  const [question, setQuestion] = useState("");
  const [state, setState] = useState<State>({ status: "idle" });

  async function submit(q: string) {
    const text = q.trim();
    if (text.length < 8 || state.status === "loading") return;
    setQuestion(text);
    setState({ status: "loading" });
    try {
      const res = await fetch("/api/research", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: text }) });
      const data = await res.json();
      setState(res.ok ? { status: "done", result: data } : { status: "error", error: data.error ?? "Something went wrong.", suggestions: data.suggestions ?? [] });
    } catch {
      setState({ status: "error", error: "Could not reach the server.", suggestions: [] });
    }
  }

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(question);
        }}
        className="flex flex-col gap-4 sm:flex-row"
      >
        <label className="flex-1">
          <span className="sr-only">Your question</span>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="What happened to … after …?"
            className="w-full rounded-none border-b border-ink/25 bg-transparent px-1 py-3 font-serif text-xl outline-none transition-colors placeholder:text-ink/30 focus:border-clay md:text-2xl"
          />
        </label>
        <button
          type="submit"
          disabled={state.status === "loading" || question.trim().length < 8}
          className="group inline-flex items-center justify-center gap-3 bg-ink px-6 py-3 text-sm font-medium tracking-wide text-cream transition-colors hover:bg-ink/85 disabled:opacity-40"
        >
          {state.status === "loading" ? "Researching…" : "Research"}
          <IconArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </button>
      </form>

      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
        {PROMPTS.map((p) => (
          <button key={p} type="button" onClick={() => submit(p)} className="text-left text-xs font-light text-ink/60 underline decoration-ink/20 underline-offset-4 hover:text-clay hover:decoration-clay">
            {p}
          </button>
        ))}
      </div>

      {state.status === "loading" && (
        <p className="mt-12 flex items-center gap-3 text-sm font-light text-ink/60">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-clay" />
          Identifying the event and pulling price history. This can take up to a minute.
        </p>
      )}

      {state.status === "error" && (
        <div className="mt-12 border-l border-clay pl-5">
          <p className="text-sm">{state.error}</p>
          {state.suggestions.length > 0 && (
            <p className="mt-2 text-sm font-light text-ink/70">
              Closest case studies:{" "}
              {state.suggestions.map((s, i) => (
                <span key={s.id}>
                  {i > 0 && ", "}
                  <Link href={`/app/policy/${s.id}`} className="underline underline-offset-4 hover:text-clay">
                    {s.title}
                  </Link>
                </span>
              ))}
            </p>
          )}
        </div>
      )}

      {state.status === "done" && <Answer result={state.result} />}
    </div>
  );
}

function Answer({ result }: { result: ResearchResult }) {
  return (
    <div className="rise mt-16 space-y-14">
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <h3 className="mb-6 font-serif text-3xl font-medium tracking-tight">{result.eventName}</h3>
          <p className="text-sm font-light leading-relaxed text-ink/80">{result.answer}</p>
          <p className="mt-6 text-xs font-light text-ink/50">
            Dates proposed by AI, confidence {result.dateConfidence}. Returns computed by PolicyPulse from daily prices. Verify dates against the primary source.
          </p>
        </div>
        <div className="lg:col-span-4">
          <Label className="mb-4">Milestones</Label>
          <ol className="space-y-4">
            {result.milestones.map((m, i) => (
              <li key={m.date + m.label} className="flex gap-4">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center bg-ink text-[10px] text-cream">{i + 1}</span>
                <span>
                  <span className="block text-sm">{m.label}</span>
                  <span className="text-xs font-light text-ink/50">{formatDate(m.date)}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {result.series.length > 0 && <PriceChart series={result.series} milestones={result.milestones} />}

      {result.companies.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm font-light">
            <thead>
              <tr className="border-b border-ink/15 text-left text-[11px] uppercase tracking-[0.16em] text-ink/50">
                <th className="pb-3 font-medium">Company</th>
                <th className="pb-3 font-medium">Expected</th>
                <th className="pb-3 text-right font-medium">Excess, during</th>
                <th className="pb-3 text-right font-medium">Excess, 30 days after</th>
              </tr>
            </thead>
            <tbody>
              {result.companies.map((c) => (
                <tr key={c.ticker} className="border-b border-ink/10 align-top">
                  <td className="py-4 pr-6">
                    <Link href={`/app/company/${c.ticker}`} className="font-serif text-base hover:text-clay">
                      {c.ticker}
                    </Link>
                    <p className="mt-1 max-w-md text-xs leading-relaxed text-ink/55">{c.why}</p>
                  </td>
                  <td className="py-4">
                    <DirectionMark direction={c.direction} />
                  </td>
                  <td className="py-4 text-right">
                    <Change value={c.reaction?.excessDuring} />
                  </td>
                  <td className="py-4 text-right">
                    <Change value={c.reaction?.excessAfter} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
