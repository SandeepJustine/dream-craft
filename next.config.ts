import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Allow the preview panel's domain to access /_next/* static resources
  // (JS/CSS bundles) during development. Without this, Next.js 16 blocks
  // cross-origin requests from the preview iframe/new-tab, causing a blank
  // page or "deployment failed" error. The wildcard covers all sandbox
  // preview subdomains (*.space-z.ai).
  allowedDevOrigins: [
    "*.space-z.ai",
    "localhost",
    "127.0.0.1",
  ],
};

export default nextConfig;
