import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  transpilePackages: ["@openguide/db", "@openguide/ai-builder"],
  serverExternalPackages: ["postgres"],
  async headers() {
    return [
      {
        // Embeddable widget script: cache at the CDN edge for a minute and
        // allow any site to load it with <script src>.
        source: "/og.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=60, stale-while-revalidate=300" },
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
