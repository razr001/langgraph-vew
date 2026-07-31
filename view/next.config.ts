import type { NextConfig } from 'next';

const securityHeaders = [
  {
    key: 'content-security-policy',
    value:
      "default-src 'self'; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'",
  },
  { key: 'referrer-policy', value: 'no-referrer' },
  { key: 'x-content-type-options', value: 'nosniff' },
  { key: 'x-frame-options', value: 'DENY' },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  allowedDevOrigins: ['127.0.0.1'],
  headers() {
    return [{ source: '/api/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
