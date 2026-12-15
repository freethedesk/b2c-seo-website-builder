#!/usr/bin/env node
/**
 * The art step's tool (agents/art.md): checks each illustration in public/images/art/ is a plain drawing, and renders
 * it as a PNG to look at, with a sheet of the set and a close-up of any join.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

export const MOST_KB = 40;

export const HELP = `usage: npm run art -- [--zoom <name> <x> <y> <width> <height>] | --left
Checks every SVG in public/images/art/ and renders it into .look/art/ to look at.
  check   fails one with no viewBox, over ${MOST_KB} KB, or holding text, a script, an event handler, a foreign object, an
          embedded or linked image, or anything loaded from elsewhere: a drawing is shapes and fills only.
  render  .look/art/<name>.png at 1200px wide, and .look/art/sheet.png: the set at card size, side by side.
  --zoom  .look/art/<name>-zoom.png: that box of the drawing (in its viewBox's units) at twice the size, to look at a
          join.
  --left  prints "art left: <n>", then each art entry of plan.json's built pages whose file public/images/art/ does
          not hold yet, a line each. The workflows run the art step from this count.`;

const BANNED = [
  [/<text[\s>]/i, 'text'],
  [/<script[\s>]/i, 'a script'],
  [/<foreignObject[\s>]/i, 'a foreign object'],
  [/<image[\s>]/i, 'an image'],
  [/\son[a-z]+\s*=/i, 'an event handler'],
  [/(?:xlink:)?href\s*=\s*["'](?!#)/i, 'a link to another file'],
  [/url\(\s*["']?(?!#)/i, 'a url() to another file'],
  [/@import/i, 'an @import'],
];

/** What is wrong with one drawing's source: none, an empty list. */
export function problemsOf(svg, bytes = Buffer.byteLength(svg)) {
  const problems = [];
  if (!/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(svg)) problems.push('does not start with <svg>');
  if (!/viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+[\d.]+[\s,]+[\d.]+\s*"/.test(svg.slice(0, 600))) problems.push('no viewBox in its <svg> tag');
  for (const [pattern, what] of BANNED) if (pattern.test(svg)) problems.push(`holds ${what}`);
  if (bytes > MOST_KB * 1024) problems.push(`is ${Math.round(bytes / 1024)} KB, over ${MOST_KB} KB`);
  return problems;
}

/** The files of plan.json's art entries, on its built pages, that `has(file)` says are not drawn yet. */
export function artLeft(plan, has) {
  const left = [];
  for (const page of Array.isArray(plan?.pages) ? plan.pages : []) {
    if (page?.stub) continue;
    for (const entry of Array.isArray(page?.art) ? page.art : []) {
      const file = entry?.file;
      if (typeof file === 'string' && file && !left.includes(file) && !has(file)) left.push(file);
    }
  }
  return left;
}

/** Renders a drawing at `width` px wide, or a box of it at twice its size. */
export async function render(file, out, { width = 1200, zoom = null } = {}) {
  if (!zoom) return sharp(file, { density: 144 }).resize({ width }).png().toFile(out);
  const [x, y, w, h] = zoom;
  const box = readFileSync(file, 'utf8').match(/viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)/);
  const scale = (2 * 1200) / Number(box?.[1] ?? 1200);
  const whole = await sharp(file, { density: 144 }).resize({ width: 2 * 1200 }).png().toBuffer();
  return sharp(whole).extract({ left: Math.round(x * scale), top: Math.round(y * scale), width: Math.round(w * scale), height: Math.round(h * scale) }).png().toFile(out);
}

/** The set at card size, three to a row, on white. */
export async function sheet(files, out) {
  const W = 400;
  const H = 300;
  const tiles = await Promise.all(files.map((file) => sharp(file, { density: 72 }).resize(W, H, { fit: 'contain', background: '#ffffff' }).png().toBuffer()));
  const columns = Math.min(3, tiles.length);
  const rows = Math.ceil(tiles.length / columns);
  const gap = 16;
  return sharp({ create: { width: columns * W + (columns + 1) * gap, height: rows * H + (rows + 1) * gap, channels: 3, background: '#ffffff' } })
    .composite(tiles.map((input, n) => ({ input, left: gap + (n % columns) * (W + gap), top: gap + Math.floor(n / columns) * (H + gap) })))
    .png()
    .toFile(out);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log(HELP);
    process.exit(0);
  }
  if (process.argv.includes('--left')) {
    if (!existsSync('plan.json')) {
      console.error('art: no plan.json in this folder');
      process.exit(2);
    }
    const left = artLeft(JSON.parse(readFileSync('plan.json', 'utf8')), (file) => existsSync(resolve('public/images', file)));
    console.log([`art left: ${left.length}`, ...left].join('\n'));
    process.exit(0);
  }
  const folder = resolve('public/images/art');
  const out = resolve('.look/art');
  const names = existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.svg')).sort() : [];
  if (!names.length) {
    console.error('art: no SVG in public/images/art/');
    process.exit(1);
  }
  mkdirSync(out, { recursive: true });
  const zoomAt = process.argv.indexOf('--zoom');
  if (zoomAt !== -1) {
    const [name, ...box] = process.argv.slice(zoomAt + 1, zoomAt + 6);
    const file = join(folder, name?.endsWith('.svg') ? name : `${name}.svg`);
    if (!existsSync(file) || box.length !== 4 || box.some((value) => !Number.isFinite(Number(value)))) {
      console.error('art: --zoom <name> <x> <y> <width> <height>, the box in the drawing\'s viewBox units');
      process.exit(2);
    }
    const target = join(out, `${name.replace(/\.svg$/, '')}-zoom.png`);
    await render(file, target, { zoom: box.map(Number) });
    console.log(`art: ${relative(process.cwd(), target)}`);
    process.exit(0);
  }
  let failed = 0;
  for (const name of names) {
    const file = join(folder, name);
    const problems = problemsOf(readFileSync(file, 'utf8'), statSync(file).size);
    if (problems.length) {
      failed++;
      console.error(`art: ${name} ${problems.join('; ')}`);
      continue;
    }
    await render(file, join(out, name.replace(/\.svg$/, '.png')));
  }
  await sheet(names.map((name) => join(folder, name)), join(out, 'sheet.png'));
  console.log(`art: ${names.length - failed} of ${names.length} rendered into ${relative(process.cwd(), out)}/, and the set on sheet.png`);
  if (failed) process.exit(1);
}
