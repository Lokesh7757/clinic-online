import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  allowedDevOrigins: ["127.0.0.1"],
  serverExternalPackages: ["mssql", "msnodesqlv8"],
  experimental: { serverActions: { bodySizeLimit: "1mb" } },
};

export default nextConfig;
