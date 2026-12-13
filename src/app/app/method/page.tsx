import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Change, Label, PageHeader, SectionTitle, formatDate } from "@/components/ui";
import { industryName } from "@/lib/industries";
import { getBacktest, getPrecedentLibrary, type Backtest, type SimulationScore } from "@/lib/precedentLibrary";
import { trackSummary } from "@/lib/trackRecord";
import { CalibrationChart, ErrorPair, ExposureChart, FallChart, LibraryYears } from "@/components/method/MethodCharts";

export const metadata: Metadata = { title: "Method & track record · PolicyPulse" };

// Paths are cumulative log returns; show them as simple returns.
const simple = (x: number) => Math.exp(x) - 1;
const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;

export default async function MethodPage() {
  const [bt, lib] = await Promise.all([getBacktest(), getPrecedentLibrary()]);
  const chosen = bt?.simulation ? (bt.simulation.variants.find((v) => v.mode === bt.simulation!.chosen)?.scores ?? bt.simulation.normal.scores) : null;
  const years = (() => {
    const counts = new Map<number, number>();
    for (const c of lib.cases) counts.set(Number(c.signed.slice(0, 4)), (counts.get(Number(c.signed.slice(0, 4))) ?? 0) + 1);
    const ys = [...counts.keys()];
    if (!ys.length) return [];
    return Array.from({ length: Math.max(...ys) - Math.min(...ys) + 1 }, (_, i) => Math.min(...ys) + i).map((year) => ({ year, n: counts.get(year) ?? 0 }));
  })();
  return (
    <>
      <PageHeader
        eyebrow="Method"
        title="How well this works"
        description={bt ? `Every method was tested on ${bt.laws} past laws before it was used. Here is what held up and what did not.` : "How projections are built and tested."}
      />

      {bt && <Headline bt={bt} chosen={chosen} />}

      <section className="mb-20">
        <SectionTitle>How a projection is built</SectionTitle>
        <Pipeline bt={bt} />
      </section>

      {bt && chosen && (
        <section className="mb-20 grid grid-cols-1 gap-12 lg:grid-cols-2">
          <div>
            <SectionTitle description="Share of past outcomes inside the projected ranges">Do the ranges hold?</SectionTitle>
            <CalibrationChart scores={chosen} />
          </div>
          <div>
            <SectionTitle description="Stocks that fell 20% below a high at some point">Chance of a 20% fall</SectionTitle>
            <FallChart scores={chosen} />
            <p className="mt-3 text-xs font-light text-ink/55">Predicted a little low at every horizon: treat it as a floor.</p>
          </div>
        </section>
      )}

      {bt && (
        <section className="mb-20">
          <SectionTitle description="Average move vs the S&P 500 after signing, per law, for companies the analysis flagged">Does exposure predict the move?</SectionTitle>
          <div className="max-w-3xl">
            <ExposureChart horizons={bt.horizons} />
          </div>
          <p className="mt-3 max-w-3xl text-xs font-light text-ink/55">
            Flagged gainers moved with the market. Flagged losers lagged, from a small sample. So projections add little or no policy effect unless a prediction market measures one.
          </p>
        </section>
      )}

      {bt && (
        <section className="mb-20">
          <SectionTitle description="Each was tested with a rule fixed in advance; only ideas that passed are used">Ideas tested</SectionTitle>
          <Scorecard bt={bt} />
        </section>
      )}

      <section className="mb-20">
        <SectionTitle description="Logged from today forward, never edited, graded as each horizon passes">Live track record</SectionTitle>
        <Suspense fallback={<div className="h-24 bg-sand/40" />}>
          <Forward />
        </Suspense>
      </section>

      {lib.cases.length > 0 && (
        <section className="mb-20">
          <SectionTitle description={`${lib.cases.length} federal laws and ${lib.paths.length} company paths, by year signed`}>The precedent library</SectionTitle>
          <div className="max-w-3xl">
            <LibraryYears years={years} />
          </div>
          <details className="group mt-4 border-t border-ink/10">
            <summary className="cursor-pointer list-none py-4 text-sm font-light text-ink/70 transition-colors hover:text-ink">
              <span className="group-open:hidden">Show all laws ›</span>
              <span className="hidden group-open:inline">Hide</span>
            </summary>
            <LibraryTable lib={lib} />
          </details>
        </section>
      )}

      <section className="border-t border-ink/10 pt-10">
        <Label className="mb-4">Limits</Label>
        <ul className="grid grid-cols-1 gap-4 text-xs font-light leading-relaxed text-ink/65 md:grid-cols-3">
          <li>Markets price most policy news before signing, often on news that cannot be dated precisely.</li>
          <li>Companies in the library were chosen by AI from each law’s official summary, never from how the stocks later moved.</li>
          <li>Laws overlap in time, so results are less independent than the counts suggest; statistics are per law to limit this. Not investment advice.</li>
        </ul>
        {bt && (
          <details className="group mt-8">
            <summary className="cursor-pointer list-none text-xs font-light text-ink/60 hover:text-ink">
              <span className="underline underline-offset-4">All numbers</span> <span className="inline-block transition-transform group-open:rotate-90">›</span>
            </summary>
            <div className="mt-8">
              {bt.simulation && <SimulationSection sim={bt.simulation} />}
              {bt.reaction && <ReactionSection r={bt.reaction} />}
              {bt.swings && <SwingSection s={bt.swings} />}
              <PolicyEffectTable bt={bt} />
            </div>
          </details>
        )}
      </section>
    </>
  );
}

function Headline({ bt, chosen }: { bt: Backtest; chosen: SimulationScore[] | null }) {
  const coverage = chosen ? chosen.reduce((s, h) => s + h.coverage80, 0) / chosen.length : bt.horizons.reduce((s, h) => s + h.band80.coverage, 0) / bt.horizons.length;
  const hit = bt.horizons.reduce((s, h) => s + h.directionHitRate, 0) / bt.horizons.length;
  const cards = [
    { value: pct(coverage), label: "of outcomes inside the 80% range", note: "Ranges are about the right width." },
    { value: pct(hit), label: "of direction calls right", note: "A coin flip: exposure alone doesn’t predict the move." },
    { value: pct(bt.analogWeight), label: "weight on precedent averages", note: "They barely beat assuming no effect." },
    { value: String(bt.laws), label: "past laws tested", note: `${formatDate(bt.from)} to ${formatDate(bt.to)}, each held out in turn.` },
  ];
  return (
    <section className="mb-20 grid grid-cols-2 gap-px bg-ink/10 lg:grid-cols-4">
      {cards.map((c) => (
        <div key={c.label} className="bg-cream p-6">
          <p className="tabular font-serif text-4xl font-medium tracking-tight">{c.value}</p>
          <p className="mt-2 text-sm font-normal">{c.label}</p>
          <p className="mt-2 text-xs font-light leading-relaxed text-ink/55">{c.note}</p>
        </div>
      ))}
    </section>
  );
}

function Pipeline({ bt }: { bt: Backtest | null }) {
  const steps = [
    { n: "01", title: "The stock’s past year", body: "Daily moves, with last year’s trend removed." },
    { n: "02", title: "2,000 simulated paths", body: bt?.simulation?.chosen === "bootstrapScaled" ? "Built from runs of real days, spread matched to the stock’s volatility." : "Random days at the stock’s own volatility." },
    {
      n: "03",
      title: "Plus a policy effect",
      body: `From prediction-market odds when the stock tracks them; otherwise precedents at ${bt ? pct(bt.analogWeight) : "low"} weight.`,
    },
    { n: "04", title: "What you see", body: "The range, a good, typical and bad case, and the chance of a 20% fall." },
  ];
  return (
    <ol className="grid grid-cols-1 gap-px bg-ink/10 md:grid-cols-4">
      {steps.map((s, i) => (
        <li key={s.n} className={`relative p-6 ${i === steps.length - 1 ? "bg-ink text-cream" : "bg-sand/50"}`}>
          <span className={`font-serif text-sm ${i === steps.length - 1 ? "text-cream/50" : "text-ink/40"}`}>{s.n}</span>
          <p className="mt-3 font-serif text-lg font-medium leading-snug">{s.title}</p>
          <p className={`mt-2 text-xs font-light leading-relaxed ${i === steps.length - 1 ? "text-cream/70" : "text-ink/60"}`}>{s.body}</p>
          {i < steps.length - 1 && (
            <span aria-hidden className="absolute -right-3 top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-cream text-xs text-ink/60 shadow-sm md:flex">
              {i === 1 ? "+" : "→"}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

function Scorecard({ bt }: { bt: Backtest }) {
  const six = bt.horizons.find((h) => h.days === 126) ?? bt.horizons.at(-1)!;
  const sim = bt.simulation;
  const brier = (rows: SimulationScore[]) => rows.reduce((t, h) => t + h.brierDrop, 0);
  type Card = { name: string; status: "used" | "partly" | "rejected"; verdict: string; detail?: React.ReactNode; note: string };
  const cards: Card[] = [
    { name: "Prediction-market odds", status: "used", verdict: "Used when available", note: "Only when a stock has moved reliably with a market’s odds on the policy (t ≥ 2)." },
    {
      name: "Precedent averages",
      status: "partly",
      verdict: `Used at ${pct(bt.analogWeight)} weight`,
      detail: <ErrorPair withIt={six.analog.maeFull} without={six.analog.maeZero} />,
      note: "Error at 6 months, vs assuming no effect.",
    },
    ...(sim
      ? sim.variants.map(
          (v): Card => ({
            name: v.label,
            status: v.mode === sim.chosen ? "used" : "rejected",
            verdict: v.mode === sim.chosen ? "Used for ranges" : !v.checks.calibrated ? "Rejected: ranges off target" : "Rejected",
            detail: <ErrorPair withIt={brier(v.scores)} without={brier(sim.normal.scores)} unit="" />,
            note: "20% fall error, vs the plain bell curve.",
          }),
        )
      : []),
    ...(bt.reaction
      ? [
          {
            name: "Reaction to an earlier vote",
            status: bt.reaction.ships ? "used" : "rejected",
            verdict: bt.reaction.ships ? "Used" : "Rejected: no predictive value",
            detail: <ErrorPair withIt={bt.reaction.horizons.at(-1)!.maeModel} without={bt.reaction.horizons.at(-1)!.maeZero} />,
            note: "Error at 6 months, vs assuming no effect.",
          } as Card,
        ]
      : []),
    ...(bt.swings
      ? [
          {
            name: "Bigger swings around votes",
            status: bt.swings.signing.ships || bt.swings.passage.ships ? "used" : "rejected",
            verdict: bt.swings.signing.ships || bt.swings.passage.ships ? "Used" : "Rejected: not reliable",
            note: `The typical law was ${bt.swings.signing.medianLawRatio.toFixed(1)}× as volatile as normal around signing; a few turbulent ones skew the average.`,
          } as Card,
        ]
      : []),
  ];
  const chip = { used: "bg-ink text-cream", partly: "bg-sand text-ink", rejected: "border border-ink/20 text-ink/55" };
  return (
    <div className="grid grid-cols-1 gap-px bg-ink/10 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((c) => (
        <div key={c.name} className="flex flex-col bg-cream p-5">
          <span className={`self-start px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] ${chip[c.status]}`}>{c.verdict}</span>
          <p className="mt-4 font-serif text-lg font-medium leading-snug">{c.name}</p>
          {c.detail && <div className="mt-4">{c.detail}</div>}
          <p className="mt-3 text-[11px] font-light leading-relaxed text-ink/50">{c.note}</p>
        </div>
      ))}
    </div>
  );
}

function LibraryTable({ lib }: { lib: Awaited<ReturnType<typeof getPrecedentLibrary>> }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-ink/10 text-left">
            {["Law", "Signed", "Industries", "Companies"].map((h) => (
              <th key={h} className="py-3 pr-6 font-normal">
                <Label>{h}</Label>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...lib.cases]
            .sort((a, b) => b.signed.localeCompare(a.signed))
            .map((c) => (
              <tr key={c.id} className="border-b border-ink/5 align-top">
                <td className="py-3 pr-6">
                  <p className="font-normal">{c.title}</p>
                  <p className="text-xs font-light text-ink/50">
                    {c.identifier} · Public Law {c.law}
                  </p>
                </td>
                <td className="tabular whitespace-nowrap py-3 pr-6 font-light text-ink/70">{formatDate(c.signed)}</td>
                <td className="py-3 pr-6 text-xs font-light text-ink/60">{c.industries.map(industryName).join(", ")}</td>
                <td className="py-3 text-xs">
                  {c.companies.map((co) => (
                    <span key={co.ticker} title={co.why} className="mr-3 inline-flex items-center gap-1 whitespace-nowrap">
                      <span className={`h-1.5 w-1.5 rounded-full ${co.direction === "positive" ? "bg-gain" : "bg-loss"}`} aria-hidden />
                      {co.ticker}
                      <span className="sr-only">({co.direction})</span>
                    </span>
                  ))}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

function PolicyEffectTable({ bt }: { bt: Backtest }) {
  const six = bt.horizons.find((h) => h.days === 126) ?? bt.horizons.at(-1)!;
  return (
    <section className="mb-16">
      <SectionTitle description="Measured from one month before signing; returns relative to the S&P 500 after beta">Policy effect by horizon</SectionTitle>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-ink/10 text-left">
              {["Horizon", "Direction right", "Expected to gain", "Expected to lose", "Error, full precedent effect", "Error, no effect"].map((h) => (
                <th key={h} className="py-3 pr-4 font-normal">
                  <Label>{h}</Label>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bt.horizons.map((h) => (
              <tr key={h.days} className="border-b border-ink/5">
                <td className="py-3 pr-4">{h.label}</td>
                <td className="tabular py-3 pr-4 font-light">{pct(h.directionHitRate)}</td>
                <td className="py-3 pr-4 font-light">
                  <Change value={simple(h.positive.mean)} /> <span className="text-xs text-ink/50">t {h.positive.t.toFixed(1)}</span>
                </td>
                <td className="py-3 pr-4 font-light">
                  <Change value={simple(h.negative.mean)} /> <span className="text-xs text-ink/50">t {h.negative.t.toFixed(1)}</span>
                </td>
                <td className="tabular py-3 pr-4 font-light">{pct(h.analog.maeFull, 1)}</td>
                <td className="tabular py-3 pr-4 font-light">{pct(h.analog.maeZero, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 max-w-3xl text-xs font-light leading-relaxed text-ink/55">
        Averages are per law, then across laws ({six.positive.laws} laws with expected gainers, {six.negative.laws} with expected losers). A t-statistic beyond ±2 is conventionally treated as
        meaningful.
      </p>
    </section>
  );
}

async function Forward() {
  await connection();
  const s = await trackSummary();
  if (!s.entries)
    return (
      <p className="max-w-2xl text-sm font-light leading-relaxed text-ink/70">
        Projections are recorded as they are shown for pending policies. None have been recorded yet; the first one-month results appear about a month after the first entry.
      </p>
    );
  return (
    <div className="grid grid-cols-1 gap-px bg-ink/10 sm:grid-cols-3">
      {[
        { value: s.entries.toLocaleString(), label: "projections recorded" },
        { value: `${s.policies} / ${s.companies}`, label: "policies / companies" },
        { value: formatDate(s.first), label: "first entry; one-month grading starts about a month later" },
      ].map((c) => (
        <div key={c.label} className="bg-cream p-6">
          <p className="tabular font-serif text-3xl font-medium tracking-tight">{c.value}</p>
          <p className="mt-2 text-xs font-light text-ink/60">{c.label}</p>
        </div>
      ))}
    </div>
  );
}

function SimulationSection({ sim }: { sim: NonNullable<Backtest["simulation"]> }) {
  const rows: { name: string; data: SimulationScore[]; chosen: boolean; passes?: boolean }[] = [
    { name: sim.normal.label, data: sim.normal.scores, chosen: sim.chosen === "normal" },
    ...sim.variants.map((v) => ({ name: v.label, data: v.scores, chosen: sim.chosen === v.mode, passes: v.passes })),
  ];
  const chosenName = rows.find((r) => r.chosen)?.name ?? sim.normal.label;
  const label = (d: number) => (d === 21 ? "1 month" : d === 63 ? "3 months" : "6 months");
  return (
    <section className="mb-16">
      <SectionTitle description={`${sim.cases} past company cases, each projected with only the year of prices before it. Charts use: ${chosenName.toLowerCase()}.`}>
        Ranges: how the simulation is built
      </SectionTitle>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="border-b border-ink/10 text-left">
              {["Method", "Horizon", "80% range held", "Below / above it", "50% range held", "Quantile loss", "20% fall: predicted / actual", "20% fall error"].map((h) => (
                <th key={h} className="py-3 pr-4 font-normal">
                  <Label>{h}</Label>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.flatMap((r) =>
              r.data.map((h, i) => (
                <tr key={`${r.name}${h.days}`} className={`border-b ${i === r.data.length - 1 ? "border-ink/15" : "border-ink/5"} ${r.chosen ? "bg-sand/40" : ""}`}>
                  <td className="py-3 pr-4 align-top">
                    {i === 0 && (
                      <>
                        <span className="font-normal">{r.name}</span>
                        <span className="mt-1 block text-[11px] font-light text-ink/50">{r.chosen ? "Used in charts" : r.passes === undefined ? "Baseline" : r.passes ? "Passed" : "Did not pass"}</span>
                      </>
                    )}
                  </td>
                  <td className="py-3 pr-4 font-light">{label(h.days)}</td>
                  <td className="tabular py-3 pr-4 font-light">{pct(h.coverage80)}</td>
                  <td className="tabular py-3 pr-4 font-light text-ink/60">
                    {pct(h.belowLow)} / {pct(h.aboveHigh)}
                  </td>
                  <td className="tabular py-3 pr-4 font-light">{pct(h.coverage50)}</td>
                  <td className="tabular py-3 pr-4 font-light">{(h.pinball * 100).toFixed(2)}</td>
                  <td className="tabular py-3 pr-4 font-light">
                    {pct(h.predictedDrop)} / {pct(h.observedDrop)}
                  </td>
                  <td className="tabular py-3 pr-4 font-light">{h.brierDrop.toFixed(3)}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-4 max-w-3xl text-xs font-light leading-relaxed text-ink/55">
        Lower is better for quantile loss (overall accuracy of the range) and for the 20% fall error (Brier score). Ideal: 80% and 50% ranges hold 80% and 50% of the time, with misses split
        evenly below and above. Every method still predicts 20% falls a little less often than they happen. Rule, set before testing: {sim.rule.charAt(0).toLowerCase() + sim.rule.slice(1)}.
      </p>
    </section>
  );
}

function ReactionSection({ r }: { r: NonNullable<Backtest["reaction"]> }) {
  const label = (d: number) => (d === 21 ? "1 month" : d === 63 ? "3 months" : "6 months");
  return (
    <section className="mb-16">
      <SectionTitle description={`${r.companies} company cases from ${r.laws} laws. ${r.ships ? "It passed and is used in projections." : "It did not pass, so projections do not use it."}`}>
        Tested signal: the reaction to an earlier vote
      </SectionTitle>
      <p className="mb-6 max-w-3xl text-sm font-light leading-relaxed text-ink/70">
        Does a stock’s move around a bill’s first chamber passage predict how it moves afterwards? Signal: {r.signal.charAt(0).toLowerCase() + r.signal.slice(1)}. Each law was held out and
        predicted from the others.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b border-ink/10 text-left">
              {["Horizon", "Weight on the reaction", "t-statistic", "Error, using it", "Error, no effect"].map((h) => (
                <th key={h} className="py-3 pr-4 font-normal">
                  <Label>{h}</Label>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {r.horizons.map((h) => (
              <tr key={h.days} className="border-b border-ink/5">
                <td className="py-3 pr-4">{label(h.days)}</td>
                <td className="tabular py-3 pr-4 font-light">{h.slope.toFixed(2)}</td>
                <td className="tabular py-3 pr-4 font-light">{h.t.toFixed(1)}</td>
                <td className="tabular py-3 pr-4 font-light">{pct(h.maeModel, 2)}</td>
                <td className="tabular py-3 pr-4 font-light">{pct(h.maeZero, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 max-w-3xl text-xs font-light leading-relaxed text-ink/55">
        Markets appear to price a bill’s news when it happens; later steps add no predictable move. Rule, set before testing: {r.rule.charAt(0).toLowerCase() + r.rule.slice(1)}.
      </p>
    </section>
  );
}

function SwingSection({ s }: { s: NonNullable<Backtest["swings"]> }) {
  const rows = [
    { name: "First chamber passage", r: s.passage },
    { name: "Signing", r: s.signing },
  ];
  const any = rows.some((x) => x.r.ships);
  return (
    <section className="mb-16">
      <SectionTitle description={`${s.signing.companies} company cases from ${s.signing.laws} laws. ${any ? "Passed for at least one event; ranges widen around it." : "It did not pass, so ranges are not widened around policy dates."}`}>
        Tested signal: bigger swings around votes and signings
      </SectionTitle>
      <p className="mb-6 max-w-3xl text-sm font-light leading-relaxed text-ink/70">
        Do stocks move more than usual, relative to the market, in the five trading days around a vote or a signing? Compared with each stock’s own normal day-to-day moves beforehand.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-ink/10 text-left">
              {["Event", "Average swing vs normal", "Typical law", "t-statistic", "80% range held, normal / widened"].map((h) => (
                <th key={h} className="py-3 pr-4 font-normal">
                  <Label>{h}</Label>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, r }) => (
              <tr key={name} className="border-b border-ink/5">
                <td className="py-3 pr-4">{name}</td>
                <td className="tabular py-3 pr-4 font-light">{r.varianceRatio.toFixed(1)}×</td>
                <td className="tabular py-3 pr-4 font-light">{r.medianLawRatio.toFixed(1)}×</td>
                <td className="tabular py-3 pr-4 font-light">{r.t.toFixed(1)}</td>
                <td className="tabular py-3 pr-4 font-light">
                  {pct(r.coverage80Normal)} / {pct(r.coverage80Widened)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 max-w-3xl text-xs font-light leading-relaxed text-ink/55">
        A few laws passed in turbulent markets (such as the 2020 pandemic bills) push the average up, while the typical law is no more volatile than usual. Widening every range would make most of
        them too wide. Swing figures compare variance (squared moves). Rule, set before testing: {s.rule.charAt(0).toLowerCase() + s.rule.slice(1)}.
      </p>
    </section>
  );
}
