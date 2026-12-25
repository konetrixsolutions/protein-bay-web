import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "cdn-dev.proteinbay.in", pathname: "/categories/**" },
      {
        protocol: "https",
        hostname: "cdn-dev.proteinbay.in",
        pathname: "/products/**",
      },
    ],
  },
};

export default nextConfig;
