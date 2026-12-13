"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Show, SignInButton } from "@clerk/nextjs";
import { IconArrowRight, Wordmark } from "../ui";

const LINKS = [
  { href: "#features", label: "Platform" },
  { href: "#method", label: "Method" },
  { href: "#findings", label: "Findings" },
];

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 50);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 z-50 flex w-full items-center justify-between px-6 transition-all duration-500 md:px-12 ${
        scrolled ? "bg-cream/85 py-4 text-ink shadow-sm backdrop-blur-md" : "py-6 text-cream"
      }`}
    >
      <Link href="/">
        <Wordmark />
      </Link>
      <nav className="hidden gap-10 text-sm font-light md:flex">
        {LINKS.map((l) => (
          <a key={l.href} href={l.href} className="link-underline py-1">
            {l.label}
          </a>
        ))}
      </nav>
      <div className="flex items-center gap-8">
        <Show when="signed-out">
          <SignInButton mode="redirect">
            <button className="link-underline hidden py-1 text-sm font-light sm:block">Sign in</button>
          </SignInButton>
        </Show>
        <Link href="/app" className="group inline-flex items-center gap-2 text-sm font-medium">
          <span className="link-underline">Enter platform</span>
          <IconArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
        </Link>
      </div>
    </header>
  );
}
