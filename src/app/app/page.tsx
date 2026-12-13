import { Suspense } from "react";
import { PolicyFeed } from "@/components/PolicyFeed";
import { PageHeader } from "@/components/ui";
import { getFeed } from "@/lib/policies";
import { usingDemoKey } from "@/lib/sources/congress";
import { openStatesEnabled } from "@/lib/sources/openStates";

export default function FeedPage() {
  return (
    <>
      <PageHeader
        eyebrow="Live feed"
        title="The policy landscape"
        description="Bills, executive orders and significant agency rules, newest first. Open any item for its exposure analysis, scenarios and market history."
      />
      <Suspense fallback={<FeedSkeleton />}>
        <Feed />
      </Suspense>
    </>
  );
}

async function Feed() {
  const { policies, errors } = await getFeed();
  const relevant = policies.filter((p) => p.industries.length > 0).length;
  const moving = policies.filter((p) => p.kind === "bill" && (p.stage === "passed_one" || p.stage === "passed_both")).length;
  const orders = policies.filter((p) => p.kind === "executive_order").length;

  const notes = [
    ...errors,
    usingDemoKey() && "Congress.gov is on the shared demo key, so bill data may be limited.",
    !openStatesEnabled() && "State legislation is off. Add an Open States key to include it.",
  ].filter(Boolean) as string[];

  return (
    <>
      <dl className="mb-16 grid grid-cols-2 gap-y-8 border-y border-ink/10 py-8 md:grid-cols-4">
        {[
          ["Tracked", policies.length],
          ["Market-relevant", relevant],
          ["Bills past a chamber", moving],
          ["Executive orders", orders],
        ].map(([label, value], i) => (
          <div key={label} className={i > 0 ? "md:border-l md:border-ink/10 md:pl-8" : ""}>
            <dt className="text-[11px] font-medium uppercase tracking-[0.18em] text-ink/50">{label}</dt>
            <dd className="tabular mt-3 font-serif text-4xl font-medium">{value}</dd>
          </div>
        ))}
      </dl>

      {notes.length > 0 && (
        <div className="mb-10 space-y-1 border-l border-clay pl-4 text-xs font-light text-ink/60">
          {notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </div>
      )}

      <PolicyFeed policies={policies} />
    </>
  );
}

function FeedSkeleton() {
  return (
    <div aria-busy className="animate-pulse">
      <div className="mb-16 h-32 border-y border-ink/10" />
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="border-b border-ink/10 py-8">
          <div className="mb-3 h-3 w-40 bg-sand" />
          <div className="h-5 w-2/3 bg-sand" />
        </div>
      ))}
    </div>
  );
}
