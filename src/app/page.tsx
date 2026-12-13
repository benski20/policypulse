import Link from "next/link";
import { Findings, type Finding } from "@/components/marketing/Findings";
import { HeroArt } from "@/components/marketing/HeroArt";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { Reveal } from "@/components/Reveal";
import { Button, Change, Eyebrow, IconArrowRight, Wordmark } from "@/components/ui";
import { HISTORICAL_CASES } from "@/lib/historical";
import { getPrecedents, type Precedent } from "@/lib/precedents";

export default async function Landing() {
  const precedents = await getPrecedents().catch(() => [] as Precedent[]);
  const ira = precedents.find((p) => p.id === "hist-inflation-reduction-act");

  return (
    <>
      <SiteHeader />

      {/* Hero */}
      <section className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink">
        <HeroArt className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-b from-ink/30 via-transparent to-ink/60" />
        <div className="relative z-10 flex flex-col items-center px-6 text-center text-cream">
          <span className="rise mb-6 text-xs font-medium uppercase tracking-[0.2em] text-sand">Policy intelligence for investors</span>
          <h1 className="rise rise-1 mb-8 font-serif text-5xl font-medium tracking-tight md:text-7xl lg:text-8xl">
            Where policy
            <br />
            meets the <em className="font-normal text-clay">market</em>
          </h1>
          <p className="rise rise-2 mx-auto mb-12 max-w-md text-base font-light leading-relaxed text-cream/85 md:text-lg">
            Follow legislation, executive orders and agency rules as they move, and understand which companies stand to gain or lose.
          </p>
          <div className="rise rise-3">
            <Button href="/app" variant="light">
              Enter the platform
            </Button>
          </div>
        </div>
        <div className="absolute bottom-8 left-1/2 hidden -translate-x-1/2 text-[11px] uppercase tracking-[0.3em] text-cream/40 md:block">
          Congress.gov · Federal Register · Open States
        </div>
      </section>

      {/* Features */}
      <section id="features" className="bg-cream px-6 py-32 md:px-12">
        <div className="mx-auto max-w-7xl">
          <Reveal className="mb-16 flex flex-col items-end justify-between md:flex-row">
            <div className="max-w-xl self-start">
              <h2 className="mb-4 font-serif text-3xl font-medium tracking-tight md:text-4xl">One place to read the policy landscape</h2>
              <p className="text-sm font-light leading-relaxed text-ink/70">
                From the first committee referral to the stock chart afterward: every stage, every exposed company, and the reasoning behind each connection.
              </p>
            </div>
            <Link href="/app" className="group mt-6 hidden items-center gap-2 border-b border-transparent pb-1 text-sm font-medium transition-colors hover:border-clay hover:text-clay md:inline-flex">
              Open the feed <IconArrowRight className="h-4 w-4" />
            </Link>
          </Reveal>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-12">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={i * 100}>
                <Link href={f.href} className="group block">
                  <div className="relative mb-6 aspect-[4/5] overflow-hidden bg-sand transition-all duration-500 ease-out group-hover:-translate-y-2 group-hover:shadow-[0_20px_40px_-15px_rgba(44,26,14,0.15)]">
                    {f.plate}
                    {f.badge && <span className="absolute right-4 top-4 bg-cream px-3 py-1 text-xs font-medium tracking-wide">{f.badge}</span>}
                  </div>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="font-serif text-lg font-medium tracking-tight transition-colors duration-300 group-hover:text-clay">{f.title}</h3>
                      <p className="mt-1 text-xs font-light leading-relaxed text-ink/60">{f.text}</p>
                    </div>
                    <span className="shrink-0 font-serif text-sm text-ink/40">0{i + 1}</span>
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Method */}
      <section id="method" className="overflow-hidden bg-sand px-6 py-32 md:px-12">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-16 md:grid-cols-2 lg:gap-24">
          <Reveal className="relative order-2 md:order-1">
            <div className="absolute -inset-4 z-0 hidden bg-cream opacity-50 md:block" />
            <div className="relative z-10 bg-cream p-8 shadow-sm md:p-10">
              <div className="mb-8 flex items-baseline justify-between">
                <span className="text-xs font-medium uppercase tracking-[0.2em] text-clay">Case study</span>
                <span className="text-xs font-light text-ink/50">Signed Aug 16, 2022</span>
              </div>
              <h3 className="mb-2 font-serif text-2xl font-medium tracking-tight">Inflation Reduction Act</h3>
              <p className="mb-8 text-sm font-light text-ink/60">Market-adjusted return (beta vs the S&amp;P 500), Senate deal to signing</p>
              <ul className="divide-y divide-ink/10 border-y border-ink/10">
                {(ira?.companies ?? []).slice(0, 5).map((c) => (
                  <li key={c.ticker} className="flex items-center justify-between py-3">
                    <span className="flex items-center gap-3">
                      <span className="w-14 text-sm font-medium">{c.ticker}</span>
                      <span className="text-xs font-light capitalize text-ink/50">{c.direction === "mixed" ? "mixed exposure" : `expected ${c.direction}`}</span>
                    </span>
                    <Change value={c.excessDuring} className="text-sm" />
                  </li>
                ))}
              </ul>
              <Link href="/app/policy/hist-inflation-reduction-act" className="group mt-8 inline-flex items-center gap-2 text-sm font-medium">
                <span className="border-b border-ink/30 pb-1 transition-colors group-hover:border-clay group-hover:text-clay">Open the full case</span>
                <IconArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 group-hover:text-clay" />
              </Link>
            </div>
          </Reveal>

          <Reveal className="order-1 md:order-2" delay={100}>
            <Eyebrow className="mb-4">Our method</Eyebrow>
            <h2 className="mb-8 font-serif text-4xl font-medium tracking-tight md:text-5xl">Evidence, not predictions</h2>
            <div className="space-y-6 text-sm font-light leading-relaxed text-ink/80">
              <p>
                Every connection between a policy and a company comes with its reason: the company makes affected products, receives subsidies, is directly regulated, depends on an
                affected supply chain, or holds government contracts.
              </p>
              <p>
                Returns are never generated by a model. They are computed from daily prices and measured against the broader market, so you can see what actually happened around each
                vote, signature and rule.
              </p>
            </div>
            <div className="mt-10">
              <Link href="/app/cases" className="group inline-flex items-center gap-3 text-sm font-medium">
                <span className="border-b border-ink/30 pb-1 transition-colors group-hover:border-clay group-hover:text-clay">Explore case studies</span>
                <IconArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 group-hover:text-clay" />
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Findings */}
      <section id="findings" className="bg-cream px-6 py-32 md:px-12">
        <Reveal>
          <Findings findings={toFindings(precedents)} />
        </Reveal>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden bg-ink px-6 py-32 text-center text-cream md:px-12">
        <div className="pointer-events-none absolute left-1/2 top-0 aspect-square w-full max-w-3xl -translate-x-1/2 rounded-full bg-clay/10 blur-3xl" />
        <Reveal className="relative z-10 mx-auto max-w-2xl">
          <h2 className="mb-4 font-serif text-3xl font-medium tracking-tight md:text-4xl">Begin with today’s feed</h2>
          <p className="mx-auto mb-10 max-w-md text-sm font-light text-cream/70">
            Live bills, executive orders and significant rules, each mapped to the industries and companies it touches.
          </p>
          <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Button href="/app" variant="light">
              Enter the platform
            </Button>
            <Link href="/app/watchlists" className="px-4 py-3 text-sm font-medium uppercase tracking-wider transition-colors hover:text-clay">
              Build a watchlist
            </Link>
          </div>
        </Reveal>
      </section>

      {/* Footer */}
      <footer className="border-t border-sand/50 bg-cream px-6 pb-12 pt-24 md:px-12">
        <div className="mx-auto mb-20 grid max-w-7xl grid-cols-1 gap-12 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-5">
            <Wordmark className="mb-6 block text-2xl" />
            <p className="max-w-xs text-sm font-light leading-relaxed text-ink/70">
              Research that connects government action to public companies. Built for investors who read the fine print.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 md:col-span-4">
            <FooterCol title="Platform" links={[["Feed", "/app"], ["Case studies", "/app/cases"], ["Watchlists", "/app/watchlists"]]} />
            <FooterCol title="Sources" links={[["Congress.gov", "https://www.congress.gov"], ["Federal Register", "https://www.federalregister.gov"], ["Open States", "https://open.pluralpolicy.com"]]} />
          </div>
          <div className="md:col-span-3">
            <h4 className="mb-6 text-xs font-medium uppercase tracking-widest">Disclosure</h4>
            <p className="text-sm font-light leading-relaxed text-ink/70">
              PolicyPulse provides general research, not investment advice. Analysis can be incomplete or wrong; always read the source.
            </p>
          </div>
        </div>
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 border-t border-sand/50 pt-8 md:flex-row">
          <p className="text-xs font-light text-ink/50">© 2026 PolicyPulse. Market data delayed.</p>
          <p className="text-xs font-light text-ink/50">AI-assisted analysis</p>
        </div>
      </footer>
    </>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h4 className="mb-6 text-xs font-medium uppercase tracking-widest">{title}</h4>
      <ul className="space-y-4 text-sm font-light text-ink/70">
        {links.map(([label, href]) => (
          <li key={label}>
            {href.startsWith("http") ? (
              <a href={href} target="_blank" rel="noreferrer" className="transition-colors hover:text-clay">
                {label}
              </a>
            ) : (
              <Link href={href} className="transition-colors hover:text-clay">
                {label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function toFindings(precedents: Precedent[]): Finding[] {
  return precedents.flatMap((p) => {
    const c = HISTORICAL_CASES.find((h) => h.policy.id === p.id);
    const label = c?.policy.milestones?.[0]?.label;
    const first = label ? (START_PHRASE[label] ?? `the ${label.toLowerCase()}`) : undefined;
    if (p.winnersExcessDuring == null || !first) return [];
    const pts = Math.abs(p.winnersExcessDuring * 100).toFixed(1);
    const verb = p.winnersExcessDuring >= 0 ? "outpaced" : "trailed";
    return [
      {
        quote: `Companies expected to benefit from the ${p.title} ${verb} the S&P 500 by ${pts} points between ${first} and its signing.`,
        source: `PolicyPulse event study · ${p.identifier}`,
      },
    ];
  });
}

const START_PHRASE: Record<string, string> = {
  "Passed Senate": "Senate passage",
  "Passed House": "House passage",
  "Senate deal announced": "the Senate deal",
};

/* ---------- Feature plates: small line vignettes ---------- */

function PlateTracker() {
  const rows = [
    { w: "78%", stage: 4 },
    { w: "64%", stage: 2 },
    { w: "70%", stage: 5 },
    { w: "52%", stage: 1 },
    { w: "60%", stage: 3 },
  ];
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-7 px-10">
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-5">
          <div className="flex-1">
            <div className="h-[6px] bg-ink/70" style={{ width: r.w }} />
            <div className="mt-2 h-[4px] w-1/3 bg-ink/20" />
          </div>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((s) => (
              <span key={s} className={`h-1.5 w-1.5 rounded-full ${s <= r.stage ? "bg-ink" : "bg-ink/15"}`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function PlateExposure() {
  const rows = [
    ["FSLR", 3, "bg-gain"],
    ["ENPH", 3, "bg-gain"],
    ["NEE", 2, "bg-gain"],
    ["TSLA", 2, "bg-ink/30"],
    ["PFE", 2, "bg-loss"],
  ] as const;
  return (
    <div className="absolute inset-0 flex flex-col justify-center px-10">
      {rows.map(([t, n, c]) => (
        <div key={t} className="flex items-center justify-between border-b border-ink/10 py-4">
          <span className="font-serif text-lg">{t}</span>
          <span className="flex items-center gap-4">
            <span className="flex gap-[3px]">
              {[0, 1, 2].map((k) => (
                <span key={k} className={`h-3.5 w-[3px] ${k < n ? "bg-ink" : "bg-ink/15"}`} />
              ))}
            </span>
            <span className={`h-2 w-2 rounded-full ${c}`} />
          </span>
        </div>
      ))}
    </div>
  );
}

function PlateTimeline() {
  return (
    <svg viewBox="0 0 400 500" className="absolute inset-0 h-full w-full" aria-hidden>
      {[160, 230, 300, 370].map((y) => (
        <line key={y} x1="40" x2="360" y1={y} y2={y} stroke="#2C1A0E" strokeOpacity="0.08" />
      ))}
      {[150, 205, 222].map((x, i) => (
        <g key={x}>
          <line x1={x} x2={x} y1="120" y2="380" stroke="#2C1A0E" strokeOpacity="0.35" strokeDasharray="2 5" />
          <rect x={x - 8} y={100 - (i === 2 ? 20 : 0)} width="16" height="16" fill="#2C1A0E" />
          <text x={x} y={112 - (i === 2 ? 20 : 0)} textAnchor="middle" fontSize="10" fill="#FAF7F2" fontFamily="sans-serif">
            {i + 1}
          </text>
        </g>
      ))}
      <path
        d="M40 330 L70 335 L95 325 L120 338 L150 320 L170 285 L190 270 L205 262 L222 245 L245 250 L270 232 L295 238 L320 205 L345 195 L360 200"
        fill="none"
        stroke="#2C1A0E"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="222" cy="245" r="4" fill="#C9927A" />
    </svg>
  );
}

const FEATURES = [
  {
    title: "Live policy tracker",
    text: "Federal bills, executive orders and significant agency rules, updated continuously and filterable by industry.",
    href: "/app",
    badge: "Live",
    plate: <PlateTracker />,
  },
  {
    title: "Bill-to-stock mapping",
    text: "Which companies are exposed, in which direction, and exactly why each one is connected.",
    href: "/app",
    badge: "AI-assisted",
    plate: <PlateExposure />,
  },
  {
    title: "Policy-to-market timeline",
    text: "Milestones laid over price history, with returns measured against the broader market.",
    href: "/app/cases",
    badge: null,
    plate: <PlateTimeline />,
  },
];
