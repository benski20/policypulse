import Link from "next/link";
import { RelativeDate } from "@/components/RelativeDate";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { MarketOdds } from "@/components/MarketOdds";
import { PriceChart } from "@/components/PriceChart";
import { QuantPanel } from "@/components/QuantPanel";
import { ScenarioSimulator } from "@/components/ScenarioSimulator";
import { Tabs } from "@/components/Tabs";
import {
  Change,
  DirectionMark,
  ExposureMark,
  formatDate,
  IconArrowLeft,
  IconExternal,
  Label,
} from "@/components/ui";
import { getPolicyAnalysis, getPolicyBundle } from "@/lib/bundle";
import { getLobbying } from "@/lib/sources/lobbying";
import { REASON_LABELS } from "@/lib/industries";
import { getPolicy } from "@/lib/policies";
import { BENCHMARK } from "@/lib/reaction";
import {
  BILL_STAGES,
  KIND_LABEL,
  passageLikelihood,
  RULE_STAGES,
  STAGE_LABEL,
} from "@/lib/stage";
import type { Policy } from "@/lib/types";

const METHOD_LABEL = {
  claude: "AI analysis",
  keyword: "Keyword match",
  curated: "Curated case study",
};

export default function PolicyPage({ params }: PageProps<"/app/policy/[id]">) {
  return (
    <Suspense fallback={<HeaderSkeleton />}>
      <PolicyView params={params} />
    </Suspense>
  );
}

async function PolicyView({ params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const policy = await getPolicy(id);
  if (!policy) notFound();

  const panel = (node: ReactNode) => (
    <Suspense fallback={<PanelLoading />}>{node}</Suspense>
  );

  return (
    <>
      <Link
        href={policy.historical ? "/app/cases" : "/app"}
        className="group mb-10 inline-flex items-center gap-2 text-sm font-light text-ink/60 hover:text-ink"
      >
        <IconArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
        {policy.historical ? "Case studies" : "Feed"}
      </Link>

      <header className="rise mb-14 max-w-4xl">
        <p className="mb-5 text-xs font-medium uppercase tracking-[0.2em] text-clay">
          {KIND_LABEL[policy.kind]} · {policy.identifier}
        </p>
        <h1 className="font-serif text-3xl font-medium leading-tight tracking-tight md:text-5xl">
          {policy.title}
        </h1>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-light text-ink/60">
          <span>{policy.jurisdiction}</span>
          {policy.historical ? (
            <span>Signed {formatDate(policy.date)}</span>
          ) : policy.source === "Federal Register" ? (
            <RelativeDate date={policy.date} past="Published" future="Publishes" neutral="Federal Register date" />
          ) : (
            <RelativeDate date={policy.date} past="Updated" future="Scheduled" neutral="Latest action" />
          )}
          <a
            href={policy.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 border-b border-ink/20 pb-0.5 hover:border-clay hover:text-clay"
          >
            Source <IconExternal className="h-3.5 w-3.5" />
          </a>
        </div>
        {policy.notice && (
          <p className="mt-6 border-l border-clay pl-4 text-xs font-light text-ink/60">
            {policy.notice}
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 gap-16 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <Tabs
            tabs={[
              {
                id: "overview",
                label: "Overview",
                content: <Overview id={id} policy={policy} />,
              },
              {
                id: "exposure",
                label: "Company exposure",
                content: panel(<Exposure id={id} />),
              },
              {
                id: "outlook",
                label: "Outlook",
                content: panel(<ScenariosPanel id={id} />),
              },
              {
                id: "market",
                label: "Market history",
                content: panel(<Market id={id} />),
              },
            ]}
          />
        </div>
        <aside className="lg:col-span-4">
          <StatusPanel policy={policy} />
        </aside>
      </div>
    </>
  );
}

/* ---------- Panels ---------- */

function Overview({ id, policy }: { id: string; policy: Policy }) {
  return (
    <div className="space-y-14">
      <Suspense fallback={<AnalysisLoading />}>
        <PlainTerms id={id} />
      </Suspense>

      {policy.summary && (
        <section>
          <Label className="mb-4">Official summary</Label>
          <p className="max-w-3xl text-sm font-light leading-relaxed text-ink/80">
            {policy.summary}
          </p>
        </section>
      )}

      <Suspense fallback={null}>
        <IndustriesAndCaveats id={id} />
      </Suspense>
    </div>
  );
}

async function PlainTerms({ id }: { id: string }) {
  const { analysis, fallbackReason } = (await getPolicyAnalysis(id))!;
  return (
    <section>
      <Label className="mb-4">In plain terms</Label>
      <p className="font-serif text-xl font-medium leading-relaxed md:text-2xl">
        {analysis.summary}
      </p>
      <p className="mt-4 text-xs font-light text-ink/50">
        {METHOD_LABEL[analysis.method]}
        {analysis.method === "claude" &&
          (analysis.hadText
            ? " · read the official text"
            : " · from the title and summary only")}
        {fallbackReason && (
          <> · {fallbackReason}</>
        )}
      </p>
    </section>
  );
}

async function IndustriesAndCaveats({ id }: { id: string }) {
  const { analysis } = (await getPolicyAnalysis(id))!;
  return (
    <>
      {analysis.industries.length > 0 && (
        <section>
          <Label className="mb-4">Industries affected</Label>
          <ul className="border-t border-ink/10">
            {analysis.industries.map((i) => (
              <li
                key={i.name}
                className="grid grid-cols-1 gap-2 border-b border-ink/10 py-5 md:grid-cols-[14rem_1fr_6rem] md:gap-8"
              >
                <span className="font-serif text-lg">{i.name}</span>
                <span className="text-sm font-light leading-relaxed text-ink/70">
                  {i.rationale}
                </span>
                <span className="md:text-right">
                  <DirectionMark direction={i.direction} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="border-l border-clay pl-5">
        <Label className="mb-2">Caveats</Label>
        <p className="text-sm font-light leading-relaxed text-ink/70">
          {analysis.caveats}
        </p>
      </section>
    </>
  );
}

async function Exposure({ id }: { id: string }) {
  const { analysis } = (await getPolicyAnalysis(id))!;
  if (!analysis.companies.length)
    return (
      <Empty>
        No publicly traded companies with clear exposure were identified.
      </Empty>
    );
  const quoted = analysis.companies.filter((c) => c.evidence).length;
  return (
    <>
      {analysis.method === "claude" && (
        <p className="mb-6 text-xs font-light text-ink/50">
          {analysis.hadText
            ? `${quoted} of ${analysis.companies.length} links are backed by a quote checked against the official text.`
            : "No official text was available, so links rest on the title and summary."}
          {analysis.droppedTickers
            ? ` ${analysis.droppedTickers} suggested ${analysis.droppedTickers === 1 ? "company was" : "companies were"} removed because the ticker had no market data.`
            : ""}
        </p>
      )}
      <ul className="border-t border-ink/10">
        {analysis.companies.map((c) => (
          <li key={c.ticker} className="border-b border-ink/10">
            <Link
              href={`/app/company/${c.ticker}`}
              className="group grid grid-cols-1 gap-3 py-7 md:grid-cols-[9rem_1fr_8rem] md:gap-8"
            >
              <div>
                <p className="font-serif text-2xl transition-colors group-hover:text-clay">
                  {c.ticker}
                </p>
                <p className="text-xs font-light text-ink/50">{c.name}</p>
              </div>
              <div>
                <p className="text-sm font-light leading-relaxed text-ink/80">
                  {c.explanation}
                </p>
                {c.evidence && (
                  <blockquote className="mt-3 border-l border-clay pl-3 font-serif text-sm italic leading-relaxed text-ink/70">
                    “{c.evidence}”
                    <span className="mt-1 block font-sans text-[10px] not-italic uppercase tracking-[0.16em] text-ink/40">
                      From the official text
                    </span>
                  </blockquote>
                )}
                <p className="mt-3 text-xs text-ink/50">
                  {c.reasons.map((r) => REASON_LABELS[r]).join(" · ")}
                </p>
              </div>
              <div className="flex gap-6 md:flex-col md:items-end md:gap-2">
                <DirectionMark direction={c.direction} />
                <ExposureMark level={c.exposure} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    <Suspense fallback={null}>
        <LobbyingSection id={id} />
      </Suspense>
    </>
  );
}

async function LobbyingSection({ id }: { id: string }) {
  const base = (await getPolicyAnalysis(id))!;
  const lob = await getLobbying(base.policy, base.analysis.companies);
  if (!lob) return null;
  const exposed = new Set(base.analysis.companies.map((c) => c.ticker));
  const top = lob.clients.slice(0, 10);
  const publicHits = lob.clients.filter((c) => c.ticker);
  return (
    <section className="mt-16">
      <h3 className="font-serif text-2xl font-medium tracking-tight">Who is lobbying on {lob.bill}</h3>
      <p className="mb-6 mt-1 max-w-3xl text-sm font-light text-ink/60">
        {lob.totalFilings === 0
          ? `No federal lobbying filings mention ${lob.bill} in ${lob.years.join("–")} yet.`
          : `${lob.totalFilings.toLocaleString("en-US")} lobbying ${lob.totalFilings === 1 ? "filing mentions" : "filings mention"} ${lob.bill} in ${lob.years.join("–")}. Companies that pay to lobby on a bill are usually exposed to it.`}
      </p>
      {top.length > 0 && (
        <>
          {publicHits.length > 0 && (
            <p className="mb-5 text-xs font-light text-ink/60">
              Public companies among them:{" "}
              {publicHits.map((c, i) => (
                <span key={c.name}>
                  {i > 0 && ", "}
                  <Link href={`/app/company/${c.ticker}`} className="text-ink underline decoration-ink/20 underline-offset-4 hover:text-clay">
                    {c.ticker}
                  </Link>
                  {exposed.has(c.ticker!) && <span className="text-clay"> (also in the exposure list)</span>}
                </span>
              ))}
            </p>
          )}
          <table className="w-full text-sm font-light">
            <thead>
              <tr className="border-b border-ink/15 text-left text-[11px] uppercase tracking-[0.16em] text-ink/50">
                <th className="pb-3 font-medium">Client</th>
                <th className="pb-3 text-right font-medium">Filings</th>
                <th className="pb-3 text-right font-medium">Reported</th>
              </tr>
            </thead>
            <tbody>
              {top.map((c) => (
                <tr key={c.name} className="border-b border-ink/10">
                  <td className="py-3">
                    {c.name}
                    {c.ticker && <span className="ml-2 bg-sand px-1.5 py-0.5 text-[10px] tracking-wide">{c.ticker}</span>}
                  </td>
                  <td className="tabular py-3 text-right">{c.filings}</td>
                  <td className="tabular py-3 text-right text-ink/70">{c.reported ? `$${Math.round(c.reported).toLocaleString("en-US")}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-[11px] font-light text-ink/40">
            Source: Lobbying Disclosure Act filings (lda.gov). Up to 75 filings a year are read; {lob.sampled} name the bill exactly and are counted here. Reported amounts cover every issue on a filing, not only this bill.
          </p>
        </>
      )}
    </section>
  );
}

async function ScenariosPanel({ id }: { id: string }) {
  const b = (await getPolicyBundle(id))!;
  if (b.policy.historical)
    return (
      <Empty>
        This policy is already law. See Market history for what happened, and
        Company exposure for who was affected.
      </Empty>
    );
  if (!b.analysis.companies.length)
    return (
      <Empty>
        No exposed companies were identified, so there is nothing to model.
      </Empty>
    );
  return (
    <ScenarioSimulator
      companies={b.analysis.companies}
      scenarios={b.analysis.scenarios}
      precedents={b.precedents}
      likelihood={b.likelihood}
      projection={b.projection}
      oddsPanel={b.markets.length > 0 ? <MarketOdds markets={b.markets} primaryId={b.primaryMarketId} odds={b.odds} /> : undefined}
    />
  );
}

async function Market({ id }: { id: string }) {
  const { policy, series, reactions, analysis, year, sectorOf } = (await getPolicyBundle(id))!;
  const milestones = policy.milestones ?? [];
  if (!series.length)
    return (
      <Empty>
        Market data is unavailable for the companies linked to this policy.
      </Empty>
    );
  const expected = new Map(
    analysis.companies.map((c) => [c.ticker, c.direction]),
  );
  const hasReaction = series.some(
    (s) => reactions[s.ticker]?.duringProcess != null,
  );

  return (
    <div className="space-y-14">
      <PriceChart series={series} milestones={milestones} />

      {milestones.length > 0 && (
        <ol className="grid grid-cols-1 gap-6 border-t border-ink/10 pt-8 sm:grid-cols-2">
          {milestones.map((m, i) => (
            <li key={m.label + m.date} className="flex gap-4">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center bg-ink text-[10px] text-cream">
                {i + 1}
              </span>
              <div>
                <p className="text-sm">{m.label}</p>
                <p className="text-xs font-light text-ink/50">
                  {formatDate(m.date)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}

      {hasReaction && (
        <section>
          <Label className="mb-2">Market reaction</Label>
          <p className="mb-6 max-w-3xl text-xs font-light leading-relaxed text-ink/50">
            Market-adjusted returns subtract what the stock would have done given its usual sensitivity to the {BENCHMARK} (its beta, measured in the months before the first
            milestone). The sector column compares it with a fund of similar companies, separating the policy from industry-wide moves. Neither removes company news, so treat
            single numbers with care.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm font-light">
              <thead>
                <tr className="border-b border-ink/15 text-left text-[11px] uppercase tracking-[0.16em] text-ink/50">
                  <th className="pb-3 font-medium">Company</th>
                  <th className="pb-3 font-medium">Expected</th>
                  <th className="pb-3 text-right font-medium">Beta</th>
                  <th className="pb-3 text-right font-medium">vs market</th>
                  <th className="pb-3 text-right font-medium">vs sector</th>
                  <th className="pb-3 text-right font-medium">Next 30 days</th>
                  <th className="pb-3 pl-6 font-medium">Read</th>
                </tr>
              </thead>
              <tbody>
                {series.map((s) => {
                  const r = reactions[s.ticker];
                  const dir = expected.get(s.ticker) ?? "mixed";
                  const ab = r?.abnormalDuring ?? r?.excessDuring;
                  const read = ab == null || dir === "mixed" ? "—" : Math.abs(ab) < 0.02 ? "Muted" : ab > 0 === (dir === "positive") ? "As expected" : "Against expectation";
                  return (
                    <tr key={s.ticker} className="border-b border-ink/10">
                      <td className="py-4 font-serif text-base">{s.ticker}</td>
                      <td className="py-4">
                        <DirectionMark direction={dir} />
                      </td>
                      <td className="tabular py-4 text-right text-ink/60">{r?.beta != null ? r.beta.toFixed(2) : "—"}</td>
                      <td className="py-4 text-right">
                        <Change value={ab} />
                      </td>
                      <td className="py-4 text-right">
                        <Change value={r?.vsSectorDuring} />
                        {sectorOf[s.ticker] && <span className="ml-1.5 text-[10px] text-ink/40">{sectorOf[s.ticker]}</span>}
                      </td>
                      <td className="py-4 text-right">
                        <Change value={r?.abnormalAfter ?? r?.excessAfter} />
                      </td>
                      <td className="py-4 pl-6 text-xs text-ink/70">{read}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] font-light text-ink/40">“vs market” and “vs sector” cover the first milestone through the last; “Next 30 days” is market-adjusted, after the last milestone.</p>
        </section>
      )}

      {!policy.historical && year.series.length > 0 && (
        <QuantPanel series={year.series} bench={year.bench} />
      )}
    </div>
  );
}

/* ---------- Status column ---------- */

function StatusPanel({ policy }: { policy: Policy }) {
  const steps =
    policy.kind === "bill"
      ? BILL_STAGES
      : policy.kind === "executive_order"
        ? [{ stage: "signed" as const, label: "Signed by the President" }]
        : RULE_STAGES;
  const current = steps.findIndex((s) => s.stage === policy.stage);
  const failed = policy.stage === "failed";
  const likelihood =
    policy.kind === "bill" && !policy.historical
      ? passageLikelihood(policy.stage)
      : undefined;

  const facts = [
    policy.sponsor && ["Sponsor", policy.sponsor],
    policy.cosponsorCount != null && [
      "Cosponsors",
      String(policy.cosponsorCount),
    ],
    policy.committees?.length && ["Committees", policy.committees.join("; ")],
    policy.agencies?.length && ["Agency", policy.agencies.join(", ")],
    policy.policyArea && ["Policy area", policy.policyArea],
    policy.introducedDate && ["Introduced", formatDate(policy.introducedDate)],
  ].filter(Boolean) as [string, string][];

  return (
    <div className="space-y-6 lg:sticky lg:top-28">
      <div className="bg-sand/50 p-8">
        <Label className="mb-6">Where it stands</Label>
        <ol>
          {steps.map((s, i) => {
            const done = !failed && i <= current;
            return (
              <li
                key={s.stage}
                className="relative flex items-start gap-4 pb-5 last:pb-0"
              >
                {i < steps.length - 1 && (
                  <span
                    className={`absolute left-[5px] top-4 h-full w-px ${!failed && i < current ? "bg-ink" : "bg-ink/15"}`}
                    aria-hidden
                  />
                )}
                <span
                  className={`relative mt-1 h-[11px] w-[11px] shrink-0 rounded-full border ${done ? "border-ink bg-ink" : "border-ink/25 bg-cream"}`}
                />
                <span
                  className={`text-sm ${done ? "text-ink" : "font-light text-ink/45"}`}
                >
                  {s.label}
                  {!failed && i === current && (
                    <span className="ml-2 text-xs font-light text-clay">
                      current
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
        {failed && (
          <p className="mt-4 text-sm text-loss">{STAGE_LABEL.failed}</p>
        )}

        {likelihood !== undefined && (
          <div className="mt-8 border-t border-ink/10 pt-6">
            <Label className="mb-2">Chance of becoming law</Label>
            <p className="tabular font-serif text-5xl font-medium">
              ≈{Math.round(likelihood * 100)}%
            </p>
            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-light text-ink/60 underline underline-offset-4 hover:text-ink">
                How this is estimated
              </summary>
              <p className="mt-3 text-xs font-light leading-relaxed text-ink/60">
                A stage-only baseline: roughly the share of bills at this stage
                that historically became law. Only a few percent of introduced
                bills are enacted, while most bills that pass both chambers are
                signed. Sponsors, majorities and the calendar are not yet
                modeled.
              </p>
            </details>
          </div>
        )}
      </div>

      {facts.length > 0 && (
        <dl className="border border-ink/10 p-8">
          {facts.map(([k, v]) => (
            <div
              key={k}
              className="border-b border-ink/10 py-3 first:pt-0 last:border-0 last:pb-0"
            >
              <dt className="text-[11px] font-medium uppercase tracking-[0.16em] text-ink/45">
                {k}
              </dt>
              <dd className="mt-1 text-sm font-light">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/* ---------- Small pieces ---------- */

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="border-t border-ink/10 py-16 text-sm font-light text-ink/60">
      {children}
    </p>
  );
}

function AnalysisLoading() {
  return (
    <section aria-busy>
      <Label className="mb-4">In plain terms</Label>
      <p className="mb-6 flex items-center gap-3 text-xs font-light text-ink/60">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-clay" />
        Reading the policy. Usually about ten seconds the first time,
        instant after that.
      </p>
      <div className="animate-pulse space-y-3">
        <div className="h-6 w-5/6 bg-sand" />
        <div className="h-6 w-4/6 bg-sand" />
      </div>
    </section>
  );
}

function PanelLoading() {
  return (
    <div aria-busy className="py-10">
      <p className="mb-8 flex items-center gap-3 text-xs font-light text-ink/60">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-clay" />
        Reading the policy and mapping exposure. Usually about ten seconds the
        first time, instant after that.
      </p>
      <div className="animate-pulse space-y-4">
        <div className="h-6 w-5/6 bg-sand" />
        <div className="h-6 w-4/6 bg-sand" />
        <div className="h-6 w-3/6 bg-sand" />
      </div>
    </div>
  );
}

function HeaderSkeleton() {
  return (
    <div aria-busy className="animate-pulse">
      <div className="mb-10 h-4 w-20 bg-sand" />
      <div className="mb-5 h-3 w-48 bg-sand" />
      <div className="h-12 w-3/4 bg-sand" />
      <div className="mt-3 h-12 w-1/2 bg-sand" />
    </div>
  );
}
