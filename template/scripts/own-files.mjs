#!/usr/bin/env node
/**
 * Brings the business's own logo and photos, from a folder on this machine, into the capture, so the run uses them
 * as it uses a site's: the photos agent describes them, the plan and the writers pick from them, and the build copies
 * in the ones the pages name. A new site has no site to capture; a redesign may get better files from the owner.
 *
 *   node scripts/own-files.mjs <folder> [--logo <file>] [--capture <folder>]
 *
 * The logo is the file `--logo` names, or the one whose name says "logo". It is checked: an SVG, or a PNG at least
 * 1000px wide on a transparent background. Anything less is said exactly, and the file is still used: it is
 * advice, not a gate. It is kept as it is (an SVG cleaned of scripts, anything else as a PNG) and becomes
 * capture/logo.json's `best`, with its colours, ahead of any logo a captured site had; named with --logo, it is also
 * its `chosen`, the logo every tool uses.
 *
 * Every other image becomes a WebP no wider than 2400px in capture/images/, turned upright, and is recorded in
 * capture/images.json under `own:<its path in the folder>`. Run again, a file already brought in is skipped.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

import { analyseLogo, cleanSvg } from './capture/images.mjs';

const IMAGE = /\.(svg|png|jpe?g|webp|gif|tiff?|avif|heic|heif)$/i;
export const LOGO_WIDTH = 1000;

/** Every image in a folder and the folders in it, by its path in the folder. Hidden files are left out. */
export function imagesIn(folder) {
  const walk = (dir) =>
    readdirSync(dir)
      .filter((name) => !name.startsWith('.'))
      .flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : IMAGE.test(name) ? [join(dir, name)] : []));
  return walk(folder).map((file) => relative(folder, file).split('\\').join('/')).sort();
}

/** The logo: the file named, else the one image whose name says "logo" (an SVG before a PNG before the rest). */
export function pickLogo(files, named = null) {
  if (named) return files.find((file) => file === named || basename(file) === basename(named)) ?? null;
  const rank = (file) => ['.svg', '.png'].indexOf(extname(file).toLowerCase()) + 1 || 3;
  return files.filter((file) => /logo/i.test(basename(file))).sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/** What falls short in a logo file, said exactly. Empty: it is fine. */
export function logoProblems({ format, width = 0, transparent = false, ownGround = null }) {
  if (format === 'svg') return [];
  if (format !== 'png') {
    const kind = format === 'jpeg' ? 'a JPEG, which cannot have a transparent background' : `a ${String(format).toUpperCase()} file`;
    return [`it is ${kind}: the best logo is an SVG, or a PNG at least ${LOGO_WIDTH}px wide on a transparent background`];
  }
  const problems = [];
  if (width < LOGO_WIDTH) problems.push(`it is ${width}px wide: a PNG logo needs to be at least ${LOGO_WIDTH}px wide to stay sharp`);
  if (!transparent) problems.push(`its background is not transparent${ownGround ? ` (it sits on a solid ${ownGround} box)` : ''}: the logo shows as a box on any other colour`);
  return problems;
}

/** A file name for the capture: its stem, made safe, numbered where the name is taken. */
function nameFor(file, used) {
  const stem = basename(file, extname(file)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'image';
  let name = stem;
  for (let n = 2; used.has(name); n++) name = `${stem}-${n}`;
  used.add(name);
  return name;
}

/** Brings `folder`'s images into `capture`. Returns the logo and its problems, the photos saved, and the files not read. */
export async function bringIn(folder, capture, { logo: named = null } = {}) {
  const files = imagesIn(folder);
  const logoFile = pickLogo(files, named);
  if (named && !logoFile) throw new Error(`no ${named} in ${folder}`);
  mkdirSync(join(capture, 'images'), { recursive: true });
  const recordsFile = join(capture, 'images.json');
  const records = existsSync(recordsFile) ? JSON.parse(readFileSync(recordsFile, 'utf8')) : {};
  const used = new Set(Object.values(records).map((record) => String(record.file).replace(/\.[^.]+$/, '')));
  const saved = [];
  const unread = [];
  let logo = null;

  for (const file of files) {
    const key = `own:${file}`;
    const bytes = readFileSync(join(folder, file));
    const isLogo = file === logoFile;
    if (records[key] && existsSync(join(capture, 'images', records[key].file)) && !isLogo) continue;
    try {
      const meta = await sharp(bytes, { failOn: 'none' }).metadata();
      if (isLogo) {
        const format = meta.format === 'svg' ? 'svg' : meta.format;
        const name = records[key]?.file?.replace(/\.[^.]+$/, '') ?? nameFor(file, used);
        let out;
        let size = { width: meta.width ?? 0, height: meta.height ?? 0 };
        if (format === 'svg') {
          out = `${name}.svg`;
          writeFileSync(join(capture, 'images', out), cleanSvg(bytes.toString('utf8')));
        } else {
          out = `${name}.png`;
          const { data, info } = await sharp(bytes, { failOn: 'none' }).rotate().resize({ width: 2400, withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });
          writeFileSync(join(capture, 'images', out), data);
          size = { width: info.width, height: info.height };
        }
        const look = (await analyseLogo(bytes)) ?? {};
        records[key] = { file: out, ...size, own: true };
        logo = { file: out, from: file, ...size, problems: logoProblems({ format, width: meta.width ?? 0, transparent: look.transparent, ownGround: look.ownGround }), look };
        continue;
      }
      const { data, info } = await sharp(bytes, { failOn: 'none' }).rotate().resize({ width: 2400, withoutEnlargement: true }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
      const out = `${nameFor(file, used)}.webp`;
      writeFileSync(join(capture, 'images', out), data);
      records[key] = { file: out, width: info.width, height: info.height, own: true };
      saved.push(records[key]);
    } catch {
      unread.push(file);
    }
  }
  writeFileSync(recordsFile, `${JSON.stringify(records, null, 1)}\n`);

  if (logo) {
    // The owner's logo goes first. A logo a captured site had stays, as a candidate. A logo named with --logo is the
    // one a person chose (`chosen`); one picked by its name still wants a look, so an earlier choice is dropped.
    const logoJson = join(capture, 'logo.json');
    const before = existsSync(logoJson) ? JSON.parse(readFileSync(logoJson, 'utf8')) : {};
    const others = [before.best, ...(before.candidates ?? [])].filter((entry) => entry && entry.kind !== 'own');
    const best = { kind: 'own', file: logo.file, from: logo.from, width: logo.width, height: logo.height, problems: logo.problems, ...logo.look };
    const chosen = named ? { kind: 'own', file: logo.file, from: 'named with --logo', confirmed: new Date().toISOString().slice(0, 10) } : undefined;
    writeFileSync(logoJson, `${JSON.stringify({ note: "The business's own logo, from its own files. Where `chosen` is set, it is the logo.", best, candidates: others, ...(chosen ? { chosen } : {}) }, null, 1)}\n`);
  }
  return { logo, saved, unread, files: files.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log('usage: node scripts/own-files.mjs <folder> [--logo <file>] [--capture capture]   brings the business\'s own logo and photos into the capture, and checks the logo');
    process.exit(0);
  }
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const folder = args.find((arg, at) => !arg.startsWith('--') && !['--logo', '--capture'].includes(args[at - 1]));
  if (!folder || !existsSync(folder) || !statSync(folder).isDirectory()) {
    console.error(`own-files: give the folder that holds the logo and photos${folder ? ` (${folder} is not a folder)` : ''}`);
    process.exit(2);
  }
  try {
    const { logo, saved, unread, files } = await bringIn(resolve(folder), resolve(option('--capture') ?? 'capture'), { logo: option('--logo') });
    const lines = [`own-files: ${files} images in ${folder}`];
    if (!logo) lines.push('  logo: none found (name it with --logo <file>). With no logo, the site draws the name as a wordmark: npm run wordmark');
    else if (!logo.problems.length) lines.push(`  logo: ${logo.from} -> capture/images/${logo.file} (${logo.width}x${logo.height}): fine`);
    else lines.push(`  logo: ${logo.from} -> capture/images/${logo.file} (${logo.width}x${logo.height}), used as it is, but:`, ...logo.problems.map((problem) => `    - ${problem}`));
    const small = saved.filter((record) => record.width < 600).length;
    lines.push(`  ${saved.length} photos brought into capture/images/${small ? ` (${small} under 600px wide: tiles only)` : ''}`);
    if (unread.length) lines.push(`  not read as images (a phone's HEIC photo: export it as a JPEG): ${unread.join(', ')}`);
    console.log(lines.join('\n'));
  } catch (error) {
    console.error(`own-files: ${error.message}`);
    process.exit(2);
  }
}
