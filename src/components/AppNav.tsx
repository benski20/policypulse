"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const APP_LINKS = [
  { href: "/app", label: "Feed", match: (p: string) => p === "/app" || p.startsWith("/app/policy") || p.startsWith("/app/company") },
  { href: "/app/cases", label: "Case studies", match: (p: string) => p.startsWith("/app/cases") },
  { href: "/app/watchlists", label: "Watchlists", match: (p: string) => p.startsWith("/app/watchlists") },
  { href: "/app/method", label: "Method", match: (p: string) => p.startsWith("/app/method") },
];

export function AppNav() {
  const pathname = usePathname();
  return (
    <nav className="hide-scrollbar flex gap-8 overflow-x-auto text-sm font-light">
      {APP_LINKS.map((l) => {
        const active = l.match(pathname);
        return (
          <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined} className={`link-underline whitespace-nowrap py-1 transition-colors ${active ? "text-ink" : "text-ink/60 hover:text-ink"}`}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppNavFallback() {
  return (
    <nav className="flex gap-8 text-sm font-light text-ink/60">
      {APP_LINKS.map((l) => (
        <Link key={l.href} href={l.href} className="py-1">
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
