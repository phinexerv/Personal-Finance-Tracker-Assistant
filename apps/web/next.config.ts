import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  ...(process.env.NEXT_STANDALONE === 'true' ? { output: 'standalone' as const } : {}),
  transpilePackages: ['@fintrack/shared', '@fintrack/api-client'],
};

export default nextConfig;
