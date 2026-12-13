import Anthropic from "@anthropic-ai/sdk";
import { HISTORICAL_CASES } from "@/lib/historical";
import { research } from "@/lib/research";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { question?: unknown } | null;
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (question.length < 8) return Response.json({ error: "Ask a fuller question." }, { status: 400 });

  try {
    return Response.json(await research(question));
  } catch (err) {
    // Fall back to the closest curated case files by word overlap.
    const words = new Set(question.toLowerCase().match(/[a-z]{4,}/g) ?? []);
    const suggestions = HISTORICAL_CASES.map((c) => ({
      id: c.policy.id,
      title: c.policy.title,
      score: `${c.policy.title} ${c.policy.summary} ${c.question}`
        .toLowerCase()
        .split(/\W+/)
        .filter((w) => words.has(w)).length,
    }))
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score);
    const reason =
      err instanceof Anthropic.AuthenticationError
        ? "Open-ended research is unavailable right now."
        : err instanceof Anthropic.RateLimitError
          ? "Research is busy right now. Try again shortly."
          : "Research is unavailable right now.";
    return Response.json({ error: reason, suggestions }, { status: 503 });
  }
}
