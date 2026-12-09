#!/usr/bin/env node
/**
 * Draws a business's name as a wordmark, for a business with no logo: the name set in a Google font, as a PNG with a
 * transparent background, so the header and the footer show it as they show a logo. The face, weight, colour and
 * spacing are the brand's choice (references/style.md); the words are the name as the business writes it.
 *
 *   node scripts/wordmark.mjs "<name>" --font "<Google font>" [--weight 700] [--colour #1f2937] [--tracking 0.02]
 *                                      [--out capture/images/wordmark.png] [--fontfile <file.ttf>]
 *
 * The face is fetched once from Google Fonts into .look/fonts/ (`--fontfile` uses a file on this machine instead),
 * and the name is drawn by headless Chrome, as the site's own text is. A face Chrome cannot load is an error, never a
 * fallback to another. Written into capture/images/, the wordmark is recorded in capture/images.json with its size, so
 * the plan can name it as the brand's logo. For a dark footer, draw a light one under another name.
 *
 * Chrome is found at CHROME, else the standard macOS install. No dependencies but sharp: Node's own WebSocket.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SIZE = 240; // CSS pixels: the drawing is then trimmed and brought down to 2400px wide at most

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

/** The page Chrome draws: the name alone, in the face (embedded), on nothing. */
export function markPage(name, { font, weight = 700, colour = '#1f2937', tracking = 0 }) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: "Mark"; src: url(data:font/ttf;base64,${font.toString('base64')}) format("truetype"); font-weight: ${weight}; }
html, body { margin: 0; background: transparent; }
#mark { display: inline-block; padding: 0.15em 0.1em; font: ${weight} ${SIZE}px/1.2 "Mark"; letter-spacing: ${Number(tracking) || 0}em; color: ${colour}; white-space: nowrap; }
</style></head><body><span id="mark">${escape(name)}</span></body></html>`;
}

/** Runs `job` against a page in headless Chrome, then closes Chrome. */
async function withChrome(job) {
  if (!existsSync(CHROME)) throw new Error(`Chrome not found at ${CHROME} (set CHROME)`);
  const profile = mkdtempSync(join(tmpdir(), 'wordmark-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const wsUrl = await new Promise((found, fail) => {
      let buffer = '';
      const timer = setTimeout(() => fail(new Error('Chrome did not start in 20s')), 20_000);
      chrome.stderr.on('data', (chunk) => {
        buffer += chunk;
        const match = /DevTools listening on (ws:\/\/\S+)/.exec(buffer);
        if (!match) return;
        clearTimeout(timer);
        found(match[1]);
      });
      chrome.on('exit', () => fail(new Error('Chrome exited before DevTools was ready')));
    });
    const ws = new WebSocket(wsUrl);
    await new Promise((open) => ws.addEventListener('open', open));
    let id = 0;
    const pending = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (!pending.has(msg.id)) return;
      const { done, fail } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) fail(new Error(msg.error.message));
      else done(msg.result);
    });
    const send = (method, params = {}, sessionId) =>
      new Promise((done, fail) => {
        pending.set(++id, { done, fail });
        ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const page = (method, params) => send(method, params, sessionId);
    const result = await job(page);
    ws.close();
    return result;
  } finally {
    const gone = new Promise((done) => chrome.once('exit', done));
    chrome.kill();
    await Promise.race([gone, new Promise((done) => setTimeout(done, 3000))]);
    rmSync(profile, { recursive: true, force: true });
  }
}

/** The wordmark as a PNG: trimmed to the letters, no wider than 2400px. `font` is the face's file, as bytes. */
export async function wordmark(name, { font, weight = 700, colour = '#1f2937', tracking = 0 }) {
  const html = markPage(name, { font, weight, colour, tracking });
  const shot = await withChrome(async (page) => {
    await page('Emulation.setDeviceMetricsOverride', { width: 8000, height: 1000, deviceScaleFactor: 1, mobile: false });
    await page('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    await page('Page.navigate', { url: `data:text/html;base64,${Buffer.from(html).toString('base64')}` });
    const value = async (expression) => (await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;
    // Wait for the page, then for the face: none loaded means it cannot be used.
    for (let tries = 0; tries < 100 && !(await value('!!document.getElementById("mark")')); tries++) await new Promise((wait) => setTimeout(wait, 50));
    const loaded = await value(`document.fonts.load('${weight} ${SIZE}px "Mark"').then((faces) => faces.length > 0 && faces.every((face) => face.status === 'loaded'), () => false)`);
    if (!loaded) throw new Error('Chrome could not use the face');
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
    console.log('usage: node scripts/wordmark.mjs "<name>" --font "<Google font>" [--weight 700] [--colour #1f2937] [--tracking 0.02] [--out capture/images/wordmark.png] [--fontfile <file.ttf>]   draws the name as a logo, for a business with none');
    process.exit(0);
  }
  const option = (name, fallback = null) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
  const name = args.find((arg, at) => !arg.startsWith('--') && !VALUES.includes(args[at - 1]));
  const font = option('--font');
  if (!name || !font) {
    console.error('wordmark: give the name and a face: node scripts/wordmark.mjs "Harbour Plumbing" --font "Archivo"');
    process.exit(2);
  }
  const project = resolve(option('--project', '.'));
  const out = resolve(project, option('--out', 'capture/images/wordmark.png'));
  const weight = Number(option('--weight', 700));
  const colour = option('--colour', '#1f2937');
  if (!/^#[0-9a-f]{6}$/i.test(colour)) {
    console.error('wordmark: --colour is a colour like #1f2937');
    process.exit(2);
  }
  try {
    const fontfile = option('--fontfile') ? resolve(option('--fontfile')) : await fetchFont(font, weight, join(project, '.look/fonts'));
    const { data, info } = await wordmark(name, { font: readFileSync(fontfile), weight, colour, tracking: Number(option('--tracking', 0)) });
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, data);
    const recordsFile = join(project, 'capture/images.json');
    if (dirname(out) === join(project, 'capture/images') && existsSync(recordsFile)) {
      const records = JSON.parse(readFileSync(recordsFile, 'utf8'));
      records[`wordmark:${basename(out)}`] = { file: basename(out), width: info.width, height: info.height, wordmark: true };
      writeFileSync(recordsFile, `${JSON.stringify(records, null, 1)}\n`);
    }
    console.log(`wordmark: "${name}" in ${font} ${weight}, ${colour} -> ${relative(project, out)} (${info.width}x${info.height}). Look at it before using it.`);
  } catch (error) {
    console.error(`wordmark: ${error.message}`);
    process.exit(1);
  }
}
