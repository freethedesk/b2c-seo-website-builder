#!/usr/bin/env node
/**
 * Stock photos from Openverse, for a page the business has no usable photo for. On trial: no step of the run uses it
 * yet (ROADMAP.md). Only CC0 and the public domain mark are taken, and each photo's source page, creator and licence
 * go in photos.txt beside what it shows. Openverse is used anonymously: no account, no key.
 *
 *   node scripts/stock.mjs search "<words>" [--all-sources]
 *       -> .look/stock/sheet-1.jpg ...   the results, numbered, to look at (a logo or a watermark rules one out)
 *          .look/stock/list.txt          each number's source, size at the source, licence, title, creator and page
 *   node scripts/stock.mjs get <number | id> --shows "<what it shows>"
 *       -> capture/images/stock-<name>.webp, its record in capture/images.json, and its line in photos.txt:
 *          <file> | <size> | stock | <use> | <what it shows> | source: <page> | by: <creator> | licence: <licence>
 *
 * A search looks at StockSnap, rawpixel and Wikimedia Commons, where most usable modern photos are (`--all-sources`:
 * everywhere, mostly old scans). Openverse's own copy of a photo is about 1000px wide, so `get` fetches the
 * original from the photo's own page where its source allows that with no account (Wikimedia Commons, StockSnap),
 * and otherwise grades Openverse's copy by its real size: `body` at most. Anonymous use is limited to about 100
 * searches a minute and 1,000 a day.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { load } from 'cheerio';
import sharp from 'sharp';

import { get } from './capture/net.mjs';
import { sheet } from './sheet.mjs';

const API = 'https://api.openverse.org/v1/images/';
export const LICENCES = { cc0: 'CC0 1.0', pdm: 'Public Domain Mark 1.0' };
export const SOURCES = ['stocksnap', 'rawpixel', 'wikimedia'];

/** The search's address: CC0 and the public domain mark only, from the sources that hold usable photos. */
export function searchUrl(words, { allSources = false } = {}) {
  const params = new URLSearchParams({ q: words, license: Object.keys(LICENCES).join(','), page_size: '20', mature: 'false' });
  if (!allSources) params.set('source', SOURCES.join(','));
  return `${API}?${params}`;
}

/** The results worth a look: a licence we take (checked again, whatever was asked), and not known to be under 600px wide. */
export const usable = (results) => (results ?? []).filter((result) => LICENCES[result.license] && !(result.width > 0 && result.width < 600));

/** A result's line in list.txt. */
export function listLine(n, result) {
  return `${n}. ${result.id} | ${result.source} | ${result.width ? `${result.width}x${result.height} at the source` : 'size not given'} | ${LICENCES[result.license]} | "${(result.title ?? '').trim()}" | by ${result.creator ?? 'unknown'} | ${result.foreign_landing_url}`;
}

/** The Wikimedia Commons API address that gives a photo's original, and a copy 2400px wide. Null for another page. */
export function commonsQuery(landing) {
  let url;
  try {
    url = new URL(landing);
  } catch {
    return null;
  }
  if (!/(^|\.)wikimedia\.org$/.test(url.hostname)) return null;
  const params = new URLSearchParams({ action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url|size|mime', iiurlwidth: '2400' });
  const title = /^\/wiki\/(File:.+)$/.exec(url.pathname)?.[1];
  if (url.searchParams.get('curid')) params.set('pageids', url.searchParams.get('curid'));
  else if (title) params.set('titles', decodeURIComponent(title));
  else return null;
  return `https://commons.wikimedia.org/w/api.php?${params}`;
}

/** Where a photo's own page offers larger files of it: its share image, its download links and its images. */
export function candidatesFrom(html, base) {
  const $ = load(html);
  const found = [];
  const add = (href) => {
    try {
      const url = new URL(href, base).href;
      if (/^https?:/.test(url) && !found.includes(url)) found.push(url);
    } catch {
      /* not an address */
    }
  };
  $('meta[property="og:image"], meta[name="twitter:image"]').each((_, el) => add($(el).attr('content') ?? ''));
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    if (/download/i.test(href) || /\.(jpe?g|png|webp)(\?|$)/i.test(href)) add(href);
  });
  $('img[srcset]').each((_, el) => {
    const widest = ($(el).attr('srcset') ?? '').split(',').map((part) => part.trim().split(/\s+/)).sort((a, b) => parseInt(b[1] ?? '0', 10) - parseInt(a[1] ?? '0', 10))[0];
    if (widest?.[0]) add(widest[0]);
  });
  return found;
}

/** Two sizes of one picture have the same shape. */
export const sameShape = (a, b) => a.width > 0 && b.width > 0 && Math.abs(a.width / a.height - b.width / b.height) <= 0.02 * (a.width / a.height);

/** What a photo is fit for, by its real width (as agents/photos.md grades the original's). */
export const useFor = (width) => (width >= 1200 ? 'hero' : width >= 600 ? 'body' : 'small');

/** photos.txt with `line` in place of the one for the same file, or at its end. */
export function withLine(text, line) {
  const file = line.split(' | ')[0];
  const lines = String(text ?? '').replace(/\n+$/, '').split('\n').filter((entry) => entry.split(' | ')[0].trim() !== file);
  return `${[...(lines.join('') ? lines : []), line].join('\n')}\n`;
}

/** Reads an image's size, or null where the bytes are not one. */
async function sizeOf(bytes) {
  try {
    const meta = await sharp(bytes, { failOn: 'none' }).metadata();
    return meta.width ? { width: meta.width, height: meta.height } : null;
  } catch {
    return null;
  }
}

/** The best file of a photo: its original from its own page where the source allows it, else Openverse's copy. */
async function bestFile(record) {
  const listed = await get(record.url, {});
  const copy = listed.ok ? { bytes: listed.bytes, size: await sizeOf(listed.bytes), from: record.url } : null;
  const shape = copy?.size ?? { width: record.width, height: record.height };
  const query = commonsQuery(record.foreign_landing_url);
  let candidates = [];
  if (query) {
    const res = await get(query, { accept: 'application/json' });
    const info = res.ok ? Object.values(JSON.parse(res.bytes.toString('utf8')).query?.pages ?? {})[0]?.imageinfo?.[0] : null;
    if (info) candidates = [info.thumburl, info.url].filter(Boolean);
  } else if (record.source === 'stocksnap') {
    const page = await get(record.foreign_landing_url, { accept: 'text/html' });
    if (page.ok) candidates = candidatesFrom(page.bytes.toString('utf8'), page.url).slice(0, 8);
  }
  let best = copy;
  for (const url of candidates) {
    const res = await get(url, {});
    const size = res.ok ? await sizeOf(res.bytes) : null;
    if (size && sameShape(size, shape) && size.width > (best?.size?.width ?? 0)) best = { bytes: res.bytes, size, from: url };
    if (best?.size?.width >= 2400) break;
  }
  return best;
}

/** Saves a stock photo into the capture and writes its line in photos.txt. Returns the line. */
export async function saveStock(project, record, bytes, shows) {
  const stem = `stock-${(record.title ?? 'photo').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'photo'}-${String(record.id).slice(0, 6)}`;
  const { data, info } = await sharp(bytes, { failOn: 'none' }).rotate().resize({ width: 2400, withoutEnlargement: true }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
  const file = `${stem}.webp`;
  mkdirSync(join(project, 'capture/images'), { recursive: true });
  writeFileSync(join(project, 'capture/images', file), data);
  const recordsFile = join(project, 'capture/images.json');
  const records = existsSync(recordsFile) ? JSON.parse(readFileSync(recordsFile, 'utf8')) : {};
  const licence = LICENCES[record.license];
  records[record.foreign_landing_url] = { file, width: info.width, height: info.height, stock: { page: record.foreign_landing_url, creator: record.creator ?? null, licence } };
  writeFileSync(recordsFile, `${JSON.stringify(records, null, 1)}\n`);
  const line = [file, `${info.width}x${info.height}`, 'stock', useFor(info.width), shows.replace(/\s*\|\s*/g, ', ').trim(), `source: ${record.foreign_landing_url}`, `by: ${record.creator ?? 'unknown'}`, `licence: ${licence}`].join(' | ');
  const photos = join(project, 'photos.txt');
  writeFileSync(photos, withLine(existsSync(photos) ? readFileSync(photos, 'utf8') : '', line));
  return line;
}

const json = async (url) => {
  const res = await get(url, { accept: 'application/json' });
  if (!res.ok) throw new Error(`Openverse said ${res.error ?? res.status}${res.status === 429 ? ' (too many requests: wait, then try again)' : ''}`);
  return JSON.parse(res.bytes.toString('utf8'));
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || !['search', 'get'].includes(args[0])) {
    console.log('usage: node scripts/stock.mjs search "<words>" [--all-sources]   CC0 and public-domain photos from Openverse, on numbered sheets in .look/stock/\n       node scripts/stock.mjs get <number | id> --shows "<what it shows>"   one of them into capture/images/, with its source, creator and licence in photos.txt');
    process.exit(args.includes('--help') ? 0 : 2);
  }
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const project = resolve(option('--project') ?? fileURLToPath(new URL('..', import.meta.url)));
  const out = join(project, '.look/stock');
  try {
    if (args[0] === 'search') {
      const words = args[1];
      if (!words || words.startsWith('--')) throw new Error('give the words to search for');
      const found = await json(searchUrl(words, { allSources: args.includes('--all-sources') }));
      const results = usable(found.results);
      rmSync(out, { recursive: true, force: true });
      mkdirSync(join(out, 'thumbs'), { recursive: true });
      const drawn = [];
      for (const [at, result] of results.entries()) {
        // Openverse's thumbnail, else the file it lists, where the thumbnail fails upstream.
        let thumb = await get(result.thumbnail);
        if (!thumb.ok || !(await sizeOf(thumb.bytes))) thumb = await get(result.url);
        const name = `${at + 1}-${result.source}.jpg`;
        if (thumb.ok && (await sizeOf(thumb.bytes))) writeFileSync(join(out, 'thumbs', name), thumb.bytes);
        drawn.push({ src: `/${name}` });
      }
      const each = 20;
      for (let at = 0; at < drawn.length; at += each) {
        await sheet(drawn.slice(at, at + each), at + 1, join(out, 'thumbs'), join(out, `sheet-${at / each + 1}.jpg`), { columns: 5, cell: { width: 300, photo: 225, label: 30 } });
      }
      writeFileSync(join(out, 'results.json'), `${JSON.stringify({ words, results }, null, 1)}\n`);
      writeFileSync(join(out, 'list.txt'), `${results.map((result, at) => listLine(at + 1, result)).join('\n')}\n`);
      console.log(`stock: ${results.length} of ${found.results?.length ?? 0} results (of ${found.result_count ?? 0} found) for "${words}" on ${Math.ceil(results.length / each)} sheets -> ${relative(project, out)}/ (list.txt gives each one's source, licence and page)`);
    } else {
      const which = args[1];
      const shows = option('--shows');
      if (!which) throw new Error('give the photo: its number on the sheet, or its Openverse id');
      if (!shows) throw new Error('say what the photo shows (--shows "..."): it is its line in photos.txt');
      const listed = /^\d+$/.test(which) && existsSync(join(out, 'results.json')) ? JSON.parse(readFileSync(join(out, 'results.json'), 'utf8')).results[Number(which) - 1] : null;
      const record = await json(`${API}${encodeURIComponent(listed?.id ?? which)}/`);
      if (!LICENCES[record.license]) throw new Error(`${record.id} is ${record.license}, not CC0 or the public domain mark`);
      const best = await bestFile(record);
      if (!best) throw new Error(`could not fetch ${record.url}`);
      const line = await saveStock(project, record, best.bytes, shows);
      console.log(`stock: ${line.split(' | ').slice(0, 4).join(' | ')}, from ${best.from === record.url ? 'the file Openverse lists' : 'a larger file on its own page'}\n  photos.txt: ${line}`);
    }
  } catch (error) {
    console.error(`stock: ${error.message}`);
    process.exit(1);
  }
}
