#!/usr/bin/env node
/**
 * Screenshots pages in headless Chrome over the DevTools protocol, with real device emulation (a 390px phone or a
 * 1440px desktop) and full-page capture. Used by the look step and for before/after shots, so the live site and the
 * redesign are shot the same way.
 *
 *   node scripts/shoot.mjs --url http://localhost:4400/x/ [--out shot.png] [--device phone|desktop] [--width 320,1024]
 *   node scripts/shoot.mjs --list shots.json      [{ "url": "...", "out": "...", "device": "phone", "width": 320 }]
 *
 * With no `--out` (or `"out"`), a shot is named by its page and its device or width, in the project's .look/shots/:
 * `/services/gas/` on a phone is `.look/shots/services-gas-phone.png`, at 1024px `services-gas-1024.png`.
 * `--width N` (or `"width": N`) shoots at that width: below 1024px as a phone (touch, 2x), from 1024px as a desktop,
 * unless `--device` says which. `--width 320,414,1024,1280` shoots each in one run; given an `--out`, each file
 * then has its width added to the name (`home.png` -> `home-320.png`).
 * `--viewport` captures only the first screen (what a visitor sees before scrolling); the default is the whole page.
 * `--selector CSS` (or `"selector": "#timetable"`) captures that one element, for a card showing one section;
 * `--pad N` adds N CSS pixels around it and `--scale N` shoots it at N times the size.
 * `--clip x,y,w,h` (or `"clip": "0,600,720,480"`) captures that part of the page, in CSS pixels from its top left:
 * for a part with no element of its own, or a part of a page past the 40,000 pixels a whole-page shot stops at.
 * An embed from another site (a map, a booking system) is blank in a whole-page shot, because Chrome paints one only
 * while it is on the screen: shoot the embed itself with `--selector`.
 * `npm run tiles -- <shot.png>` cuts a whole-page shot into screens that can be read.
 * `--still` (or `"still": true`) stops animations and pins the clock, so the same page always gives the same image.
 * `--hide CSS` (or `"hide": ".cookie-notice"`) takes something out of the way before the shot. A shot of one element
 * leaves out whatever is fixed or stuck to the screen (a call bar, a sticky header), which would otherwise lie across
 * it.
 * `--click CSS` (or `"click": "#quote summary"`, or a list) clicks the first element shown that matches, before the
 * shot, and waits for what it opens (a `<details>`, or an `aria-expanded` control). `--click menu` opens the library
 * header's phone menu (`summary[aria-label="Navigation menu"]`, shown below 1024px) and shoots the screen, as
 * `--viewport` does, unless `--selector` or `--clip` says otherwise. `--click` can be given more than once.
 * Chrome draws at most 16,384 device pixels down in one go (8,192 CSS pixels on a 2x phone), so a taller shot is
 * drawn in parts and joined: the file is one image, at full size. A whole-page shot stops at 40,000 CSS pixels, and
 * says so, with the `--clip` for the rest.
 * Chrome is driven by scripts/chrome.mjs: found at CHROME, else its standard install, with its profile in .look/,
 * removed afterwards. No dependencies but sharp, to join the parts of a tall shot.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { close, connect, launch, sleep } from './chrome.mjs';

const PROJECT = resolve(fileURLToPath(new URL('..', import.meta.url)));

const DEVICES = {
  phone: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
};
const PHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

/** Below this width a page with no device named is shot as a phone: the library's breakpoint for the desktop layout. */
const WIDE = 1024;

/** Chrome draws at most 16,384 device pixels a side in one capture: a taller one is drawn in parts of this many. */
const PART = 16000;
/** A whole-page shot stops this far down, in CSS pixels: past any page a visitor reads to the end. */
export const MOST = 40000;

/** Named clicks: what to click, and what is shown once it has opened. */
export const CLICKS = {
  menu: { selector: 'summary[aria-label="Navigation menu"]', opens: 'nav[aria-label="Mobile navigation"]' },
};

/** A job's clicks, in order: `click` is a CSS selector, a name from CLICKS, or a list of them. */
export function clicksOf(job) {
  const list = job.click === undefined || job.click === null || job.click === '' ? [] : [job.click].flat();
  return list.map((click) => {
    if (typeof click !== 'string' || !click.trim()) throw new Error(`--click takes a CSS selector or ${Object.keys(CLICKS).join(', ')}: ${JSON.stringify(click)}`);
    return CLICKS[click.trim()] ? { name: click.trim(), ...CLICKS[click.trim()] } : { selector: click.trim() };
  });
}

/** Whether a job shoots only the screen: asked for, or it opens the phone menu and names no element or part. */
export function screenOnly(job) {
  return Boolean(job.viewport) || (clicksOf(job).some((click) => click.name === 'menu') && !job.selector && !job.clip);
}

/** A clip cut into parts Chrome can draw, each no more than PART device pixels tall, top to bottom. */
export function parts(clip, deviceScaleFactor = 1) {
  const step = Math.floor(PART / (deviceScaleFactor * (clip.scale ?? 1)));
  const cut = [];
  for (let top = 0; top < clip.height; top += step) cut.push({ ...clip, y: clip.y + top, height: Math.min(step, clip.height - top) });
  return cut.length ? cut : [clip];
}

/** The device a job is shot on: its `device` (a width under 1024px with none is a phone), at its `width` if it has one. */
export function deviceFor(job) {
  const name = job.device ?? (job.width && job.width < WIDE ? 'phone' : 'desktop');
  if (!DEVICES[name]) throw new Error(`--device takes phone or desktop: ${name}`);
  return { name, ...DEVICES[name], ...(job.width ? { width: job.width } : {}) };
}

/** A shot's file when none is named: the page's path and the device or width, in the project's .look/shots/. */
export function shotName(url, label, project = PROJECT) {
  let path = url;
  try {
    path = new URL(url).pathname;
  } catch {
    /* A path, not an address. */
  }
  const page = decodeURIComponent(path).replace(/\.html?$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'home';
  return join(project, '.look', 'shots', `${page}-${label}.png`);
}

/** One job for each of its widths (`320,414` or `[320, 414]`), each with the file it is written to. */
export function expand(job, project = PROJECT) {
  const widths = job.width === undefined || job.width === null ? [undefined] : String(job.width).split(',').map((w) => Number(w.trim()));
  for (const width of widths) {
    if (width !== undefined && !(Number.isInteger(width) && width >= 200 && width <= 4000)) throw new Error(`--width takes whole pixels from 200 to 4000: ${job.width}`);
  }
  return widths.map((width) => {
    const { name } = deviceFor({ ...job, width });
    const label = width ?? name;
    let out = job.out ? resolve(job.out) : shotName(job.url, label, project);
    if (job.out && widths.length > 1) out = /\.png$/i.test(out) ? out.replace(/\.png$/i, `-${width}.png`) : `${out}-${width}.png`;
    return { ...job, width, out };
  });
}

function arg(name) {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? undefined : process.argv[at + 1];
}

function jobs() {
  const list = arg('list');
  if (list) return JSON.parse(readFileSync(list, 'utf8')).flatMap((job) => (clicksOf(job), expand(job)));
  const url = arg('url');
  if (!url) {
    console.error('usage: shoot.mjs --url URL [--out FILE] [--device phone|desktop] [--width N[,N...]] [--viewport | --selector CSS | --clip x,y,w,h] [--click CSS|menu] | --list FILE');
    process.exit(2);
  }
  const click = process.argv.flatMap((value, at) => (process.argv[at - 1] === '--click' ? [value] : []));
  const job = { url, out: arg('out'), device: arg('device'), width: arg('width'), viewport: process.argv.includes('--viewport'), still: process.argv.includes('--still'), selector: arg('selector'), clip: arg('clip'), hide: arg('hide'), click, pad: Number(arg('pad') ?? 0), scale: Number(arg('scale') ?? 1) };
  clicksOf(job);
  return expand(job);
}

/** Clicks each of a job's clicks in turn, waiting for what it opens. */
async function click(send, sessionId, job) {
  for (const step of clicksOf(job)) {
    const { result } = await send(
      'Runtime.evaluate',
      {
        returnByValue: true,
        awaitPromise: true,
        // Open: the named panel is shown, else the click's <details> is open, else its aria-expanded is true.
        expression: `(async () => {
          const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
          const el = [...document.querySelectorAll(${JSON.stringify(step.selector)})].find(shown);
          if (!el) return 'none';
          el.click();
          const opens = ${JSON.stringify(step.opens ?? null)};
          const open = () => opens ? [...document.querySelectorAll(opens)].some(shown)
            : el.closest('details') ? el.closest('details').open
            : el.hasAttribute('aria-expanded') ? el.getAttribute('aria-expanded') === 'true' : true;
          for (let tries = 0; tries < 30 && !open(); tries++) await new Promise((r) => setTimeout(r, 100));
          await new Promise((r) => setTimeout(r, 500));
          return open() ? 'open' : 'shut';
        })()`,
      },
      sessionId,
    );
    const what = step.name ? `the ${step.name} (${step.selector})` : step.selector;
    if (result.value === 'none') throw new Error(step.name === 'menu' ? `the menu button is not shown at ${deviceFor(job).width}px: the phone menu is below ${WIDE}px` : `--click: nothing shown matches ${step.selector}`);
    if (result.value !== 'open') throw new Error(`--click: ${what} was clicked but did not open`);
  }
}

/** Captures a clip, in parts where it is too tall for Chrome to draw at once, joined into one PNG. */
async function capture(send, sessionId, clip, deviceScaleFactor) {
  const pieces = parts(clip, deviceScaleFactor);
  const shots = [];
  for (const piece of pieces) {
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: piece }, sessionId);
    shots.push(Buffer.from(data, 'base64'));
  }
  if (shots.length === 1) return { png: shots[0], parts: 1 };
  const { default: sharp } = await import('sharp');
  const sizes = await Promise.all(shots.map((shot) => sharp(shot).metadata()));
  let top = 0;
  const layers = shots.map((input, at) => {
    const layer = { input, top, left: 0 };
    top += sizes[at].height;
    return layer;
  });
  const width = Math.max(...sizes.map((size) => size.width));
  const png = await sharp({ create: { width, height: top, channels: 4, background: '#ffffff' } }).composite(layers).png().toBuffer();
  return { png, parts: shots.length };
}

async function shoot({ send, once }, job) {
  const device = deviceFor(job);
  const viewport = screenOnly(job);
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  const { name, ...metrics } = device;
  await send('Emulation.setDeviceMetricsOverride', metrics, sessionId);
  if (device.mobile) {
    await send('Emulation.setUserAgentOverride', { userAgent: PHONE_UA }, sessionId);
    await send('Emulation.setTouchEmulationEnabled', { enabled: true }, sessionId);
  }
  if (job.still) {
    // A fixed clock (2026-01-07 10:00 in Perth, a Wednesday) and no motion, so two shots of an unchanged page match.
    await send(
      'Page.addScriptToEvaluateOnNewDocument',
      {
        source: `(() => { if (window.top !== window) return; const t = 1767751200000; Date.now = () => t; const D = Date; globalThis.Date = class extends D {
          constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } };
          addEventListener('DOMContentLoaded', () => { const s = document.createElement('style');
          s.textContent = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';
          document.head.append(s); }); })();`,
      },
      sessionId,
    );
  }
  // An embed (a map, a booking system) is marked when it has loaded, so a shot of it can wait for that.
  await send(
    'Page.addScriptToEvaluateOnNewDocument',
    { source: `if (window.top === window) addEventListener('load', (e) => { if (e.target instanceof HTMLIFrameElement) e.target.dataset.shootLoaded = '1'; }, true);` },
    sessionId,
  );
  const loaded = once('Page.loadEventFired', sessionId);
  await send('Page.navigate', { url: job.url }, sessionId);
  await loaded;
  await sleep(800);
  // Walk down the page so lazy images and embeds load, then back to the top for the shot.
  await send(
    'Runtime.evaluate',
    {
      awaitPromise: true,
      expression: `(async () => {
        document.querySelectorAll('[loading=lazy]').forEach((el) => { el.loading = 'eager'; });
        const step = innerHeight * 0.8;
        for (let y = 0; y < document.documentElement.scrollHeight; y += step) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
        scrollTo(0, 0); await document.fonts.ready;
        const pending = [...document.images].filter((img) => !img.complete);
        await Promise.race([
          Promise.all(pending.map((img) => new Promise((r) => { img.onload = img.onerror = r; }))),
          new Promise((r) => setTimeout(r, 8000)),
        ]);
        await new Promise(r => setTimeout(r, 1200));
      })()`,
    },
    sessionId,
  );
  if (job.hide) {
    await send(
      'Runtime.evaluate',
      { expression: `(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(`${job.hide}{display:none!important}`)}; document.head.append(s); })()` },
      sessionId,
    );
    await sleep(200);
  }
  await click(send, sessionId, job);
  let clip;
  let note = '';
  if (job.selector) {
    const { result } = await send(
      'Runtime.evaluate',
      {
        returnByValue: true,
        awaitPromise: true,
        // Scrolled into view first: Chrome does not paint an embed from another site while it is off the screen.
        expression: `(async () => { const el = document.querySelector(${JSON.stringify(job.selector)}); if (!el) return null;
          for (const node of document.querySelectorAll('body *')) if (['fixed', 'sticky'].includes(getComputedStyle(node).position) && !node.contains(el) && !el.contains(node)) node.style.setProperty('visibility', 'hidden', 'important');
          el.scrollIntoView({ block: 'center' });
          const frames = (el.matches('iframe') ? [el] : [...el.querySelectorAll('iframe')]).filter((frame) => !frame.dataset.shootLoaded);
          if (frames.length) await Promise.race([
            Promise.all(frames.map((frame) => new Promise((r) => frame.addEventListener('load', r, { once: true })))),
            new Promise((r) => setTimeout(r, 8000)),
          ]);
          await new Promise((r) => setTimeout(r, el.matches('iframe') || el.querySelector('iframe') ? 2000 : 300));
          const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; })()`,
      },
      sessionId,
    );
    if (!result.value) throw new Error(`no element matches ${job.selector}`);
    const pad = job.pad ?? 0;
    const { x, y, width, height } = result.value;
    clip = { x: Math.max(0, x - pad), y: Math.max(0, y - pad), width: width + 2 * pad, height: height + 2 * pad, scale: job.scale ?? 1 };
  } else if (job.clip) {
    const [x, y, width, height] = String(job.clip).split(',').map(Number);
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) throw new Error(`--clip takes x,y,w,h: ${job.clip}`);
    clip = { x, y, width, height, scale: job.scale ?? 1 };
  } else if (!viewport) {
    const { cssContentSize } = await send('Page.getLayoutMetrics', {}, sessionId);
    const page = Math.ceil(cssContentSize.height);
    const height = Math.min(page, MOST);
    clip = { x: 0, y: 0, width: device.width, height, scale: 1 };
    if (page > height) {
      note = ` (the page is ${page}px tall: the shot stops at ${height}px, ${Math.floor((100 * height) / page)}% of it)`;
      console.warn(`shot: ${job.url} is ${page}px tall; this shot stops at ${height}px. The rest: --clip 0,${height},${device.width},${page - height}`);
    }
  }
  let png;
  if (clip) {
    const drawn = await capture(send, sessionId, clip, device.deviceScaleFactor);
    png = drawn.png;
    if (drawn.parts > 1 && !note) note = ` (${clip.height}px tall, drawn in ${drawn.parts} parts)`;
  } else {
    png = Buffer.from((await send('Page.captureScreenshot', { format: 'png' }, sessionId)).data, 'base64');
  }
  mkdirSync(dirname(job.out), { recursive: true });
  writeFileSync(job.out, png);
  await send('Target.closeTarget', { targetId });
  const shown = relative(process.cwd(), job.out);
  console.log(`shot: ${name} ${device.width}px ${job.url} -> ${shown.startsWith('..') ? job.out : shown}${note}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log(`usage: node scripts/shoot.mjs --url <url> [--out <png>] [--device phone|desktop] [--width <px>[,<px>...]] [--viewport | --selector <css> [--pad <px>] [--scale <n>] | --clip x,y,w,h] [--still] [--hide <css>] [--click <css>|menu]
       node scripts/shoot.mjs --list <jobs.json>   a JSON list of { url, out?, device?, width?, viewport?, selector?, pad?, scale?, clip?, still?, hide?, click? }
A phone is 390px wide at 2x, a desktop 1440px (the default). --width shoots at that width: under 1024px as a phone, else
as a desktop, unless --device says; several widths shoot one file each. With no --out, the file is named by the page and
the device or width, in .look/shots/ (/services/ on a phone: services-phone.png). --click clicks before the shot;
--click menu opens the phone menu and shoots the screen. A tall shot is drawn in parts and joined; a whole-page shot
stops at 40,000px, and says so. An embed is blank in a whole-page shot: shoot it with --selector.`);
    process.exit(0);
  }
  let todo;
  try {
    todo = jobs();
  } catch (error) {
    console.error(`shoot: ${error.message}`);
    process.exit(2);
  }
  const browser = await launch();
  const conn = await connect(browser.wsUrl);
  let failed = 0;
  try {
    for (const job of todo) {
      try {
        await shoot(conn, job);
      } catch (error) {
        failed += 1;
        console.error(`failed: ${job.url}: ${error.message}`);
      }
    }
  } finally {
    // Wait for Chrome to go, so nothing of this run is left when the command returns.
    await close(browser, conn);
  }
  process.exit(failed ? 1 : 0);
}
