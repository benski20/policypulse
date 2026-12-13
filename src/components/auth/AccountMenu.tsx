"use client";

import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import Link from "next/link";

/** Header account controls. `tone="light"` is for the dark landing hero. */
export function AccountMenu({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const muted = tone === "light" ? "text-current/80 hover:text-current" : "text-ink/60 hover:text-ink";
  return (
    <div className="flex items-center gap-6 text-sm font-light">
      <Show
        when="signed-in"
        fallback={
          <>
            <SignInButton mode="redirect">
              <button className={`transition-colors ${muted}`}>Sign in</button>
            </SignInButton>
            <Link
              href="/sign-up"
              className={`px-4 py-2 text-xs font-medium tracking-wide transition-colors ${tone === "light" ? "bg-cream text-ink hover:bg-sand" : "bg-ink text-cream hover:bg-ink/85"}`}
            >
              Create account
            </Link>
          </>
        }
      >
        <UserButton appearance={{ elements: { avatarBox: "h-8 w-8" } }} />
      </Show>
    </div>
  );
}
