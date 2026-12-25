import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "*.app.github.dev",
    "**.app.github.dev",
    "*.githubpreview.dev",
    "**.githubpreview.dev",
  ],
  experimental: {
    agentUpgrade: "security",
  },
  outputFileTracingIncludes: {
    "/api/ocr/receipt": ["./public/images/sample-receipt.jpg"],
  },
};

export default nextConfig;
