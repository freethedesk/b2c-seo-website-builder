#!/usr/bin/env node
/**
 * Contact sheets of every photo the built site shows, numbered, with a list of each photo's alts and pages: so an alt
 * can be checked against its photo in a few looks, not one file at a time.
 *
 *   node scripts/sheet.mjs [--root <build>] [--out <folder>]     default out/ and .look/sheets/
 *
 *   <folder>/sheet-1.jpg, ...   twelve photos a sheet, each under its number
 *   <folder>/photos.txt         each number's file, the alts it is shown with, and its pages
 *
 *   node scripts/sheet.mjs --capture [--out <folder>]            the original's images, before anything is written
 *
 *   <folder>/sheet-1.jpg, ...   twenty images a sheet (default .look/photo-sheets/)
 *   <folder>/list.txt           each number's file, its size, the original pages it is on and the alt it had there
 *
 * Every size of one picture is one entry, under its largest file: a WordPress `-1024x768`, a Duda `-1920w`, a Webflow
 * `-p-500`, a resize query, a Wix transform. The logo (capture/logo.json's `chosen`, else its `best`) never opens a
 * page, at whatever size a page shows it.
 *
 * An image under 100px on its longer side (an icon, a bullet) is listed and not drawn. Nor is one that is only on
 * pages `--skip <pattern>` matches (a shop's product pages: `--skip "/products/|/collections/"`), which a catalogue
 * of thousands needs. `--placed` leaves out an image that is on no saved page. `--except photos.txt` leaves out the
 * images that file already describes, so a full build after a preview looks only at the new ones.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { load } from 'cheerio';
import sharp from 'sharp';

import { fileKey, pictureKey } from './capture/images.mjs';
import { logoOf } from './capture/logo.mjs';

const COLUMNS = 4;
const ROWS = 3;
const CELL = { width: 360, photo: 270, label: 34 };
const PHOTO = /^\/(?!_next\/).+\.(webp|png|jpe?g|avif|gif)$/i;

/** Every photo the pages show: its address, the alts it is given and the pages it is on, in the order first met. */
export function photosOf(pages) {
  const photos = new Map();
  for (const { path, html } of pages) {
    const $ = load(html);
    $('[inert]').remove(); // a carousel's copy of its own cards
    $('img[src]').each((_, el) => {
      const src = ($(el).attr('src') ?? '').split('?')[0];
      if (!PHOTO.test(src)) return;
      const photo = photos.get(src) ?? { src, alts: new Set(), pages: new Set() };
      photo.alts.add(($(el).attr('alt') ?? '').trim());
      photo.pages.add(path);
      photos.set(src, photo);
    });
  }
  return [...photos.values()];
}

/** The list that goes with the sheets: a number for each photo, then its alts and pages. */
export function listOf(photos) {
  return photos
    .map((photo, at) => {
      const alts = [...photo.alts].map((alt) => `    alt: ${alt ? JSON.stringify(alt) : '(none: decoration)'}`);
      return [`${at + 1}. ${photo.src}`, ...alts, `    pages: ${[...photo.pages].join(' ')}`].join('\n');
    })
    .join('\n');
}

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** A page's opening photo is at least this wide: smaller is a tile or a portrait, not a page's opening. */
export const OPENING_WIDTH = 900;

/**
 * The original's images from the capture: each picture once, with its size, the pages it is on and its alts
 * there. A picture saved at several sizes is one entry, under its largest file, on every page any size is on: sizes
 * are known by their address (pictureKey: any host, query or Wix transform) or by their file's name (fileKey: a
 * WordPress `-1024x768`, a Duda `-1920w`, a Webflow `-p-500`).
 * `opens` is the pages it opened: the first photo at least OPENING_WIDTH wide (its largest size) that comes before
 * the page's second main heading, not hidden, not in the footer, and not the logo. A slider's is its first slide.
 * `logo` is logo.json's logo (logoOf), or its file name: every size of it is the logo.
 */
export function capturedPhotos(images, pages, { logo = null } = {}) {
  const files = new Map();
  const keys = new Map(); // a picture's key -> the files saved for it
  for (const [address, image] of Object.entries(images)) {
    if (!image?.file) continue;
    if (!files.has(image.file)) files.set(image.file, { src: `/${image.file}`, file: image.file, width: image.width ?? 0, height: image.height ?? 0, alts: new Set(), pages: new Set(), opens: new Set() });
    for (const key of [`a ${pictureKey(address)}`, `f ${fileKey(image.file)}`]) {
      if (!keys.has(key)) keys.set(key, new Set());
      keys.get(key).add(image.file);
    }
  }
  for (const page of pages) {
    for (const piece of page.pieces ?? []) {
      const photo = piece.role === 'img' && piece.file ? files.get(piece.file) : null;
      if (!photo) continue;
      photo.pages.add(page.url);
      if (piece.alt?.trim()) photo.alts.add(piece.alt.trim());
    }
  }
  // Files that share a key are one picture, and so is everything joined through them.
  const root = new Map([...files.keys()].map((file) => [file, file]));
  const find = (file) => (root.get(file) === file ? file : find(root.get(file)));
  for (const group of keys.values()) {
    const [first, ...rest] = [...group].map(find);
    for (const other of rest) if (other !== first) root.set(other, first);
  }
  const groups = new Map();
  for (const file of files.keys()) {
    if (!groups.has(find(file))) groups.set(find(file), []);
    groups.get(find(file)).push(files.get(file));
  }
  const pictures = [];
  const pictureOf = new Map(); // any saved size -> its picture
  for (const sizes of groups.values()) {
    const large = sizes.reduce((best, photo) => (photo.width * photo.height > best.width * best.height ? photo : best));
    for (const other of sizes) {
      if (other === large) continue;
      for (const page of other.pages) large.pages.add(page);
      for (const alt of other.alts) large.alts.add(alt);
      large.copies = [...(large.copies ?? []), other.file];
    }
    pictures.push(large);
    for (const photo of sizes) pictureOf.set(photo.file, large);
  }
  const mark = typeof logo === 'string' ? { file: logo } : logo;
  const logoKey = mark?.src ? `a ${pictureKey(mark.src)}` : null;
  const logoFiles = new Set([mark?.file, ...(keys.get(logoKey) ?? [])].filter(Boolean));
  const logoPicture = new Set([...logoFiles].map((file) => pictureOf.get(file)).filter(Boolean));
  for (const page of pages) {
    let headings = 0;
    for (const piece of page.pieces ?? []) {
      if (/^h[12]$/.test(piece.role) && piece.region !== 'footer' && !piece.hidden && ++headings === 2) break;
      const picture = piece.role === 'img' && piece.file ? pictureOf.get(piece.file) : null;
      if (!picture || piece.hidden || piece.region === 'footer' || logoFiles.has(piece.file) || logoPicture.has(picture) || picture.width < OPENING_WIDTH) continue;
      picture.opens.add(page.url);
      break;
    }
  }
  return pictures;
}

/** The files a photos.txt already describes: the first field of each line. */
export function described(text) {
  return new Set(String(text ?? '').split('\n').map((line) => line.split(' | ')[0].trim()).filter((file) => file && !file.startsWith('#')));
}

/**
 * Which of the original's images go on the sheets: not an icon (`small`), not one only on pages `skip` matches or on
 * no saved page with `placed` (`skipped`), and not one `known` already describes under any of its sizes (`done`).
 */
export function toDraw(all, { skip = null, placed = false, known = new Set() } = {}) {
  const small = all.filter((photo) => Math.max(photo.width, photo.height) > 0 && Math.max(photo.width, photo.height) < 100);
  const rest = all.filter((photo) => !small.includes(photo));
  const skipped = rest.filter((photo) => (photo.pages.size ? skip && [...photo.pages].every((page) => skip.test(page)) : placed));
  const done = rest.filter((photo) => !skipped.includes(photo) && [photo.file, ...(photo.copies ?? [])].some((file) => known.has(file)));
  return { small, skipped, done, drawn: rest.filter((photo) => !skipped.includes(photo) && !done.includes(photo)) };
}

/** The list that goes with the capture's sheets. `drawn` numbers the images on the sheets; the rest are too small. */
export function capturedList(drawn, small, skipped = [], total = 0, done = 0) {
  const path = (address) => {
    try {
      const url = new URL(address);
      return `${decodeURI(url.pathname)}${url.search}`;
    } catch {
      return address;
    }
  };
  const line = (photo) => {
    // Every page it is on, as paths: a writer picks a page's photos by them. One on most pages says so instead.
    const listed = (urls) => {
      const pages = [...urls].map(path);
      return total > 5 && pages.length >= total * 0.8 ? `every page (${pages.length} of ${total})` : pages.length > 14 ? `${pages.slice(0, 12).join(' ')} and ${pages.length - 12} more pages` : pages.join(' ');
    };
    const where = photo.pages.size ? listed(photo.pages) : '(on no saved page)';
    const alts = [...photo.alts].slice(0, 2).map((alt) => JSON.stringify(alt)).join(' / ');
    const copies = photo.copies?.length ? ` | the largest of ${photo.copies.length + 1} sizes` : '';
    const opens = photo.opens?.size ? ` | opens: ${listed(photo.opens)}` : '';
    return `${photo.file} | ${photo.width}x${photo.height} | on: ${where}${opens}${alts ? ` | alt there: ${alts}` : ''}${copies}`;
  };
  const lines = drawn.map((photo, at) => `${at + 1}. ${line(photo)}`);
  if (small.length) lines.push('', 'Not drawn (under 100px: icons and bullets):', ...small.map((photo) => `- ${line(photo)}`));
  if (skipped.length) lines.push('', `Not drawn (${skipped.length}: only on pages left out with --skip, or on no saved page):`, ...skipped.slice(0, 400).map((photo) => `- ${line(photo)}`));
  if (done) lines.push('', `Not drawn: ${done} already described (--except).`);
  return lines.join('\n');
}

/** One numbered sheet of `photos` (each `src` a path under `root`), written to `file`. */
export async function sheet(photos, first, root, file, grid = { columns: COLUMNS, cell: CELL }) {
  const { columns: COLUMNS, cell: CELL } = grid;
  const height = CELL.photo + CELL.label;
  const rows = Math.ceil(photos.length / COLUMNS);
  const layers = [];
  const labels = [];
  for (const [at, photo] of photos.entries()) {
    const left = (at % COLUMNS) * CELL.width;
    const top = Math.floor(at / COLUMNS) * height;
    const name = photo.src.split('/').pop();
    const most = Math.floor(CELL.width / 10.5);
    labels.push(`<text x="${left + 8}" y="${top + CELL.photo + Math.min(23, CELL.label - 8)}" font-family="Arial, sans-serif" font-size="14"><tspan font-weight="700" font-size="18">${first + at}</tspan>  ${escape(name.length > most ? `${name.slice(0, most - 1)}…` : name)}</text>`);
    const source = join(root, decodeURIComponent(photo.src));
    if (!existsSync(source)) continue;
    const input = await sharp(source, { animated: false })
      .resize(CELL.width - 8, CELL.photo - 8, { fit: 'contain', background: '#e5e7eb' })
      .flatten({ background: '#e5e7eb' })
      .toBuffer();
    layers.push({ input, left: left + 4, top: top + 4 });
  }
  const width = COLUMNS * CELL.width;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${rows * height}">${labels.join('')}</svg>`;
  await sharp({ create: { width, height: rows * height, channels: 3, background: '#ffffff' } })
    .composite([...layers, { input: Buffer.from(svg), left: 0, top: 0 }])
    .jpeg({ quality: 82 })
    .toFile(file);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const project = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const arg = (name, fallback) => {
    const at = process.argv.indexOf(`--${name}`);
    return at === -1 ? fallback : process.argv[at + 1];
  };
  if (process.argv.includes('--help')) {
    console.log('usage: node scripts/sheet.mjs [--root <build>] [--out <folder>]   contact sheets of the built site\'s photos (default out/ -> .look/sheets/)\n       node scripts/sheet.mjs --capture [--out <folder>] [--skip <pattern>] [--placed] [--except photos.txt]   contact sheets of the original\'s images (capture/images/ -> .look/photo-sheets/)');
    process.exit(0);
  }
  if (process.argv.includes('--capture')) {
    const capture = join(project, 'capture');
    if (!existsSync(join(capture, 'images.json'))) {
      console.error('sheet: no capture/images.json (run the capture first)');
      process.exit(2);
    }
    const out = resolve(project, arg('out', '.look/photo-sheets'));
    const pagesDir = join(capture, 'pages');
    const pages = readdirSync(pagesDir).filter((name) => name.endsWith('.json')).map((name) => JSON.parse(readFileSync(join(pagesDir, name), 'utf8')));
    const images = JSON.parse(readFileSync(join(capture, 'images.json'), 'utf8'));
    // The logo someone confirmed (logo.json's `chosen`), else the capture's guess: never a page's opening photo.
    const logo = logoOf(existsSync(join(capture, 'logo.json')) ? JSON.parse(readFileSync(join(capture, 'logo.json'), 'utf8')) : null);
    const all = capturedPhotos(images, pages, { logo }).filter((photo) => existsSync(join(capture, 'images', photo.file)));
    const exceptFile = arg('except', '') ? resolve(project, arg('except', '')) : null;
    const { small, skipped, done, drawn } = toDraw(all, {
      skip: arg('skip', '') ? new RegExp(arg('skip', '')) : null,
      placed: process.argv.includes('--placed'),
      known: described(exceptFile && existsSync(exceptFile) ? readFileSync(exceptFile, 'utf8') : ''),
    });
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    const grid = { columns: 5, cell: { width: 300, photo: 225, label: 30 } };
    const each = 20;
    for (let at = 0; at < drawn.length; at += each) {
      await sheet(drawn.slice(at, at + each), at + 1, join(capture, 'images'), join(out, `sheet-${at / each + 1}.jpg`), grid);
    }
    writeFileSync(join(out, 'list.txt'), `${capturedList(drawn, small, skipped, pages.length, done.length)}\n`);
    console.log(`sheet: ${drawn.length} of the original's images on ${Math.ceil(drawn.length / each)} sheets -> ${relative(project, out)}/ (list.txt gives each one's size and pages${small.length ? `; ${small.length} icons listed, not drawn` : ''}${skipped.length ? `; ${skipped.length} left out with --skip` : ''}${done.length ? `; ${done.length} already in ${arg('except', '')}` : ''})`);
    process.exit(0);
  }
  const root = resolve(project, arg('root', 'out'));
  const out = resolve(project, arg('out', '.look/sheets'));
  if (!existsSync(root)) {
    console.error(`sheet: no build at ${root} (run: npm run build)`);
    process.exit(2);
  }
  const walk = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]));
  const SKIP = /^(404|_not-found|_next)(\/|\.html|$)/;
  const pages = walk(root)
    .filter((file) => file.endsWith('.html') && !SKIP.test(relative(root, file)))
    .map((file) => ({ path: `/${relative(root, file).split('\\').join('/')}`.replace(/(^|\/)index\.html$/, '$1'), html: readFileSync(file, 'utf8') }))
    .sort((a, b) => a.path.localeCompare(b.path));
  const photos = photosOf(pages);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const each = COLUMNS * ROWS;
  for (let at = 0; at < photos.length; at += each) {
    await sheet(photos.slice(at, at + each), at + 1, root, join(out, `sheet-${at / each + 1}.jpg`));
  }
  writeFileSync(join(out, 'photos.txt'), `${listOf(photos)}\n`);
  console.log(`sheet: ${photos.length} photos on ${Math.ceil(photos.length / each)} sheets -> ${relative(project, out)}/ (photos.txt lists each one's alts and pages)`);
}
