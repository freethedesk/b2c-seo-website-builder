/**
 * next/image's loader (next.config.ts `images.loaderFile`). A photo of the site's own (`/images/<name>`, any raster
 * format) is asked for as `/images/sized/<width>/<name>.webp`: a WebP copy at most that wide, which `npm run build`
 * makes after the export (scripts/sized-images.mjs) for every address a page names. The image's `sizes` picks the
 * width, so a phone fetches a phone's copy. An SVG, a file elsewhere and another site's picture are used as written.
 * `npm run dev` makes no copies, so there every file is served as it is.
 */

const RASTER = /\.(jpe?g|png|webp|gif|avif|tiff?|bmp)$/i;

/** `foo.webp` is `sized/<w>/foo.webp`; any other format keeps its own extension first: `foo.jpg` is `sized/<w>/foo.jpg.webp`. */
export function sizedImage(src: string, width: number): string {
  const path = src.split(/[?#]/, 1)[0];
  if (!path.startsWith('/images/') || path.startsWith('/images/sized/') || !RASTER.test(path)) return src;
  return `/images/sized/${width}/${path.slice('/images/'.length).replace(/\.webp$/i, '')}.webp`;
}

export default function imageLoader({ src, width }: { src: string; width: number; quality?: number }): string {
  return process.env.NODE_ENV === 'development' ? src : sizedImage(src, width);
}
