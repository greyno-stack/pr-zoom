import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Builds a self-contained Node server in .next/standalone, so the Docker
  // image only needs that folder instead of all of node_modules.
  output: "standalone",
};

export default nextConfig;
