import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

// Optional peers of a transitive wallet dependency that FlashForge never loads.
const X402_STUB = "./src/lib/stubs/unsupported-x402.ts";
const x402Aliases = Object.fromEntries(
  ["@x402/core/client", "@x402/evm", "@x402/evm/exact/client", "@x402/evm/upto/client", "@x402/svm/exact/client", "@x402/extensions"].map((m) => [m, X402_STUB]),
);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  turbopack: { resolveAlias: x402Aliases },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
