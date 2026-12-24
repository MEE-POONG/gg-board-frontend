import type { NextConfig } from 'next';

const backend = new URL(process.env.GG_BACKEND_URL || 'http://127.0.0.1:3005').origin;
const admin = new URL(process.env.GG_ADMIN_ORIGIN || 'http://localhost:3005').origin;
const backendPaths = [
  '/api/auth/:path*',
  '/api/player/:path*',
  '/api/public/:path*',
  '/api/game-builds/:path*',
  '/api/game-build-files/:path*',
  '/images/games/:path*',
  '/games/:path*',
  '/game-client',
  '/game-client-assets/:path*',
];

const config: NextConfig = {
  ...(process.env.GG_STANDALONE === '1' ? { output: 'standalone' } : {}),
  poweredByHeader: false,
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  skipTrailingSlashRedirect: true,
  ...(process.env.GG_LAN_HOSTS ? { allowedDevOrigins: process.env.GG_LAN_HOSTS.split(',') } : {}),
  async redirects() {
    return [
      { source: '/', destination: '/play', permanent: false },
      { source: '/admin/:path*', destination: `${admin}/admin/:path*`, permanent: false },
    ];
  },
  async rewrites() {
    return [
      ...backendPaths.map(source => ({ source, destination: `${backend}${source}` })),
      { source: '/socket.io', destination: `${backend}/socket.io/` },
    ];
  },
};

export default config;
