/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.NEXT_DIAG_DIST ? { distDir: process.env.NEXT_DIAG_DIST } : {}),
  eslint: {
    ignoreDuringBuilds: true,
  },
  transpilePackages: ['@tavolo/shared-types'],
};

export default nextConfig;
