"use client";

import { useSyncExternalStore } from "react";
import { formatDate } from "./ui";

// Labels a date relative to today in the visitor's browser, so cached pages
// never go stale. The server render uses a neutral label, then the client
// fills in the right tense after hydration.

const noop = () => () => {};
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function RelativeDate({ date, past, future, neutral }: { date: string; past: string; future: string; neutral: string }) {
  const now = useSyncExternalStore(noop, today, () => null);
  const label = now == null ? neutral : date.slice(0, 10) > now ? future : past;
  return (
    <span>
      {label} {formatDate(date)}
    </span>
  );
}

/** Just the date, with "upcoming" appended when it is in the future. */
export function DateWithUpcoming({ date, className = "" }: { date: string; className?: string }) {
  const now = useSyncExternalStore(noop, today, () => null);
  const upcoming = now != null && date.slice(0, 10) > now;
  return (
    <span className={className}>
      {formatDate(date)}
      {upcoming && <span className="ml-1.5 text-clay">· upcoming</span>}
    </span>
  );
}
