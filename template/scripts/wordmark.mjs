#!/usr/bin/env node
/**
 * Draws a business's name as a wordmark, for a business with no logo: the name set in a Google font, as a PNG with a
 * transparent background, so the header and the footer show it as they show a logo. The face, weight, colour and
 * spacing are the brand's choice (references/style.md); the words are the name as the business writes it.
 *
 *   node scripts/wordmark.mjs "<name>" --font "<Google font>" [--weight 700] [--colour #1f2937] [--tracking 0.02]
 *                                      [--stack [N]] [--out capture/images/wordmark.png] [--fontfile <file.ttf>]
 *
 * The face is fetched once from Google Fonts into .look/fonts/ (`--fontfile` uses a file on this machine instead),
 * and the name is drawn by headless Chrome, as the site's own text is. A face Chrome cannot load is an error, never a
 * fallback to another. Written into capture/images/, the wordmark is recorded in capture/images.json with its size, so
 * the plan can name it as the brand's logo. For a dark footer, draw a light one under another name.
 *
 * The mark is one line unless `--stack`: then the first word is large and the rest small beneath it, in capitals,
 * spaced to the large line's width, in the same face and colour (default file capture/images/wordmark-stacked.png).
 * `--stack 2` puts the first two words on the large line. `--tracking` spaces the large line.
 * The run prints the mark's width to its height. Over 6:1 a one-line mark is small in a phone header and crowds a
 * desktop menu, and the run says to try `--stack`. It never stacks by itself: where a name splits is a judgement
 * ("Smith & Sons Plumbing" splits after "Sons", not "Smith").
 *
 * Chrome is driven by scripts/chrome.mjs (found at CHROME, else its standard install; its profile in .look/). No
 * dependencies but sharp.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

import { close, connect, launch } from './chrome.mjs';

const SIZE = 240; // CSS pixels: the drawing is then trimmed and brought down to 2400px wide at most
/** Wider than this to its height, a one-line mark is better stacked. */
export const WIDE = 6;
/** The small line of a stacked mark: its size against the large line's, and its letter spacing, in em. */
const SMALL = { size: 0.3, least: 0.2, most: 0.36, tightest: 0.04, loosest: 0.5 };

/** The Google Fonts address for one weight of a face. */
export function fontCssUrl(font, weight = 700) {
  return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(font.trim()).replace(/%20/g, '+')}:wght@${weight}`;
}

/** The TrueType file a Google Fonts stylesheet names, for the Latin characters where it splits them. */
export function ttfFrom(css) {
  const faces = [...String(css).matchAll(/(?:\/\*\s*([\w-]+)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g)].map((match) => ({ subset: match[1] ?? null, body: match[2] }));
  const pick = faces.find((face) => face.subset === 'latin') ?? faces.find((face) => !/unicode-range/.test(face.body)) ?? faces[0];
  return (pick && /url\(([^)]+\.ttf)\)/.exec(pick.body)?.[1]) ?? null;
}

const escape = (text) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** The two lines of a stacked mark: the first `words` words, and the rest. */
export function splitName(name, words = 1) {
  const all = String(name).trim().split(/\s+/);
  if (!Number.isInteger(words) || words < 1 || words >= all.length) throw new Error(`--stack ${words} leaves nothing for one of the lines of "${name}" (${all.length} words)`);
  return [all.slice(0, words).join(' '), all.slice(words).join(' ')];
}

/** What the run says of a mark's shape: its width to its height, and whether to stack it. `words` is the name's. */
export function shapeNote(width, height, { stacked = false, words = 3 } = {}) {
  const ratio = width / height;
  const said = `${ratio.toFixed(1)}:1`;
  if (ratio <= WIDE) return said;
  if (stacked) return `${said}, still wide: put fewer words on the large line`;
  const wide = `${said}, over ${WIDE}:1: small in a phone header and crowding a desktop menu`;
  if (words < 2) return wide;
  return `${wide}. Try --stack${words > 2 ? ' (first word large) or --stack 2' : ''}`;
}

/** The page Chrome draws: the name alone, in the face (embedded), on nothing. `stack` is the words on the large line. */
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

/**
 * Run in the page of a stacked mark once the face has loaded: spaces the small line to the large line's width,
 * growing or shrinking it within SMALL's bounds where spacing alone would be too tight or too loose.
 */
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

/** Runs `job` against a page in headless Chrome (scripts/chrome.mjs), then closes Chrome. */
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

/**
 * The wordmark as a PNG: trimmed to the letters, no wider than 2400px. `font` is the face's file, as bytes; `stack`
 * is the number of words on the large line of a two-line mark (0: one line).
 */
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

/** The face's TrueType file, fetched from Google Fonts once into `cache`. */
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
  // --stack may be followed by its count of words.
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
