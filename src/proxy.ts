import { clerkMiddleware } from "@clerk/nextjs/server";

// Clerk reads the session on every request. Access checks live next to the data
// they protect: the watchlists page and /api/watchlists each call auth().
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
