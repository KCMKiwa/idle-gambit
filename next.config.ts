import type { NextConfig } from "next";

// `DESKTOP_BUILD=1 next build` (npm run desktop:build) writes a static export to `out/` for the
// Electron shell (SPEC §11). Partial Prerendering cannot run in export mode ("PPR cannot be
// enabled in export mode"), so Cache Components and Partial Prefetching are off for that build
// only; the regular web build is unchanged.
const desktop = process.env.DESKTOP_BUILD === "1";

const nextConfig: NextConfig = {
  ...(desktop ? { output: "export" as const } : {}),
  cacheComponents: !desktop,
  partialPrefetching: !desktop,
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
