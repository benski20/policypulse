import { Button, Wordmark } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <Wordmark className="mb-16 text-lg" />
      <p className="mb-4 text-xs font-medium uppercase tracking-[0.2em] text-clay">Not found</p>
      <h1 className="mb-6 font-serif text-4xl font-medium tracking-tight md:text-5xl">This page isn’t on the docket</h1>
      <p className="mb-10 max-w-sm text-sm font-light leading-relaxed text-ink/70">The policy or company you’re looking for may have moved, or the source may be temporarily unavailable.</p>
      <Button href="/app">Back to the feed</Button>
    </div>
  );
}
