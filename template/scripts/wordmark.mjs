#!/usr/bin/env node
/**
 * Draws a business's name as a wordmark PNG, for a business with no logo, in a Google font, drawn by headless Chrome as
 * the site's own text is. A face Chrome can't load is an error, never a fallback.
 *
 *   --stack [N]   the first N words (default 1) large, the rest small beneath in capitals, spaced to the large line
 *
 * It never stacks by itself: where a name splits is a judgement ("Smith & Sons Plumbing" after "Sons", not "Smith").
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

import { close, connect, launch } from './chrome.mjs';

const SIZE = 240; // CSS pixels: the drawing is then trimmed and brought down to 2400px wide at most
export const WIDE = 6;
/** The small line of a stacked mark: its size against the large line's, and its letter spacing, in em. */
const SMALL = { size: 0.3, least: 0.2, most: 0.36, tightest: 0.04, loosest: 0.5 };

export function fontCssUrl(font, weight = 700) {
  return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(font.trim()).replace(/%20/g, '+')}:wght@${weight}`;
}

/** For the Latin characters, where the stylesheet splits them. */
export function ttfFrom(css) {
  const faces = [...String(css).matchAll(/(?:\/\*\s*([\w-]+)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g)].map((match) => ({ subset: match[1] ?? null, body: match[2] }));
  const pick = faces.find((face) => face.subset === 'latin') ?? faces.find((face) => !/unicode-range/.test(face.body)) ?? faces[0];
  return (pick && /url\(([^)]+\.ttf)\)/.exec(pick.body)?.[1]) ?? null;
}

const escape = (text) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function splitName(name, words = 1) {
  const all = String(name).trim().split(/\s+/);
  if (!Number.isInteger(words) || words < 1 || words >= all.length) throw new Error(`--stack ${words} leaves nothing for one of the lines of "${name}" (${all.length} words)`);
  return [all.slice(0, words).join(' '), all.slice(words).join(' ')];
}

export function shapeNote(width, height, { stacked = false, words = 3 } = {}) {
  const ratio = width / height;
  const said = `${ratio.toFixed(1)}:1`;
  if (ratio <= WIDE) return said;
  if (stacked) return `${said}, still wide: put fewer words on the large line`;
  const wide = `${said}, over ${WIDE}:1: small in a phone header and crowding a desktop menu`;
  if (words < 2) return wide;
  return `${wide}. Try --stack${words > 2 ? ' (first word large) or --stack 2' : ''}`;
}

export function markPage(name, { font, weight = 700, colour = '#1f2937', tracking = 0, stack = 0 }) {
  const face = `@font-face { font-family: "Mark"; src: url(data:font/ttf;base64,${font.toString('base64')}) format("truetype"); font-weight: ${weight}; }
html, body { margin: 0; background: transparent; }`;
  if (!stack) {
    return `<!doctype html><html><head><meta charset="utf-8"><style>
${face}
#mark { display: inline-block; padding: 0.15em 0.1em; font: ${weight} ${SIZE}px/1.2 "Mark"; letter-spacing: ${Number(tracking) || 0}em; color: ${colour}; white-space: nowrap; }
</style></head><body><span id="mark">${escape(name)}</span></body></html>`;
  }
  const [large, small] = splitName(name, stack);
  // The large line's spacing is taken back off its end, so the two lines centre on their letters.
  const spacing = Number(tracking) || 0;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${face}
#mark { display: inline-block; padding: 0.2em; font: ${weight} ${SIZE}px/1 "Mark"; color: ${colour}; white-space: nowrap; text-align: center; }
#large { display: block; letter-spacing: ${spacing}em; margin-right: ${-spacing}em; }
#small { display: block; font-size: ${SMALL.size}em; margin-top: ${SIZE * 0.1}px; text-transform: uppercase; }
</style></head><body><span id="mark"><span id="large">${escape(large)}</span><span id="small">${escape(small)}</span></span></body></html>`;
}

/** Spaces the small line to the large line's width, resizing it within SMALL's bounds where spacing alone can't. */
export const FIT_SMALL = `(() => {
  const large = document.getElementById('large'), small = document.getElementById('small');
  const wide = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width; };
  const target = wide(large) + (parseFloat(getComputedStyle(large).marginRight) || 0);
  const big = parseFloat(getComputedStyle(large).fontSize);
  const S = ${JSON.stringify(SMALL)};
  const gaps = Math.max(1, [...small.textContent].length - 1);
  small.style.letterSpacing = '0px';
  let size = big * S.size;
  small.style.fontSize = size + 'px';
  const perPx = wide(small) / size;
  let spacing = (target / size - perPx) / gaps;
  if (spacing > S.loosest) size = Math.min(big * S.most, target / (perPx + gaps * S.loosest));
  if (spacing < S.tightest) size = Math.max(big * S.least, target / (perPx + gaps * S.tightest));
  spacing = Math.min(S.loosest, Math.max(S.tightest, (target / size - perPx) / gaps));
  small.style.fontSize = size + 'px';
  small.style.letterSpacing = spacing + 'em';
  small.style.marginRight = -spacing + 'em';
  return { size, spacing };
})()`;

async function withChrome(job) {
  const browser = await launch();
  let conn;
  try {
    conn = await connect(browser.wsUrl);
    const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await conn.send('Target.attachToTarget', { targetId, flatten: true });
    return await job((method, params) => conn.send(method, params, sessionId));
  } finally {
    await close(browser, conn);
  }
}

export async function wordmark(name, { font, weight = 700, colour = '#1f2937', tracking = 0, stack = 0 }) {
  const html = markPage(name, { font, weight, colour, tracking, stack });
  const shot = await withChrome(async (page) => {
    await page('Emulation.setDeviceMetricsOverride', { width: 8000, height: 1000, deviceScaleFactor: 1, mobile: false });
    await page('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    await page('Page.navigate', { url: `data:text/html;base64,${Buffer.from(html).toString('base64')}` });
    const value = async (expression) => (await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;
    // Wait for the page, then for the face: none loaded means it cannot be used.
    for (let tries = 0; tries < 100 && !(await value('!!document.getElementById("mark")')); tries++) await new Promise((wait) => setTimeout(wait, 50));
    const loaded = await value(`document.fonts.load('${weight} ${SIZE}px "Mark"').then((faces) => faces.length > 0 && faces.every((face) => face.status === 'loaded'), () => false)`);
    if (!loaded) throw new Error('Chrome could not use the face');
    if (stack) await value(FIT_SMALL);
    const box = await value('(() => { const r = document.getElementById("mark").getBoundingClientRect(); return { x: r.x, y: r.y, width: Math.ceil(r.width), height: Math.ceil(r.height) }; })()');
    const { data } = await page('Page.captureScreenshot', { format: 'png', clip: { ...box, scale: 1 }, captureBeyondViewport: true });
    return Buffer.from(data, 'base64');
  });
  const trimmed = await sharp(shot).trim({ threshold: 1 }).toBuffer();
  return sharp(trimmed).resize({ width: 2400, withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });
}

async function fetchFont(font, weight, cache) {
  const file = join(cache, `${font.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${weight}.ttf`);
  if (existsSync(file)) return file;
  // A browser Google Fonts does not know is sent TrueType files.
  const css = await fetch(fontCssUrl(font, weight), { headers: { 'User-Agent': 'Mozilla/4.0' } });
  if (!css.ok) throw new Error(`Google Fonts has no "${font}" at weight ${weight} (${css.status})`);
  const url = ttfFrom(await css.text());
  if (!url) throw new Error(`Google Fonts gave no TrueType file for "${font}"`);
  const ttf = await fetch(url);
  if (!ttf.ok) throw new Error(`could not fetch ${url} (${ttf.status})`);
  mkdirSync(cache, { recursive: true });
  writeFileSync(file, Buffer.from(await ttf.arrayBuffer()));
  return file;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const VALUES = ['--font', '--weight', '--colour', '--tracking', '--out', '--fontfile', '--project'];
  if (args.includes('--help')) {
    console.log('usage: node scripts/wordmark.mjs "<name>" --font "<Google font>" [--weight 700] [--colour #1f2937] [--tracking 0.02] [--stack [N]] [--out capture/images/wordmark.png] [--fontfile <file.ttf>]   draws the name as a logo, for a business with none; --stack: the first N words (default 1) large over the rest small');
    process.exit(0);
  }
  const option = (name, fallback = null) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
  const stackAt = args.indexOf('--stack');
  const stackCount = stackAt !== -1 && /^\d+$/.test(args[stackAt + 1] ?? '') ? stackAt + 1 : -1;
  const stack = stackAt === -1 ? 0 : stackCount === -1 ? 1 : Number(args[stackCount]);
  const name = args.find((arg, at) => !arg.startsWith('--') && !VALUES.includes(args[at - 1]) && at !== stackCount);
  const font = option('--font');
  if (!name || !font) {
    console.error('wordmark: give the name and a face: node scripts/wordmark.mjs "Harbour Plumbing" --font "Archivo"');
    process.exit(2);
  }
  const project = resolve(option('--project', '.'));
  const out = resolve(project, option('--out', stack ? 'capture/images/wordmark-stacked.png' : 'capture/images/wordmark.png'));
  const weight = Number(option('--weight', 700));
  const colour = option('--colour', '#1f2937');
  if (!/^#[0-9a-f]{6}$/i.test(colour)) {
    console.error('wordmark: --colour is a colour like #1f2937');
    process.exit(2);
  }
  try {
    if (stack) splitName(name, stack);
  } catch (error) {
    console.error(`wordmark: ${error.message}`);
    process.exit(2);
  }
  try {
    const fontfile = option('--fontfile') ? resolve(option('--fontfile')) : await fetchFont(font, weight, join(project, '.look/fonts'));
    const { data, info } = await wordmark(name, { font: readFileSync(fontfile), weight, colour, tracking: Number(option('--tracking', 0)), stack });
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, data);
    const recordsFile = join(project, 'capture/images.json');
    if (dirname(out) === join(project, 'capture/images') && existsSync(recordsFile)) {
      const records = JSON.parse(readFileSync(recordsFile, 'utf8'));
      records[`wordmark:${basename(out)}`] = { file: basename(out), width: info.width, height: info.height, wordmark: true, ...(stack ? { stacked: true } : {}) };
      writeFileSync(recordsFile, `${JSON.stringify(records, null, 1)}\n`);
    }
    const lines = stack ? ` on two lines (${splitName(name, stack).map((line) => `"${line}"`).join(' over ')})` : '';
    console.log(`wordmark: "${name}"${lines} in ${font} ${weight}, ${colour} -> ${relative(project, out)} (${info.width}x${info.height}, ${shapeNote(info.width, info.height, { stacked: Boolean(stack), words: name.trim().split(/\s+/).length })}). Look at it before using it.`);
  } catch (error) {
    console.error(`wordmark: ${error.message}`);
    process.exit(1);
  }
}
