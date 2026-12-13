#!/usr/bin/env node
/**
 * Fails a page of the build that shows one photo twice, under one name or two (compared by a 64-bit fingerprint of its
 * light and dark). Only `main` counts: the logo standing in on cards is no repeat, nor is a logo in a badge row
 * (`data-badges`: the home hero's beside a badges block's), nor an article author's face by the byline and in the box
 * at its end (`data-author`), and copies that never show together (phone and wide) are one. Near matches, lookalikes in a product grid (makers shoot products alike) and alts that differ across pages are
 * listed to look at, never failing. Crops and flat images are not found.
 *
 * It also fails a picture of the site's own a page draws (img, srcset, an image preload, a style's url()) that is not
 * WebP, or is wider than any screen draws it, or than its srcset says: `npm run build` serves each as WebP at the widths
 * the page asks for (scripts/sized-images.mjs), so one that isn't came some other way.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { load } from 'cheerio';
import sharp from 'sharp';

const WIDER = /(^|\s)(sm|md|lg|xl|2xl):(block|flex|grid|inline-block|inline-flex)(\s|$)/;
const NARROW_ONLY = /(^|\s)(sm|md|lg|xl|2xl):hidden(\s|$)/;
const HIDDEN = /(^|\s)hidden(\s|$)/;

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

/** 64 bits, one per step from a pixel to its right-hand neighbour on a 9 by 8 copy, and the copy's average colour. */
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
 * `{ bits (0 to 64), colour (0 to 441), detail (0 to 255, on a 32 by 32 grey copy) }`, or null where they can't be
 * compared.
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

const SELLS = /add to (cart|bag|basket)|wish ?list/i;
const PRICE = /[$£€]\s?\d/;

function sells($, card) {
  const controls = card.find('button, a').map((_, node) => `${$(node).text()} ${$(node).attr('aria-label') ?? ''}`).get().join(' ');
  return SELLS.test(controls) || (PRICE.test(card.text()) && card.find('a[href*="/product"]').length > 0);
}

const grids = new WeakMap();

/**
 * Inside `data-area="products"`, or on a card in a grid where at least half the cards sell. An out-of-stock card, with
 * no button, is still in its grid.
 */
export function inProductGrid($, el) {
  if ($(el).closest('[data-area="products"]').length) return true;
  let card = $(el);
  for (let depth = 0; depth < 8; depth += 1) {
    const parent = card.parent();
    if (!parent.length || parent.is('main, body')) return false;
    const cards = parent.children().filter((_, child) => $(child).is('img') || $(child).find('img').length > 0);
    if (cards.length > 1) {
      // A product's own page, with its title, is not a card in a grid.
      if (card.find('h1').length) return false;
      if (!grids.has(parent[0])) grids.set(parent[0], cards.filter((_, child) => sells($, $(child))).length * 2 >= cards.length);
      return grids.get(parent[0]);
    }
    card = parent;
  }
  return false;
}

/** `{ twice, same, alike, products }`. Without `looks` (src -> look()) only names are compared. */
export function repeatedPhotos(html, looks = new Map()) {
  const $ = load(html);
  const seen = new Map();
  // The business's own mark stands in on a card for a page with no photo: it is not a photo shown twice.
  const marks = new Set($('header img, footer img').map((_, el) => ($(el).attr('src') ?? '').split('?')[0]).get());
  $('main img').each((_, el) => {
    const src = ($(el).attr('src') ?? '').split('?')[0];
    if (!src || src.startsWith('data:') || marks.has(src) || $(el).closest('[data-badges]').length || $(el).is('[data-author]')) return;
    const { phone, wide } = shows($, el);
    const count = seen.get(src) ?? { phone: 0, wide: 0, product: true };
    seen.set(src, { phone: count.phone + (phone ? 1 : 0), wide: count.wide + (wide ? 1 : 0), product: count.product && inProductGrid($, el) });
  });
  const twice = [...seen].filter(([, count]) => count.phone > 1 || count.wide > 1).map(([src]) => src);
  const same = [];
  const alike = [];
  const products = [];
  const srcs = [...seen.keys()];
  for (let i = 0; i < srcs.length; i++) {
    for (let j = i + 1; j < srcs.length; j++) {
      const [a, b] = [seen.get(srcs[i]), seen.get(srcs[j])];
      if (!(a.phone && b.phone) && !(a.wide && b.wide)) continue; // never on one screen together
      const distance = apart(looks.get(srcs[i]), looks.get(srcs[j]));
      // Names are compared only where a file's look is not known: numbered files ("1-11", "1-14") are alike by name alone.
      const unseen = !looks.get(srcs[i]) || !looks.get(srcs[j]);
      if (within(distance, SAME) && sameDetail(distance)) (a.product && b.product ? products : same).push([srcs[i], srcs[j]]);
      else if (within(distance, CLOSE) || (unseen && stem(srcs[i]) === stem(srcs[j]))) alike.push([srcs[i], srcs[j]]);
    }
  }
  return { twice, same, alike, products };
}

const tidy = (alt) => alt.replace(/\s+/g, ' ').trim();
const nameKey = (src) => stem(src).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').replace(/(-\d+(x\d*)?)+$/, '');

/** `shared`: one alt on different photos; `split`: one file given different alts. Copies of one photo are one photo. */
export function altsAcrossPages(pages, looks = new Map()) {
  const photosOf = new Map();
  const altsOf = new Map();
  for (const { path, html } of pages) {
    const $ = load(html);
    const marks = new Set($('header img, footer img').map((_, el) => ($(el).attr('src') ?? '').split('?')[0]).get());
    $('main img').each((_, el) => {
      const src = ($(el).attr('src') ?? '').split('?')[0];
      const alt = tidy($(el).attr('alt') ?? '');
      if (!src || src.startsWith('data:') || marks.has(src) || !alt) return;
      const key = alt.toLowerCase();
      if (!photosOf.has(key)) photosOf.set(key, { alt, srcs: new Map() });
      const srcs = photosOf.get(key).srcs;
      srcs.set(src, (srcs.get(src) ?? new Set()).add(path));
      if (!altsOf.has(src)) altsOf.set(src, new Map());
      const alts = altsOf.get(src);
      alts.set(alt, (alts.get(alt) ?? new Set()).add(path));
    });
  }
  // Copies of one photo (two sizes, or one saved twice) count as one photo: by look, else by name where a file's look
  // is not known (a picture still on the original's servers beside its copy in /images/).
  const onePhoto = (a, b) => {
    if (looks.get(a) && looks.get(b)) {
      const distance = apart(looks.get(a), looks.get(b));
      return within(distance, SAME) && sameDetail(distance);
    }
    const [x, y] = [nameKey(a), nameKey(b)].sort((p, q) => p.length - q.length);
    return x === y || y.startsWith(`${x}-`);
  };
  const shared = [];
  for (const { alt, srcs } of photosOf.values()) {
    const photos = [];
    for (const [src, on] of srcs) {
      const copy = photos.find((photo) => photo.copies.some((other) => onePhoto(src, other)));
      if (copy) {
        copy.copies.push(src);
        for (const page of on) copy.pages.add(page);
      } else photos.push({ src, copies: [src], pages: new Set(on) });
    }
    if (photos.length > 1) shared.push({ alt, photos: photos.map(({ src, pages }) => ({ src, pages: [...pages] })) });
  }
  const split = [];
  for (const [src, alts] of altsOf) {
    if (alts.size > 1) split.push({ src, alts: [...alts].map(([alt, on]) => ({ alt, pages: [...on] })) });
  }
  return { shared, split };
}

/** The widest a served picture needs to be: a full-width photo on a large screen (next.config.ts's largest size). */
export const SERVED_MAX = 1920;
const RASTER = /\.(jpe?g|png|gif|avif|tiff?|bmp|webp)$/i;

/** The pictures a page draws: <img> and <source> src and srcset, an image preload, and url() in a style attribute. */
export function drawnPictures(html) {
  const $ = load(html);
  const found = [];
  const add = (url, how, descriptor) => url && !url.startsWith('data:') && found.push({ url, how, ...(descriptor ? { descriptor } : {}) });
  const set = (value, how) => {
    for (const part of (value ?? '').split(/,\s+/)) {
      const [url, descriptor] = part.trim().split(/\s+/);
      add(url, how, descriptor);
    }
  };
  $('img, source').each((_, el) => {
    add($(el).attr('src'), 'src');
    set($(el).attr('srcset'), 'srcset');
  });
  $('link[rel="preload"][as="image"]').each((_, el) => {
    add($(el).attr('href'), 'preload');
    set($(el).attr('imagesrcset'), 'preload');
  });
  $('[style*="url("]').each((_, el) => {
    for (const [, url] of ($(el).attr('style') ?? '').matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) add(url, 'style');
  });
  return found;
}

/**
 * The site's own raster pictures a page draws that are not WebP, wider than SERVED_MAX, or wider than their srcset
 * says (a browser picking by the label would fetch more than it needs). `sizeOf(path)` gives a file's width, or null.
 */
export async function servedProblems(pages, sizeOf) {
  const problems = [];
  for (const { path, html } of pages) {
    const seen = new Set();
    for (const { url, how, descriptor } of drawnPictures(html)) {
      let address;
      try {
        address = new URL(url, 'http://site/');
      } catch {
        continue;
      }
      if (address.host !== 'site' || !RASTER.test(address.pathname)) continue;
      const file = address.pathname;
      const key = `${file}|${descriptor ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!/\.webp$/i.test(file)) {
        problems.push({ path, url: file, why: `is not WebP (${how})` });
        continue;
      }
      const width = await sizeOf(file);
      if (!width) continue;
      if (width > SERVED_MAX) problems.push({ path, url: file, why: `is ${width}px wide, more than any screen draws it (${SERVED_MAX}px at most)` });
      else if (/^\d+w$/.test(descriptor ?? '') && width > parseInt(descriptor, 10) * 1.05 + 2) problems.push({ path, url: file, why: `is ${width}px wide but its srcset says ${descriptor}` });
    }
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log('usage: node scripts/check-photos.mjs [--root <build>]   fails a page of the build (default out/) that shows one photo twice, or draws a picture of its own that is not WebP or is too wide; lists photos and alts to look at');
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
  const widths = new Map();
  const widthOf = async (src) => {
    if (!widths.has(src)) {
      let name = src;
      try {
        name = decodeURIComponent(src);
      } catch {
        /* Keep the name as written. */
      }
      const file = join(root, name);
      widths.set(src, existsSync(file) ? ((await sharp(file).metadata().catch(() => ({}))).width ?? null) : null);
    }
    return widths.get(src);
  };
  const served = await servedProblems(pages.map((file) => ({ path: `/${relative(root, file)}`.replace(/index\.html$/, ''), html: html.get(file) })), widthOf);
  for (const problem of served) console.error(`served:   ${problem.path} ${problem.url} ${problem.why}`);
  failed += served.length;
  const pathOf = (file) => `/${relative(root, file)}`.replace(/index\.html$/, '');
  for (const file of pages) {
    const path = pathOf(file);
    const found = repeatedPhotos(html.get(file), looks);
    for (const src of found.twice) console.error(`repeated: ${path} shows ${src} twice`);
    for (const pair of found.same) console.error(`repeated: ${path} shows ${pair.join(' and ')}, which look like one photo under two names`);
    for (const group of found.alike) console.log(`alike:    ${path} shows ${group.join(' and ')}: look whether they are one photo`);
    for (const pair of found.products) console.log(`products: ${path} shows ${pair.join(' and ')} in a product grid, which look alike: look whether two products show one photo`);
    failed += found.twice.length + found.same.length;
    alike += found.alike.length + found.products.length;
  }
  const short = (on) => `${on.slice(0, 3).join(' ')}${on.length > 3 ? ` +${on.length - 3}` : ''}`;
  const alts = altsAcrossPages(pages.map((file) => ({ path: pathOf(file), html: html.get(file) })), looks);
  for (const { alt, photos } of alts.shared) {
    console.log(`alt:      "${alt}" is the alt of ${photos.length} different photos: ${photos.map((photo) => `${photo.src} (${short(photo.pages)})`).join(', ')}: look whether it was copied`);
  }
  for (const { src, alts: given } of alts.split) {
    console.log(`alts:     ${src} has ${given.length} alts: ${given.map((entry) => `"${entry.alt}" (${short(entry.pages)})`).join(', ')}: look whether one alt fits it everywhere`);
  }
  alike += alts.shared.length + alts.split.length;
  console.log(`photos: ${pages.length} pages, ${failed - served.length} repeated, ${served.length} served too large or not WebP, ${alike} to look at`);
  process.exit(failed ? 1 : 0);
}
