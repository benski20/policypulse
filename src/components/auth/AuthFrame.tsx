import Link from "next/link";
import type { ReactNode } from "react";
import { HeroArt } from "@/components/marketing/HeroArt";
import { Wordmark } from "@/components/ui";

/** Split layout shared by sign-in and sign-up: brand panel left, form right. */
export function AuthFrame({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-ink text-cream lg:flex lg:flex-col lg:justify-between lg:p-14">
        <HeroArt className="pointer-events-none absolute inset-0 h-full w-full opacity-60" />
        <Link href="/" aria-label="PolicyPulse home" className="relative">
          <Wordmark className="text-lg text-cream" />
        </Link>
        <div className="relative max-w-md">
          <p className="mb-5 text-xs font-medium uppercase tracking-[0.2em] text-clay">{eyebrow}</p>
          <h1 className="font-serif text-4xl font-medium leading-tight tracking-tight xl:text-5xl">{title}</h1>
        </div>
        <ul className="relative space-y-3 text-sm font-light text-cream/70">
          <li>Watchlists that follow you across devices</li>
          <li>Flags for new bills, orders and rules since your last visit</li>
          <li>Research, not investment advice</li>
        </ul>
      </aside>
      <main className="flex flex-col items-center justify-center px-6 py-16">
        <Link href="/" aria-label="PolicyPulse home" className="mb-12 lg:hidden">
          <Wordmark className="text-lg" />
        </Link>
        {children}
      </main>
    </div>
  );
}
