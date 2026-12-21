import type { NextConfig } from "next";

// Add dev origins through the environment. Localhost works by default.
// Freebuff previews use hosts such as pv-xxxx.freebuff.site.
const allowedDevOrigins = Array.from(
  new Set([
    ...(process.env.NEXT_ALLOWED_DEV_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    "*.freebuff.site",
  ]),
);

const nextConfig: NextConfig = {
  allowedDevOrigins,
  devIndicators: false,
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default async function config(): Promise<NextConfig> {
  // Freebuff Sites gives the dev server local D1 bindings. The local Node
  // server uses its SQLite file instead, so this setup only runs in dev.
  if (process.env.NODE_ENV === "development") {
    try {
      const { initOpenNextCloudflareForDev } = await import(
        "@opennextjs/cloudflare"
      );
      await initOpenNextCloudflareForDev({
        configPath: "./freebuff.wrangler.jsonc",
      });
    } catch (error) {
      console.warn("[haggle] Could not load local Sites bindings:", error);
    }
  }
  return nextConfig;
}
