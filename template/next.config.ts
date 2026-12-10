import type { NextConfig } from 'next';

// A static export (`out/`) has no image optimiser, redirects or headers: images become WebP before the build,
// redirects go to out/_redirects for the host, and a preview's noindex is a meta tag plus robots.txt (src/lib/live.ts).
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
