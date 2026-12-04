import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_APP_REVISION: process.env.COMMIT_REF ?? "development",
  },
  // AGENTS.md is written by hand. Since Next 16.5, `next dev` rewrites its
  // Next.js block and adds an "upgrade reminders" block; keep it out.
  agentRules: false,
  experimental: {
    // No upgrade reminders: they add that AGENTS.md block and can stop
    // `next dev` / `next build` when an agent runs them. Upgrades go
    // through Dependabot and a reviewed PR instead.
    agentUpgrade: false,
  },
};

export default nextConfig;
