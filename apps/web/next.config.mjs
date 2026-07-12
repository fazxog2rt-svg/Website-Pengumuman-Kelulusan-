/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Standalone output is for Docker/self-hosting. On Vercel (VERCEL=1) we let
  // Vercel manage the output so the platform build works natively.
  output: process.env.VERCEL ? undefined : 'standalone',
  async rewrites() {
    // Proxy API calls to the backend so the browser talks to one origin.
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
