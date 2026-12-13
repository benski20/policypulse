import Link from "next/link";
import { Suspense } from "react";
import { AppNav, AppNavFallback } from "@/components/AppNav";
import { AccountMenu } from "@/components/auth/AccountMenu";
import { Wordmark } from "@/components/ui";

export default function PlatformLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-ink/10 bg-cream/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-4 md:flex-row md:items-center md:justify-between md:gap-10 md:px-12">
          <Link href="/" aria-label="PolicyPulse home">
            <Wordmark className="text-lg" />
          </Link>
          <Suspense fallback={<AppNavFallback />}>
            <AppNav />
          </Suspense>
          <AccountMenu />
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto max-w-7xl px-6 py-14 md:px-12 md:py-20">{children}</div>
      </main>

      <footer className="border-t border-ink/10">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-2 px-6 py-8 text-xs font-light text-ink/50 md:flex-row md:px-12">
          <p>Data: Congress.gov, Federal Register, Open States. Market data delayed.</p>
          <p>PolicyPulse provides general research, not investment advice. Projections are illustrative, not forecasts.</p>
        </div>
      </footer>
    </div>
  );
}
