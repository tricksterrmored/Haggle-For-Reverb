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

export default nextConfig;
