import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { Direction, ExposureLevel } from "@/lib/types";

/* ---------- Typography ---------- */

export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`block text-xs font-medium uppercase tracking-[0.2em] text-clay ${className}`}>{children}</span>;
}

export function PageHeader({ eyebrow, title, description, action }: { eyebrow?: string; title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <header className="rise mb-14 flex flex-col justify-between gap-6 md:flex-row md:items-end">
      <div className="max-w-2xl">
        {eyebrow && <Eyebrow className="mb-4">{eyebrow}</Eyebrow>}
        <h1 className="font-serif text-4xl font-medium tracking-tight md:text-5xl">{title}</h1>
        {description && <p className="mt-4 text-sm font-light leading-relaxed text-ink/70">{description}</p>}
      </div>
      {action}
    </header>
  );
}

export function SectionTitle({ children, description, action }: { children: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="font-serif text-2xl font-medium tracking-tight">{children}</h2>
        {description && <p className="mt-1 text-sm font-light text-ink/60">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Label({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-[11px] font-medium uppercase tracking-[0.18em] text-ink/50 ${className}`}>{children}</p>;
}

/* ---------- Atoms ---------- */

export function Tag({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center whitespace-nowrap bg-sand/60 px-2 py-0.5 text-[11px] font-normal text-ink/70 ${className}`}>{children}</span>;
}

const DIRECTION: Record<Direction, { label: string; color: string }> = {
  positive: { label: "Positive", color: "bg-gain" },
  negative: { label: "Negative", color: "bg-loss" },
  mixed: { label: "Mixed", color: "bg-ink/30" },
};

export function DirectionMark({ direction }: { direction: Direction }) {
  const d = DIRECTION[direction];
  return (
    <span className="inline-flex items-center gap-2 text-xs font-normal text-ink/80">
      <span className={`h-1.5 w-1.5 rounded-full ${d.color}`} aria-hidden />
      {d.label}
    </span>
  );
}

export function ExposureMark({ level }: { level: ExposureLevel }) {
  const n = level === "high" ? 3 : level === "medium" ? 2 : 1;
  return (
    <span className="inline-flex items-center gap-2 text-xs font-light text-ink/70" title={`${level} exposure`}>
      <span className="flex gap-[3px]" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className={`h-3 w-[3px] ${i < n ? "bg-ink" : "bg-ink/15"}`} />
        ))}
      </span>
      <span className="capitalize">{level}</span>
    </span>
  );
}

export function Change({ value, className = "" }: { value: number | null | undefined; className?: string }) {
  if (value == null || !Number.isFinite(value)) return <span className={`text-ink/25 ${className}`}>—</span>;
  const up = value >= 0;
  return (
    <span className={`tabular ${up ? "text-gain" : "text-loss"} ${className}`}>
      {up ? "+" : "−"}
      {Math.abs(value * 100).toFixed(1)}%
    </span>
  );
}

type ButtonProps = { href?: string; variant?: "solid" | "outline" | "light" | "text"; children: ReactNode; className?: string } & ComponentProps<"button">;

export function Button({ href, children, variant = "solid", className = "", ...rest }: ButtonProps) {
  const styles = {
    solid: "bg-ink text-cream hover:bg-ink/85 px-6 py-3",
    outline: "border border-ink/20 text-ink hover:border-ink px-6 py-3",
    light: "bg-cream text-ink hover:bg-sand px-8 py-4",
    text: "text-ink hover:text-clay",
  };
  const cls = `group inline-flex items-center justify-center gap-3 text-sm font-medium tracking-wide transition-colors duration-300 disabled:cursor-not-allowed disabled:opacity-40 ${styles[variant]} ${className}`;
  const inner = (
    <>
      {children}
      <IconArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
    </>
  );
  return href ? (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  ) : (
    <button className={cls} {...rest}>
      {inner}
    </button>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-serif text-xl font-medium uppercase tracking-tighter ${className}`}>PolicyPulse</span>;
}

/* ---------- Icons (1.5px line) ---------- */

function Icon({ d, className = "h-4 w-4" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={d} />
    </svg>
  );
}
export const IconArrowRight = (p: { className?: string }) => <Icon {...p} d="M4 12h16m-6-6 6 6-6 6" />;
export const IconArrowLeft = (p: { className?: string }) => <Icon {...p} d="M20 12H4m6-6-6 6 6 6" />;
export const IconExternal = (p: { className?: string }) => <Icon {...p} d="M14 4h6v6m0-6L10 14M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />;
export const IconSearch = (p: { className?: string }) => <Icon {...p} d="m21 21-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z" />;
export const IconQuote = (p: { className?: string }) => <Icon {...p} d="M9 7H5v6h4v-6Zm0 6c0 2-1 3-3 4m12-10h-4v6h4V7Zm0 6c0 2-1 3-3 4" />;

/* ---------- Formatting ---------- */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-11" → "Dec 11, 2026". Deterministic so server and client render identically. */
export function formatDate(date: string | undefined) {
  if (!date) return "—";
  const [y, m, d] = date.slice(0, 10).split("-");
  return `${MONTHS[Number(m) - 1]} ${Number(d)}, ${y}`;
}
