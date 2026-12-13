import { auth, clerkClient } from "@clerk/nextjs/server";
import { z } from "zod";

// Watchlists live in the user's Clerk privateMetadata: readable and writable
// only from the server, small (Clerk allows 8 KB), and no database to run.

const WatchlistSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(60),
  industries: z.array(z.string().max(40)).max(20),
  tickers: z.array(z.string().regex(/^[A-Z.\-]{1,10}$/)).max(30),
  lastSeen: z.string().max(40),
});
const BodySchema = z.object({ lists: z.array(WatchlistSchema).max(12) });

export async function GET() {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Sign in required" }, { status: 401 });
  const user = await (await clerkClient()).users.getUser(userId);
  const parsed = BodySchema.safeParse({ lists: user.privateMetadata?.watchlists ?? [] });
  return Response.json({ lists: parsed.success ? parsed.data.lists : [] });
}

export async function PUT(req: Request) {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Sign in required" }, { status: 401 });
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid watchlists" }, { status: 400 });
  await (await clerkClient()).users.updateUserMetadata(userId, { privateMetadata: { watchlists: parsed.data.lists } });
  return Response.json({ ok: true });
}
