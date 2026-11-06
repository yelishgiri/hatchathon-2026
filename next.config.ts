import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Python engine (engine/api/server.py) serves /api/*, so audit numbers never come
  // from the browser.
  async rewrites() {
    const api = process.env.AUDITBRIDGE_API ?? "http://127.0.0.1:8000";
    return [{ source: "/api/:path*", destination: `${api}/api/:path*` }];
  },
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
