import type { NextConfig } from 'next';

/**
 * The site is static HTML: `next build` writes `out/`, which any static host serves. A static export has no image
 * optimiser, redirects or headers (node_modules/next/dist/docs/01-app/02-guides/static-exports.md), so images are
 * converted to WebP before the build, old addresses are data for the host (src/content/redirects.json), and noindex
 * is a meta tag plus robots.txt.
 */
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
