import type { NextConfig } from 'next';

// A static export (`out/`) has no image optimiser, redirects or headers. Images: src/lib/image-loader.ts names a WebP
// copy at each width below, and scripts/sized-images.mjs makes the copies after the build. Redirects go to
// out/_redirects for the host, and a preview's noindex is a meta tag plus robots.txt (src/lib/live.ts).
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: {
    loader: 'custom',
    loaderFile: './src/lib/image-loader.ts',
    // Up to 1920 wide: a full-width photo on a large screen. A phone (about 400px at 2 or 3 to 1) takes 828 or 1080.
    deviceSizes: [640, 828, 1080, 1280, 1600, 1920],
    // Logos, faces and thumbnails.
    imageSizes: [64, 128, 256, 384],
  },
};

export default nextConfig;
