#!/usr/bin/env node
/**
 * Every picture the built site shows is served as WebP, no wider than it is drawn (`npm run build` runs this after the
 * export, postbuild). public/ and capture/ keep their files as they are, the originals for the hand-over: only out/
 * changes.
 *
 *   - next/image asks for `/images/sized/<width>/<name>.webp` (src/lib/image-loader.ts), at the widths its `sizes`
 *     needs. Each address a built file names is made here from `out/images/<name>`, whatever its format: resized to
 *     that width (never enlarged), WebP at QUALITY. No copy is wider than its picture: the loader names a narrow
 *     picture at its own width, and an address here that asks for more is pointed there too (capWidths).
 *   - A picture named some other way (a <img> in a page's text or a custom component, a CSS url(), the schema's image)
 *     is pointed at its copy PLAIN_WIDTH wide, where it is not WebP or is wider than that.
 *   - A photo's file no built file names any more (the JPEG behind its WebP, the full-size original) is left out of
 *     out/.
 *
 * Icons (`<link rel=icon>`, the manifest) and the share-image tags (`<meta>`) are left as they are: browsers and other
 * sites ask for those formats. So is Next's page data in a page's scripts: a picture it names keeps its file in out/. Copies already made are kept in .next/cache/sized-images/, so a rebuild makes only new ones.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

/** The width a picture named outside next/image is served at, at most: a full-width photo on a laptop. */
export const PLAIN_WIDTH = 1600;
export const QUALITY = 80;
export const RASTER = /\.(jpe?g|png|webp|gif|avif|tiff?|bmp)$/i;
const TEXT = /\.(html?|css|js|mjs|json|xml|txt)$/i;
const SIZED = /\/images\/sized\/(\d{1,5})\/([^"'\s()<>?#\\,]+?\.webp)/g;
/** A picture of the site's own, relative or at the site's own address; not under /images/sized/. */
const PLAIN = /(?<![\w.%/-])((?:https?:)?\/\/[a-z0-9.-]+(?::\d+)?)?\/images\/(?!sized\/)([^"'\s()<>?#\\,]+?\.(?:jpe?g|png|webp|gif|avif|tiff?|bmp))(?![\w.-])/gi;
/**
 * Where a picture's address stays as written: icons and the share image other sites read; and a page's scripts but its
 * schema, as Next's page data counts the length of its text, so a longer address would break the page.
 */
const KEPT_TAGS = /<link\b[^>]*\brel\s*=\s*["'][^"']*icon[^"']*["'][^>]*>|<meta\b[^>]*>|<script\b(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script\s*>/gi;

const decoded = (name) => {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

/** The source under images/ of a sized address's name: `foo.webp` is foo.webp, `foo.jpg.webp` is foo.jpg. */
export function sourceName(name) {
  const bare = name.replace(/\.webp$/i, '');
  return RASTER.test(bare) ? bare : `${bare}.webp`;
}

/** The sized address of a picture under images/, as src/lib/image-loader.ts writes it. */
export const sizedPath = (name, width) => `/images/sized/${width}/${name.replace(/\.webp$/i, '')}.webp`;

function filesIn(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? filesIn(full) : [full];
  });
}

/** The site's own address, from the sitemap: its absolute links to its own pictures are its pictures too. */
function siteOrigin(root) {
  const sitemap = join(root, 'sitemap.xml');
  const loc = existsSync(sitemap) && /<loc>\s*(https?:\/\/[^<\s]+)/.exec(readFileSync(sitemap, 'utf8'))?.[1];
  try {
    return loc ? new URL(loc).origin : null;
  } catch {
    return null;
  }
}

/** Width and height as shown: a camera's turned photo is drawn turned. */
async function sizeOf(file) {
  const meta = await sharp(file, { failOn: 'none' }).metadata();
  const turned = (meta.orientation ?? 1) >= 5;
  return { width: turned ? meta.height : meta.width, height: turned ? meta.width : meta.height };
}

/**
 * `text` with each sized address wider than its picture (`widthOf(name)`, the width of the picture behind a sized
 * name) named at the picture's own width, and each srcset listing a copy once: at its first place, labelled no wider
 * than the copy is. So `828/x 828w, 900/x 1080w, 900/x 1280w` is `828/x 828w, 900/x 900w`.
 */
export function capWidths(text, widthOf) {
  const capped = text.replace(SIZED, (whole, width, name) => {
    const own = widthOf(name);
    return own && own < Number(width) ? sizedPath(sourceName(name), own) : whole;
  });
  return capped.replace(/(\s(?:image)?srcset\s*=\s*)(["'])([^"']*\/images\/sized\/[^"']*)\2/gi, (whole, attr, quote, value) => {
    const seen = new Set();
    const entries = [];
    for (const entry of value.split(/,\s+/)) {
      const [url, descriptor = ''] = entry.trim().split(/\s+/);
      if (seen.has(url)) continue;
      seen.add(url);
      const at = /\/images\/sized\/(\d+)\//.exec(url)?.[1];
      const asked = /^(\d+)w$/.exec(descriptor)?.[1];
      entries.push(at && asked && Number(at) < Number(asked) ? `${url} ${at}w` : entry.trim());
    }
    return `${attr}${quote}${entries.join(', ')}${quote}`;
  });
}

const place = (from, to) => {
  mkdirSync(dirname(to), { recursive: true });
  rmSync(to, { force: true });
  try {
    linkSync(from, to);
  } catch {
    copyFileSync(from, to);
  }
};

/**
 * `root` is the build (out/). Returns `{ made, cached, copies, pictures, rewritten, dropped, missing }`; `missing` lists
 * sized addresses whose picture is not in out/images/.
 */
export async function sizeImages(root, { cacheDir, quality = QUALITY, plainWidth = PLAIN_WIDTH, concurrency = 4 } = {}) {
  const done = { made: 0, cached: 0, copies: 0, pictures: 0, rewritten: 0, dropped: [], missing: [] };
  const imagesDir = join(root, 'images');
  if (!existsSync(imagesDir)) return done;
  const origin = siteOrigin(root);
  const texts = filesIn(root).filter((file) => TEXT.test(file) && !file.endsWith('.webmanifest'));
  const sizes = new Map();
  const size = async (name) => {
    if (!sizes.has(name)) sizes.set(name, await sizeOf(join(imagesDir, decoded(name))).catch(() => null));
    return sizes.get(name);
  };
  const isFile = (name) => {
    const file = join(imagesDir, decoded(name));
    return existsSync(file) && statSync(file).isFile();
  };

  // Pictures named outside next/image: pointed at their WebP copy where they are not WebP or are too wide.
  const plainTargets = new Map();
  for (const name of new Set(texts.flatMap((file) => [...readFileSync(file, 'utf8').replace(KEPT_TAGS, '').matchAll(PLAIN)].map((m) => m[2])))) {
    if (!isFile(name)) continue;
    const found = await size(name);
    if (!found) continue;
    if (!/\.webp$/i.test(name) || found.width > plainWidth) plainTargets.set(name, sizedPath(name, Math.min(plainWidth, found.width)));
  }
  if (plainTargets.size) {
    for (const file of texts) {
      const text = readFileSync(file, 'utf8');
      const kept = [];
      const guarded = text.replace(KEPT_TAGS, (tag) => `\u0000${kept.push(tag) - 1}\u0000`);
      let changed = 0;
      const rewritten = guarded.replace(PLAIN, (whole, host, name) => {
        if (host && (!origin || new URL(host.startsWith('//') ? `https:${host}` : host).host !== new URL(origin).host)) return whole;
        const target = plainTargets.get(name);
        if (!target) return whole;
        changed += 1;
        return `${host ?? ''}${target}`;
      });
      if (!changed) continue;
      done.rewritten += changed;
      writeFileSync(file, rewritten.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]));
    }
  }

  // No copy wider than its picture: an address that asks for more is named at the picture's own width (the loader
  // already does so, from next.config.ts), and a srcset lists that copy once.
  const own = new Map();
  for (const file of texts) {
    for (const [, , name] of readFileSync(file, 'utf8').matchAll(SIZED)) {
      const source = sourceName(name);
      if (!own.has(source)) own.set(source, isFile(source) ? (await size(source))?.width : undefined);
    }
  }
  for (const file of texts) {
    const text = readFileSync(file, 'utf8');
    if (!text.includes('/images/sized/')) continue;
    const kept = [];
    const guarded = text.replace(KEPT_TAGS, (tag) => `\u0000${kept.push(tag) - 1}\u0000`);
    const capped = capWidths(guarded, (name) => own.get(sourceName(name)));
    if (capped !== guarded) writeFileSync(file, capped.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]));
  }

  // Every sized address any built file names, made from its picture.
  const wanted = new Map();
  for (const file of texts) {
    for (const [, width, name] of readFileSync(file, 'utf8').matchAll(SIZED)) {
      const source = sourceName(name);
      if (!wanted.has(source)) wanted.set(source, new Map());
      wanted.get(source).set(Number(width), name);
    }
  }
  if (cacheDir) mkdirSync(cacheDir, { recursive: true });
  const used = new Set();
  const jobs = [...wanted];
  const worker = async () => {
    while (jobs.length) {
      const [source, widths] = jobs.shift();
      const file = join(imagesDir, decoded(source));
      const found = isFile(source) && (await size(source));
      if (!found) {
        for (const [width, name] of widths) done.missing.push(`/images/sized/${width}/${name}`);
        continue;
      }
      done.pictures += 1;
      const bytes = readFileSync(file);
      const hash = createHash('sha1').update(bytes).digest('hex').slice(0, 16);
      const made = new Map();
      for (const [width, name] of [...widths].sort((a, b) => a[0] - b[0])) {
        const target = Math.min(width, found.width);
        const out = join(imagesDir, 'sized', String(width), decoded(name));
        if (!made.has(target)) {
          // A WebP no wider than asked is served as it is.
          if (target === found.width && /\.webp$/i.test(source)) made.set(target, file);
          else {
            const cached = cacheDir && join(cacheDir, `${hash}-${target}-${quality}.webp`);
            if (cached && existsSync(cached)) {
              done.cached += 1;
              const now = new Date();
              utimesSync(cached, now, now);
            } else {
              const data = await sharp(bytes, { failOn: 'none', animated: /\.(gif|webp)$/i.test(source) })
                .rotate()
                .resize({ width: target, withoutEnlargement: true })
                .webp({ quality })
                .toBuffer();
              done.made += 1;
              if (cached) writeFileSync(cached, data);
              else {
                mkdirSync(dirname(out), { recursive: true });
                writeFileSync(out, data);
              }
            }
            made.set(target, cached || out);
          }
          if (cacheDir) used.add(made.get(target));
        }
        if (made.get(target) !== out) place(made.get(target), out);
        done.copies += 1;
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));

  // A copy no build uses any more leaves the cache.
  if (cacheDir) {
    for (const name of readdirSync(cacheDir)) {
      const file = join(cacheDir, name);
      if (!used.has(file)) rmSync(file, { force: true });
    }
  }

  // A picture's own file that nothing names now stays out of the upload: its copies are served instead.
  const named = texts.map((file) => readFileSync(file, 'utf8')).join('\n');
  for (const file of filesIn(imagesDir)) {
    const path = relative(imagesDir, file).split(sep).join('/');
    if (path.startsWith('sized/') || !RASTER.test(path)) continue;
    const variants = [path, encodeURI(path), path.split('/').map(encodeURIComponent).join('/')];
    if (variants.some((name) => named.includes(`/images/${name}`))) continue;
    rmSync(file);
    done.dropped.push(path);
  }
  return done;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log(`usage: node scripts/sized-images.mjs [--root out]   serves every picture of the build as WebP no wider than it is drawn (npm run build runs it after the build)`);
    process.exit(0);
  }
  const project = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const at = process.argv.indexOf('--root');
  const root = resolve(project, at > 0 ? process.argv[at + 1] : 'out');
  if (!existsSync(root)) {
    console.error(`sized-images: no build at ${relative(process.cwd(), root) || '.'}: run npm run build`);
    process.exit(2);
  }
  const started = Date.now();
  const done = await sizeImages(root, { cacheDir: join(project, '.next/cache/sized-images') });
  console.log(
    `sized-images: ${done.copies} WebP copies of ${done.pictures} pictures (${done.made} made, ${done.cached} from the cache)` +
      `${done.rewritten ? `, ${done.rewritten} other mentions pointed at theirs` : ''}` +
      `${done.dropped.length ? `; ${done.dropped.length} originals no page names left out of the upload` : ''}, ${((Date.now() - started) / 1000).toFixed(1)}s`,
  );
  if (done.missing.length) {
    console.error(`sized-images: ${done.missing.length} named but their picture is not in public/images/:\n${done.missing.slice(0, 20).map((path) => `  - ${path}`).join('\n')}`);
    process.exit(1);
  }
}
