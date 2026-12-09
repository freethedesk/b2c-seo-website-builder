/**
 * Saves the images a site uses: the original as served, and a WebP copy no wider than 2400px for the new site.
 * A file is kept only once it has been read as an image, so a page cannot make the capture save anything else.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

import sharp from 'sharp';

import { get } from './net.mjs';

/* An SVG can carry scripts. The new site shows it through <img>, where none run; this is a second guard. */
export const cleanSvg = (text) =>
  text
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject\s*>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href\s*=\s*["']?)\s*javascript:[^"'\s>]*/gi, '$1#');

/**
 * The original behind a resizer's address. The capture wants the file itself:
 *   - Next.js serves /_next/image?url=%2Flogo.png&w=96, a small copy of /logo.png;
 *   - Wix serves /media/<file>/v1/fill/w_147,h_98,blur_2/<name>, a small and often blurred copy of /media/<file>,
 *     and leaves that copy in the markup until its script swaps in a larger one.
 */
export function originalOf(url) {
  try {
    const parsed = new URL(url);
    const inner = /\/_next\/image\/?$/.test(parsed.pathname) && parsed.searchParams.get('url');
    if (inner) return new URL(inner, parsed.origin).href;
    const wix = parsed.hostname === 'static.wixstatic.com' && /^(\/media\/[^/]+)\/v1\//.exec(parsed.pathname);
    return wix ? `${parsed.origin}${wix[1]}` : url;
  } catch {
    return url;
  }
}

/*
 * A copy of a picture made at another size is named for its size: WordPress `-1024x768` and `-scaled`, Duda and
 * GoDaddy `-1920w`, Webflow `-p-500`. Cut off, the names of every size of a picture are one.
 */
const SIZE_SUFFIX = /(?:-(?:\d{2,4}x\d{2,4}|scaled|\d{2,4}w|p-\d{3,4}))+$/i;
export const unsized = (stem) => String(stem).replace(SIZE_SUFFIX, '');

/* Hosts that serve another host's files, or one builder's files under several names. */
const MIRRORS = [
  [/^i\d\.wp\.com$/, (path) => {
    const [, host, rest] = /^\/([^/]+)(\/.*)$/.exec(path) ?? [];
    return host ? [host.replace(/^www\./, ''), rest] : null;
  }],
  [/(^|\.)(l?irp\.cdn-website\.com|irp-cdn\.multiscreensite\.com|cdn-website\.com|multiscreensite\.com)$/, (path) => ['cdn-website', path]],
];

/**
 * One key for every copy of one picture: its address without the size it was cut to, whatever host, folder or query
 * serves it. A Wix address with its transform (/v1/fill/w_600,h_230/...) is its media file; a query on an image
 * file (?fit=410,460, ?format=1500w) is a resize; the size in the name is cut off. A query on an address that is not
 * an image file names the picture, so it stays.
 */
export function pictureKey(address) {
  let url;
  try {
    url = new URL(originalOf(address));
  } catch {
    return String(address);
  }
  let host = url.hostname.toLowerCase().replace(/^www\./, '');
  let path = url.pathname.replace(/\/{2,}/g, '/');
  for (const [pattern, move] of MIRRORS) {
    const moved = pattern.test(host) && move(path);
    if (moved) [host, path] = moved;
  }
  let name = path.slice(path.lastIndexOf('/') + 1);
  try {
    name = decodeURIComponent(name);
  } catch {
    /* Keep the name as written. */
  }
  const ext = extname(name);
  const image = /^\.(jpe?g|png|webp|gif|avif|svg|tiff?|bmp|heic)$/i.test(ext) || /\/media\/[^/]+$/.test(path);
  return `${host}${path.slice(0, path.lastIndexOf('/') + 1)}${unsized(basename(name, ext)).toLowerCase()}${image ? '' : url.search}`;
}

/** One key for every saved size of a picture, by the saved file's name: `van-1024x576.webp` is a size of `van.webp`. */
export const fileKey = (file) => unsized(String(file).replace(/\.[^.]+$/, '')).toLowerCase();

function nameParts(url) {
  let path = new URL(url).pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    /* Keep the path as written. */
  }
  const ext = extname(path).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 6);
  const stem = basename(path, extname(path)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return { stem: stem || 'image', ext: ext.length > 1 ? ext : '.img' };
}

/** `known` is an earlier run's `images.json`, so a second run fetches nothing twice. */
export function createImageStore({ dir, originals, known = {} }) {
  mkdirSync(dir, { recursive: true });
  mkdirSync(originals, { recursive: true });
  const records = new Map(Object.entries(known));
  const used = new Set([...records.values()].map((record) => record.file.replace(/\.[^.]+$/, '')));
  const failed = new Set();
  const pending = new Map();

  async function fetchAndSave(url) {
    const res = await get(url);
    if (!res.ok || res.bytes.length < 200) return null;
    const { stem, ext } = nameParts(url);
    let name = stem;
    for (let n = 2; used.has(name); n++) name = `${stem}-${n}`;
    used.add(name);

    if (ext === '.svg') {
      const text = res.bytes.toString('utf8');
      if (!/<svg[\s>]/i.test(text)) return null;
      writeFileSync(join(originals, `${name}.svg`), res.bytes);
      writeFileSync(join(dir, `${name}.svg`), cleanSvg(text));
      return { file: `${name}.svg`, original: `${name}.svg` };
    }
    try {
      // rotate() applies the camera's orientation, which the WebP copy would otherwise lose.
      const { data, info } = await sharp(res.bytes, { failOn: 'none' })
        .rotate()
        .resize({ width: 2400, withoutEnlargement: true })
        .webp({ quality: 84 })
        .toBuffer({ resolveWithObject: true });
      writeFileSync(join(originals, `${name}${ext}`), res.bytes);
      writeFileSync(join(dir, `${name}.webp`), data);
      return { file: `${name}.webp`, original: `${name}${ext}`, width: info.width, height: info.height };
    } catch {
      return null; // One unreadable image must not stop the capture.
    }
  }

  return {
    /** The saved file's name for an image address, or null when it could not be fetched or read. */
    async save(address) {
      const url = originalOf(address);
      if (records.has(url)) return records.get(url).file;
      if (failed.has(url)) return null;
      if (!pending.has(url)) {
        pending.set(
          url,
          fetchAndSave(url).then((record) => {
            pending.delete(url);
            if (record) records.set(url, record);
            else failed.add(url);
            return record?.file ?? null;
          }),
        );
      }
      return pending.get(url);
    },
    /** Several at once, a few at a time. Returns a Map of address to file. */
    async saveAll(urls, concurrency = 4) {
      const files = new Map();
      const queue = [...new Set(urls)];
      await Promise.all(
        Array.from({ length: concurrency }, async () => {
          while (queue.length) {
            const url = queue.shift();
            files.set(url, await this.save(url));
          }
        }),
      );
      return files;
    },
    /** What was saved for an image address: `{ file, original, width, height }`, or undefined. */
    record: (address) => records.get(originalOf(address)),
    toJSON: () => Object.fromEntries(records),
  };
}

const hex = ([r, g, b]) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const distance = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * What a logo file is made of: its colours by share, and whether it sits on a light or a dark ground. The palette
 * of the new site starts here (references/style.md). Returns null for a file that cannot be read as an image.
 */
export async function analyseLogo(bytes) {
  let image;
  try {
    image = await sharp(bytes, { failOn: 'none' })
      .ensureAlpha()
      .resize({ width: 160, height: 160, fit: 'inside', withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true });
  } catch {
    return null;
  }
  const { data, info } = image;
  const at = (x, y) => {
    const i = (y * info.width + x) * 4;
    return [data[i], data[i + 1], data[i + 2], data[i + 3]];
  };
  // A logo saved on its own solid ground (a JPEG on white): its four corners agree.
  const corners = [at(0, 0), at(info.width - 1, 0), at(0, info.height - 1), at(info.width - 1, info.height - 1)];
  const solid = corners.every((corner) => corner[3] > 200 && distance(corner, corners[0]) <= 24);
  const ground = solid ? corners[0].slice(0, 3) : null;

  const bins = new Map();
  let clear = 0;
  let marks = 0;
  let light = 0;
  let grey = 0;
  for (let i = 0; i < data.length; i += 4) {
    const pixel = [data[i], data[i + 1], data[i + 2]];
    if (data[i + 3] < 128) {
      clear++;
      continue;
    }
    if (ground && distance(pixel, ground) <= 36) continue;
    marks++;
    if (luminance(pixel) > 190) light++;
    if (Math.max(...pixel) - Math.min(...pixel) < 30) {
      grey++;
      continue;
    }
    const key = ((pixel[0] >> 4) << 8) | ((pixel[1] >> 4) << 4) | (pixel[2] >> 4);
    const bin = bins.get(key) ?? { n: 0, sum: [0, 0, 0] };
    bin.n++;
    pixel.forEach((value, channel) => (bin.sum[channel] += value));
    bins.set(key, bin);
  }

  // Neighbouring shades (the soft edge of a shape) fold into the colour they belong to.
  const clusters = [];
  for (const bin of [...bins.values()].sort((a, b) => b.n - a.n)) {
    const mean = bin.sum.map((value) => value / bin.n);
    const home = clusters.find((cluster) => distance(cluster.mean, mean) <= 60);
    if (home) home.n += bin.n;
    else clusters.push({ mean, n: bin.n });
  }
  const coloured = marks - grey;
  const colours = clusters
    .sort((a, b) => b.n - a.n)
    .filter((cluster) => cluster.n / Math.max(1, coloured) >= 0.05)
    .slice(0, 4)
    .map((cluster) => ({ hex: hex(cluster.mean), share: Math.round((cluster.n / Math.max(1, marks)) * 100) / 100 }));

  return {
    transparent: clear / (info.width * info.height) > 0.02,
    ownGround: ground ? hex(ground) : null,
    // A logo drawn in white or pale colours was made for a dark ground.
    suits: ground ? (luminance(ground) > 128 ? 'light' : 'dark') : marks && light / marks > 0.6 ? 'dark' : 'light',
    colours,
    greyShare: marks ? Math.round((grey / marks) * 100) / 100 : 0,
  };
}
