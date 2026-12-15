import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@azure/identity"],
  outputFileTracingIncludes: {
    "/api/stripe-webhook": [
      "./node_modules/@fontsource/*/files/*-latin-*.woff",
      "./public/Images/myememorial-logo.png",
    ],
    "/api/cron/gift-delivery": [
      "./node_modules/@fontsource/*/files/*-latin-*.woff",
      "./public/Images/myememorial-logo.png",
    ],
  },
};

export default nextConfig;
