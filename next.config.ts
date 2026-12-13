import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Precedent library and backtest, read from disk at runtime (built by scripts/precedents.ts).
  outputFileTracingIncludes: { "/*": ["./data/*.json"] },
  async redirects() {
    return [
      { source: "/policy/:id", destination: "/app/policy/:id", permanent: true },
      { source: "/company/:ticker", destination: "/app/company/:ticker", permanent: true },
      { source: "/historical", destination: "/app/cases", permanent: true },
      { source: "/watchlist", destination: "/app/watchlists", permanent: true },
    ];
  },
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
