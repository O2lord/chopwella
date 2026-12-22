import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a phone use the dev server through the ngrok tunnel; without this the page shows but taps do nothing.
  allowedDevOrigins: ["*.ngrok-free.dev"],
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // The icon route reads the logo while running, so it must be shipped with the server function.
  outputFileTracingIncludes: { "/pwa-icon/[size]": ["./public/logo.png"] },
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
