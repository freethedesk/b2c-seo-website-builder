#!/usr/bin/env node
/**
 * Finds a photo shown twice on one page of the built site: a card that repeats the page's own hero, a grid that
 * repeats the cards above it. A page that shows the same photo twice looks unfinished, and nothing else checks it.
 *
 *   node scripts/check-photos.mjs [--root <build>]     default out/. Run after `npm run build`.
 *
 * Only the page's own content is read (`main`): the logo in the header and footer is not a repeat, and nor is that
 * logo standing in on cards for pages with no photo. Two copies that
 * never show together (one for phones, one for wider screens) count as one.
 *
 * One photo saved under two names is a repeat too, so each file is also compared by how it looks (a 64-bit
 * fingerprint of its light and dark): two files that look the same fail the run, as one file shown twice does.
 * Files that only look close, or whose names differ only by a size ("team-300.webp", "team.webp"), are listed to
 * look at and do not fail the run. A crop of a photo is not found, and nor is a flat image such as a colour swatch.
 * Two products shot the same way (two guitars, each upright on white) share a fingerprint, so two pictures of 100
 * pixels or more are also compared in detail, and are listed to look at where the detail differs.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { load } from 'cheerio';
import sharp from 'sharp';

const WIDER = /(^|\s)(sm|md|lg|xl|2xl):(block|flex|grid|inline-block|inline-flex)(\s|$)/;
const NARROW_ONLY = /(^|\s)(sm|md|lg|xl|2xl):hidden(\s|$)/;
const HIDDEN = /(^|\s)hidden(\s|$)/;

/** Where a copy shows: on a phone, on a wider screen, or both, from its own and its wrappers' classes. */
function shows($, el) {
  let phone = true;
  let wide = true;
  for (let node = $(el), depth = 0; node.length && depth < 4 && !node.is('main'); node = node.parent(), depth += 1) {
    const classes = node.attr('class') ?? '';
    if (HIDDEN.test(classes) && WIDER.test(classes)) phone = false;
    else if (NARROW_ONLY.test(classes)) wide = false;
  }
  return { phone, wide };
}

const stem = (src) => src.split('/').pop().replace(/\.[a-z0-9]+$/i, '').replace(/-\d+x\d+$/, '').replace(/-(sq-)?\d{2,4}$/, '').replace(/-sq$/, '');

/**
 * How a file looks: 64 bits, one for each step from a pixel to its right-hand neighbour on a 9 by 8 copy, and the
 * copy's average colour. Two tints of one drawing share the bits and differ in colour.
 */
export async function look(file) {
  try {
    const { data } = await sharp(file, { failOn: 'none' }).flatten({ background: '#ffffff' }).toColourspace('srgb').resize(9, 8, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
    const { width, height } = await sharp(file).metadata();
    const detail = Math.min(width, height) >= DETAIL.side ? await sharp(file, { failOn: 'none' }).flatten({ background: '#ffffff' }).greyscale().resize(32, 32, { fit: 'fill' }).raw().toBuffer() : null;
    const grey = Array.from({ length: 72 }, (_, i) => 0.299 * data[i * 3] + 0.587 * data[i * 3 + 1] + 0.114 * data[i * 3 + 2]);
    let bits = 0n;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits = (bits << 1n) | (grey[y * 9 + x] < grey[y * 9 + x + 1] ? 1n : 0n);
    const mean = grey.reduce((sum, value) => sum + value, 0) / 72;
    const spread = Math.sqrt(grey.reduce((sum, value) => sum + (value - mean) ** 2, 0) / 72);
    const colour = [0, 1, 2].map((channel) => grey.reduce((sum, _, i) => sum + data[i * 3 + channel], 0) / 72);
    // A flat image (a swatch, a plain panel) has no light and dark to compare.
    return { bits, colour, flat: spread < 8, shape: width / height, detail };
  } catch {
    return null;
  }
}

/**
 * How far apart two looks are, as `{ bits (0 to 64), colour (0 to 441), detail }`, or null where they cannot be
 * compared. `detail` is the largest difference between the two on a 32 by 32 grey copy (0 to 255), where both
 * pictures are large enough to have one.
 */
export function apart(a, b) {
  if (!a || !b || a.flat || b.flat || Math.abs(a.shape - b.shape) / a.shape > 0.04) return null;
  let bits = 0;
  for (let diff = a.bits ^ b.bits; diff; diff >>= 1n) bits += Number(diff & 1n);
  let detail = null;
  if (a.detail && b.detail) {
    detail = 0;
    for (let i = 0; i < a.detail.length; i++) detail = Math.max(detail, Math.abs(a.detail[i] - b.detail[i]));
  }
  return { bits, colour: Math.hypot(...a.colour.map((value, i) => value - b.colour[i])), detail };
}

// One photo at two sizes, or saved twice: nearly every bit and the colour agree.
const SAME = { bits: 2, colour: 12 };
const CLOSE = { bits: 8, colour: 30 };
const within = (distance, limit) => distance !== null && distance.bits <= limit.bits && distance.colour <= limit.colour;
// One photo at two sizes differs by 24 at most in detail; two guitars shot the same way by 39 or more (measured on captures).
const DETAIL = { side: 100, most: 30 };
const sameDetail = (distance) => distance.detail === null || distance.detail === undefined || distance.detail <= DETAIL.most;

/**
 * The repeats on one page: `{ twice: [src], same: [[src, src]], alike: [[src, src]] }`. `looks` maps a src to its
 * `look()`: without it only names are compared.
 */
export function repeatedPhotos(html, looks = new Map()) {
  const $ = load(html);
  const seen = new Map();
  // The business's own mark stands in on a card for a page with no photo: it is not a photo shown twice.
  const marks = new Set($('header img, footer img').map((_, el) => ($(el).attr('src') ?? '').split('?')[0]).get());
  $('main img').each((_, el) => {
    const src = ($(el).attr('src') ?? '').split('?')[0];
    if (!src || src.startsWith('data:') || marks.has(src)) return;
    const { phone, wide } = shows($, el);
    const count = seen.get(src) ?? { phone: 0, wide: 0 };
    seen.set(src, { phone: count.phone + (phone ? 1 : 0), wide: count.wide + (wide ? 1 : 0) });
  });
  const twice = [...seen].filter(([, count]) => count.phone > 1 || count.wide > 1).map(([src]) => src);
  const same = [];
  const alike = [];
  const srcs = [...seen.keys()];
  for (let i = 0; i < srcs.length; i++) {
    for (let j = i + 1; j < srcs.length; j++) {
      const [a, b] = [seen.get(srcs[i]), seen.get(srcs[j])];
      if (!(a.phone && b.phone) && !(a.wide && b.wide)) continue; // never on one screen together
      const distance = apart(looks.get(srcs[i]), looks.get(srcs[j]));
      // Names are compared only where a file's look is not known: numbered files ("1-11", "1-14") are alike by name alone.
      const unseen = !looks.get(srcs[i]) || !looks.get(srcs[j]);
      if (within(distance, SAME) && sameDetail(distance)) same.push([srcs[i], srcs[j]]);
      else if (within(distance, CLOSE) || (unseen && stem(srcs[i]) === stem(srcs[j]))) alike.push([srcs[i], srcs[j]]);
    }
  }
  return { twice, same, alike };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log('usage: node scripts/check-photos.mjs [--root <build>]   fails a page of the build (default out/) that shows one photo twice');
    process.exit(0);
  }
  const flag = process.argv.indexOf('--root');
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)), flag === -1 ? 'out' : process.argv[flag + 1]);
  if (!existsSync(root)) {
    console.error(`photos: no build at ${root} (run: npm run build)`);
    process.exit(2);
  }
  const walk = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]));
  const pages = walk(root).filter((file) => file.endsWith('.html') && !relative(root, file).startsWith('_next'));
  const html = new Map(pages.map((file) => [file, readFileSync(file, 'utf8')]));
  const looks = new Map();
  for (const text of html.values()) {
    for (const [, src] of text.matchAll(/<img[^>]+src="([^"?]+\.(?:webp|png|jpe?g|avif|gif))/gi)) {
      let file = src;
      try {
        file = decodeURIComponent(src);
      } catch {
        /* Keep the name as written. */
      }
      if (!looks.has(src) && src.startsWith('/') && existsSync(join(root, file))) looks.set(src, await look(join(root, file)));
    }
  }
  let failed = 0;
  let alike = 0;
  for (const file of pages) {
    const path = `/${relative(root, file)}`.replace(/index\.html$/, '');
    const found = repeatedPhotos(html.get(file), looks);
    for (const src of found.twice) console.error(`repeated: ${path} shows ${src} twice`);
    for (const pair of found.same) console.error(`repeated: ${path} shows ${pair.join(' and ')}, which look like one photo under two names`);
    for (const group of found.alike) console.log(`alike:    ${path} shows ${group.join(' and ')}: look whether they are one photo`);
    failed += found.twice.length + found.same.length;
    alike += found.alike.length;
  }
  console.log(`photos: ${pages.length} pages, ${failed} repeated, ${alike} to look at`);
  process.exit(failed ? 1 : 0);
}
