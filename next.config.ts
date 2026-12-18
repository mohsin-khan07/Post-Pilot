import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    "/api/ideate": ["./agent_rules.md", "./aibuilder_contentplan.md"],
    "/api/draft": ["./agent_rules.md", "./aibuilder_contentplan.md"],
  },
};

export default nextConfig;
