import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Only proxy /api → backend when explicitly configured. On Vercel, leaving this
// as http://localhost:47371 makes serverless invocations hang/fail.
const API_ORIGIN = (process.env.API_ORIGIN || '').replace(/\/$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      '@shared': path.join(__dirname, 'shared'),
    };
    return config;
  },
  async rewrites() {
    if (!API_ORIGIN) return [];
    return [
      {
        source: '/api/:path*',
        destination: `${API_ORIGIN}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
