import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { Suspense } from "react";
import { Watchlists } from "@/components/Watchlists";
import { Button, PageHeader } from "@/components/ui";

export default function WatchlistsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Personal"
        title="Watchlists"
        description="Follow the industries and companies you care about. New bills, orders and rules that touch them are flagged each time you return."
      />
      <Suspense fallback={<p className="text-sm font-light text-ink/50">Loading…</p>}>
        <Gate />
      </Suspense>
    </>
  );
}

async function Gate() {
  const { isAuthenticated } = await auth();
  if (isAuthenticated) return <Watchlists />;
  return (
    <div className="grid grid-cols-1 items-center gap-10 bg-sand/50 p-10 md:grid-cols-[1fr_auto] md:p-14">
      <div>
        <h2 className="font-serif text-3xl font-medium tracking-tight">Sign in to keep watchlists</h2>
        <p className="mt-3 max-w-xl text-sm font-light leading-relaxed text-ink/70">
          Watchlists are saved to your account so they follow you across devices, with new items flagged since your last visit. Creating an account is free.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-6">
        <Button href="/sign-up">Create account</Button>
        <Link href="/sign-in?redirect_url=/app/watchlists" className="text-sm font-light text-ink/70 underline decoration-ink/20 underline-offset-4 hover:text-ink">
          Sign in
        </Link>
      </div>
    </div>
  );
}
