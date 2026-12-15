import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';
import sharp from 'sharp';

// Up to 1920 wide: a full-width photo on a large screen. A phone (about 400px at 2 or 3 to 1) takes 828 or 1080.
const deviceSizes = [640, 828, 1080, 1280, 1600, 1920];
// Logos, faces and thumbnails.
const imageSizes = [64, 128, 256, 384];

const RASTER = /\.(jpe?g|png|webp|gif|avif|tiff?|bmp)$/i;

/**
 * The width of each picture in public/images/ narrower than the widest size, by its name under images/: as drawn, so a
 * camera's turned photo is turned. The image loader asks for no copy wider than this.
 */
async function narrowPictures(dir: string, widest: number): Promise<Record<string, number>> {
  let names: string[];
  try {
    names = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((name) => RASTER.test(name));
  } catch {
    return {};
  }
  const widths: Record<string, number> = {};
  await Promise.all(
    names.map(async (name) => {
      const meta = await sharp(join(dir, name), { failOn: 'none' }).metadata().catch(() => null);
      const width = meta && ((meta.orientation ?? 1) >= 5 ? meta.height : meta.width);
      if (width && width < widest) widths[name.split('\\').join('/')] = width;
    }),
  );
  return widths;
}

// A static export (`out/`) has no image optimiser, redirects or headers. Images: src/lib/image-loader.ts names a WebP
// copy at each width below, never wider than the picture (IMAGE_WIDTHS), and scripts/sized-images.mjs makes the copies
// after the build. Redirects go to out/_redirects for the host, and a preview's noindex is a meta tag plus robots.txt
// (src/lib/live.ts).
export default async function config(phase: string): Promise<NextConfig> {
  const widths = phase === PHASE_DEVELOPMENT_SERVER ? {} : await narrowPictures(join(process.cwd(), 'public/images'), Math.max(...deviceSizes, ...imageSizes));
  return {
    output: 'export',
    trailingSlash: true,
    env: { IMAGE_WIDTHS: JSON.stringify(widths) },
    images: { loader: 'custom', loaderFile: './src/lib/image-loader.ts', deviceSizes, imageSizes },
  };
}
