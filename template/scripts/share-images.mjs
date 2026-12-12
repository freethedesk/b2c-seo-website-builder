#!/usr/bin/env node
/**
 * A share image for every page, the picture a link shows when it is shared (Open Graph and Twitter cards), written to
 * out/og/ after the build (postbuild). The page's own hero photo, cut to 1200x630 at its focus; a page with no photo,
 * or one under 600x315, gets a card in the site's colours: the logo and the page's title. src/lib/page-meta.ts names
 * the files the pages' tags point at.
 */
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createJiti } from 'jiti';
import sharp from 'sharp';

export const WIDTH = 1200;
export const HEIGHT = 630;
/** A smaller photo would be blown up blurred: it gets the card. */
export const MIN_PHOTO = { width: 600, height: 315 };

/** The theme's colours the card uses, read from src/app/theme.css; a role it leaves out keeps the default. */
const ROLES = {
  /** The header's, so a logo drawn on white sits on what it was made for. */
  background: ['--surface-page'],
  panel: ['--site-hero-bg', '--surface-muted'],
  text: ['--text-primary'],
  brand: ['--action-primary'],
  accent: ['--accent'],
  font: ['--font-heading'],
};
const DEFAULTS = { background: '#ffffff', panel: '#f3f6f5', text: '#14212b', brand: '#0b6b63', accent: '#f5a524', font: 'Arial, Helvetica, sans-serif' };

export function themeColours(css) {
  const out = { ...DEFAULTS };
  for (const [role, names] of Object.entries(ROLES)) {
    for (const name of names) {
      const value = css.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1]?.trim();
      if (!value) continue;
      if (role === 'font') {
        // The named faces after the next/font variable: 'Archivo', Arial, sans-serif.
        const faces = value.split(',').map((f) => f.trim()).filter((f) => !f.startsWith('var('));
        if (faces.length) out.font = `${faces.join(', ')}`;
        break;
      }
      if (/^#[0-9a-f]{3,8}$/i.test(value)) {
        out[role] = value;
        break;
      }
    }
  }
  return out;
}

const escapeXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The title in lines that fit the card at the largest size that takes three lines or fewer; the last cut with an ellipsis. */
export function titleLines(title, width = 1040) {
  for (const size of [72, 62, 54, 48]) {
    const perLine = Math.floor(width / (size * 0.56));
    const lines = [];
    for (const word of title.trim().split(/\s+/)) {
      const last = lines[lines.length - 1];
      if (last !== undefined && `${last} ${word}`.length <= perLine) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    if (lines.length <= 3 || size === 48) {
      if (lines.length > 3) {
        lines.length = 3;
        lines[2] = `${lines[2].slice(0, perLine - 1).replace(/\s+\S*$/, '')}…`;
      }
      return { size, lines };
    }
  }
}

/** The card's drawing: the title low left, a brand bar along the foot. The logo is laid over it after; without one, `name` is written there. */
export function cardSvg(title, colours, name) {
  const { size, lines } = titleLines(title);
  const lead = Math.round(size * 1.12);
  const bottom = HEIGHT - 110;
  const first = bottom - lead * (lines.length - 1);
  const text = lines.map((line, i) => `<tspan x="80" y="${first + i * lead}">${escapeXml(line)}</tspan>`).join('');
  const rule = first - size - 28;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
<rect width="${WIDTH}" height="${HEIGHT}" fill="${colours.background}"/>
<rect y="232" width="${WIDTH}" height="${HEIGHT - 232}" fill="${colours.panel}"/>
${name ? `<text x="80" y="130" font-family="${escapeXml(colours.font)}" font-weight="700" font-size="40" fill="${colours.brand}">${escapeXml(name)}</text>\n` : ''}<rect x="80" y="${rule}" width="96" height="8" rx="2" fill="${colours.accent}"/>
<text font-family="${escapeXml(colours.font)}" font-weight="700" font-size="${size}" fill="${colours.text}" letter-spacing="-0.5">${text}</text>
<rect y="${HEIGHT - 24}" width="${WIDTH}" height="24" fill="${colours.brand}"/>
</svg>`;
}

/** Where to cut a photo scaled to cover 1200x630, keeping the focus (`x% y%`) as object-position would. */
export function cropBox(width, height, position = '50% 50%') {
  const [fx, fy] = position.split(/\s+/).map((v) => Math.min(100, Math.max(0, parseFloat(v))) / 100);
  const scale = Math.max(WIDTH / width, HEIGHT / height);
  const w = Math.max(WIDTH, Math.round(width * scale));
  const h = Math.max(HEIGHT, Math.round(height * scale));
  return { resize: { width: w, height: h }, extract: { left: Math.round((w - WIDTH) * fx), top: Math.round((h - HEIGHT) * fy), width: WIDTH, height: HEIGHT } };
}

async function photoImage(file, position) {
  const { width, height } = await sharp(file).metadata();
  if (!width || !height || width < MIN_PHOTO.width || height < MIN_PHOTO.height) return undefined;
  const box = cropBox(width, height, position);
  return sharp(file).rotate().resize(box.resize.width, box.resize.height, { fit: 'fill' }).extract(box.extract);
}

async function cardImage(title, colours, logo, name) {
  const layers = [];
  if (logo) {
    const fitted = await sharp(logo, { density: 300 }).resize(520, 120, { fit: 'inside', withoutEnlargement: false }).png().toBuffer({ resolveWithObject: true });
    layers.push({ input: fitted.data, left: 80, top: Math.round((232 - fitted.info.height) / 2) });
  }
  return sharp(Buffer.from(cardSvg(title, colours, logo ? undefined : name))).composite(layers);
}

/** Runs `jobs` (from page-meta's shareImageJobs) into `outDir`; `publicDir` holds the photos and the logo. */
export async function makeShareImages({ jobs, outDir, publicDir, colours, logo, name, focusOf = (f) => f, concurrency = 6 }) {
  const logoFile = logo && existsSync(join(publicDir, logo)) ? join(publicDir, logo) : undefined;
  const made = { photo: 0, card: 0 };
  let next = 0;
  const work = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      const target = join(outDir, job.out);
      mkdirSync(dirname(target), { recursive: true });
      const photo = job.photo && existsSync(join(publicDir, job.photo)) ? await photoImage(join(publicDir, job.photo), focusOf(job.focus)) : undefined;
      const image = photo ?? (await cardImage(job.title, colours, logoFile, name));
      await image.flatten({ background: colours.background }).jpeg({ quality: 82, mozjpeg: true }).toFile(target);
      made[photo ? 'photo' : 'card']++;
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, work));
  return made;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log(`usage: node scripts/share-images.mjs [--root out]   writes each page's share image to <root>/og/ (npm run build runs it after the build)
A page's hero photo cut to 1200x630 at its imageFocus; with no photo, or one under 600x315, a card: the logo and the page's title in the theme's colours.`);
    process.exit(0);
  }
  const started = Date.now();
  const project = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const at = process.argv.indexOf('--root');
  const root = resolve(project, at > 0 ? process.argv[at + 1] : 'out');
  if (!existsSync(root)) {
    console.error(`share-images: no build at ${relative(process.cwd(), root) || '.'}: run npm run build`);
    process.exit(1);
  }
  const src = join(project, 'src');
  const jiti = createJiti(import.meta.url, { alias: { '@': src } });
  const { site } = await jiti.import(join(src, 'content/data.ts'));
  const { shareImageJobs } = await jiti.import(join(src, 'lib/page-meta.ts'));
  const { focusStyle } = await jiti.import(join(src, 'lib/photo-shape.ts'));
  const theme = join(src, 'app/theme.css');
  const colours = themeColours(existsSync(theme) ? readFileSync(theme, 'utf8') : '');
  const outDir = root;
  rmSync(join(outDir, 'og'), { recursive: true, force: true });
  const jobs = shareImageJobs(site);
  const made = await makeShareImages({
    jobs,
    outDir,
    publicDir: join(project, 'public'),
    colours,
    logo: site.business.logo?.src,
    name: site.business.name,
    focusOf: (f) => focusStyle(f)?.objectPosition ?? '50% 50%',
  });
  console.log(`share-images: ${jobs.length} in ${relative(process.cwd(), join(outDir, 'og'))}/ (${made.photo} hero photos, ${made.card} cards), ${((Date.now() - started) / 1000).toFixed(1)}s`);
}
