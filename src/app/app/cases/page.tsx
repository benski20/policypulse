import Link from "next/link";
import { Suspense } from "react";
import { ResearchBox } from "@/components/ResearchBox";
import { Change, PageHeader, SectionTitle } from "@/components/ui";
import { HISTORICAL_CASES } from "@/lib/historical";
import { industryName } from "@/lib/industries";
import { getPrecedents } from "@/lib/precedents";

export default function CasesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Historical analysis"
        title="Case studies"
        description="What happened to exposed companies as major laws moved through Congress. Policy effects are rarely immediate, and markets often move before the vote."
      />

      <section className="mb-24 bg-sand/50 p-8 md:p-12">
        <SectionTitle description="Ask about any past law, order or rule. AI identifies the event; PolicyPulse computes the market reaction from real prices.">
          Ask the archive
        </SectionTitle>
        <ResearchBox />
      </section>

      <SectionTitle description="Hand-checked milestones and exposure">Curated cases</SectionTitle>
      <div className="grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-12">
        {HISTORICAL_CASES.map((c, i) => (
          <Link key={c.policy.id} href={`/app/policy/${c.policy.id}`} className="group block">
            <div className="mb-6 flex aspect-[4/5] flex-col justify-between bg-sand p-8 transition-all duration-500 ease-out group-hover:-translate-y-2 group-hover:shadow-[0_20px_40px_-15px_rgba(44,26,14,0.15)]">
              <span className="font-serif text-sm text-ink/40">0{i + 1}</span>
              <div>
                <p className="mb-6 font-serif text-2xl font-medium leading-snug">{c.question}</p>
                <Suspense fallback={<div className="h-14" />}>
                  <CaseNumbers id={c.policy.id} />
                </Suspense>
              </div>
            </div>
            <h3 className="font-serif text-lg font-medium tracking-tight transition-colors duration-300 group-hover:text-clay">{c.policy.title}</h3>
            <p className="mt-1 text-xs font-light text-ink/60">
              {c.policy.industries.map(industryName).join(" · ")} · {c.policy.milestones?.at(-1)?.label.toLowerCase()} {c.policy.milestones?.at(-1)?.date}
            </p>
          </Link>
        ))}
      </div>
    </>
  );
}

async function CaseNumbers({ id }: { id: string }) {
  const p = (await getPrecedents()).find((x) => x.id === id);
  if (!p) return null;
  return (
    <dl className="grid grid-cols-2 gap-4 border-t border-ink/15 pt-4">
      <div>
        <dt className="text-[11px] uppercase tracking-[0.16em] text-ink/50">Expected winners</dt>
        <dd className="mt-1 text-lg">
          <Change value={p.winnersExcessDuring} />
        </dd>
      </div>
      <div>
        <dt className="text-[11px] uppercase tracking-[0.16em] text-ink/50">Expected losers</dt>
        <dd className="mt-1 text-lg">
          <Change value={p.losersExcessDuring} />
        </dd>
      </div>
    </dl>
  );
}
