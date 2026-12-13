import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PriceChart } from "@/components/PriceChart";
import { QuantPanel } from "@/components/QuantPanel";
import { Change, DirectionMark, ExposureMark, formatDate, IconArrowLeft, Label, SectionTitle } from "@/components/ui";
import { HISTORICAL_CASES } from "@/lib/historical";
import { companyName, industriesForTicker, REASON_LABELS } from "@/lib/industries";
import { getPrices } from "@/lib/market";
import { BENCHMARK } from "@/lib/reaction";
import { getFeed } from "@/lib/policies";
import { KIND_LABEL, STAGE_LABEL } from "@/lib/stage";

export default function CompanyPage({ params }: PageProps<"/app/company/[ticker]">) {
  return (
    <Suspense fallback={<div aria-busy className="h-64 animate-pulse bg-sand/40" />}>
      <CompanyView params={params} />
    </Suspense>
  );
}

async function CompanyView({ params }: { params: Promise<{ ticker: string }> }) {
  const ticker = decodeURIComponent((await params).ticker).toUpperCase();
  if (!/^[A-Z.\-]{1,10}$/.test(ticker)) notFound();

  const [prices, feed, bench] = await Promise.all([getPrices(ticker, { range: "1y" }), getFeed(), getPrices(BENCHMARK, { range: "1y" })]);
  const name = prices?.name ?? companyName(ticker);
  if (!prices && !name) notFound();

  const last = prices?.points.at(-1)?.close;
  const yearChange = prices && prices.points.length > 1 ? prices.points.at(-1)!.close / prices.points[0].close - 1 : null;
  const industries = industriesForTicker(ticker);
  const ids = new Set(industries.map((i) => i.id));
  const recent = feed.policies.filter((p) => p.industries.some((i) => ids.has(i)));
  const categories = industries.map((ind) => {
    const n = recent.filter((p) => p.industries.includes(ind.id)).length;
    return { ind, n, level: (n >= 5 ? "high" : n >= 2 ? "medium" : "low") as "high" | "medium" | "low" };
  });
  const cases = HISTORICAL_CASES.flatMap((c) => {
    const co = c.analysis.companies.find((x) => x.ticker === ticker);
    return co ? [{ c, co }] : [];
  });

  return (
    <>
      <Link href="/app" className="group mb-10 inline-flex items-center gap-2 text-sm font-light text-ink/60 hover:text-ink">
        <IconArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
        Feed
      </Link>

      <header className="rise mb-16 flex flex-col justify-between gap-8 md:flex-row md:items-end">
        <div>
          <p className="mb-4 text-xs font-medium uppercase tracking-[0.2em] text-clay">Company policy exposure</p>
          <h1 className="font-serif text-5xl font-medium tracking-tight md:text-6xl">{name}</h1>
          <p className="mt-3 text-sm font-light text-ink/60">{ticker}</p>
        </div>
        {last != null && (
          <div className="md:text-right">
            <p className="tabular font-serif text-4xl">${last.toFixed(2)}</p>
            <p className="mt-1 text-sm font-light text-ink/60">
              <Change value={yearChange} /> over one year
            </p>
          </div>
        )}
      </header>

      <div className="grid grid-cols-1 gap-16 lg:grid-cols-12">
        <section className="lg:col-span-4">
          <div className="bg-sand/50 p-8">
            <Label className="mb-6">Policy categories</Label>
            {categories.length === 0 ? (
              <p className="text-sm font-light text-ink/60">This company is not yet in the PolicyPulse industry map.</p>
            ) : (
              <ul>
                {categories.map(({ ind, n, level }) => (
                  <li key={ind.id} className="flex items-center justify-between border-b border-ink/10 py-4 first:pt-0 last:border-0 last:pb-0">
                    <span>
                      <span className="block font-serif text-lg">{ind.name}</span>
                      <span className="text-xs font-light text-ink/50">{n} active items</span>
                    </span>
                    <ExposureMark level={level} />
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-6 text-xs font-light leading-relaxed text-ink/50">Relevance reflects how much current policy activity touches each category.</p>
          </div>
        </section>

        <section className="min-w-0 lg:col-span-8">
          <SectionTitle description="Current items touching this company’s industries">Recent developments</SectionTitle>
          {recent.length === 0 ? (
            <p className="border-t border-ink/10 py-10 text-sm font-light text-ink/60">Nothing in the current feed touches these industries.</p>
          ) : (
            <ul className="border-t border-ink/10">
              {recent.slice(0, 6).map((p) => (
                <li key={p.id} className="border-b border-ink/10">
                  <Link href={`/app/policy/${p.id}`} className="group block py-5">
                    <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.16em] text-ink/45">
                      {KIND_LABEL[p.kind]} · {STAGE_LABEL[p.stage]} · {formatDate(p.date)}
                    </p>
                    <p className="line-clamp-2 font-serif text-lg leading-snug transition-colors group-hover:text-clay">{p.title}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {prices && (
        <section className="mt-24">
          <SectionTitle description="Daily close, one year">Price history</SectionTitle>
          <PriceChart series={[prices]} milestones={[]} />
          <div className="mt-14">
            <QuantPanel series={[{ ticker: prices.ticker, points: prices.points }]} bench={bench?.points} />
          </div>
        </section>
      )}

      {cases.length > 0 && (
        <section className="mt-24">
          <SectionTitle>In the case studies</SectionTitle>
          <ul className="border-t border-ink/10">
            {cases.map(({ c, co }) => (
              <li key={c.policy.id} className="border-b border-ink/10">
                <Link href={`/app/policy/${c.policy.id}`} className="group grid grid-cols-1 gap-3 py-6 md:grid-cols-[1fr_8rem] md:gap-8">
                  <div>
                    <p className="font-serif text-xl transition-colors group-hover:text-clay">{c.policy.title}</p>
                    <p className="mt-2 text-sm font-light leading-relaxed text-ink/70">{co.explanation}</p>
                    <p className="mt-2 text-xs text-ink/50">{co.reasons.map((r) => REASON_LABELS[r]).join(" · ")}</p>
                  </div>
                  <div className="flex gap-6 md:flex-col md:items-end md:gap-2">
                    <DirectionMark direction={co.direction} />
                    <ExposureMark level={co.exposure} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
