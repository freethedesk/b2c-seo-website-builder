#!/usr/bin/env node
/**
 * The mechanical half of the look step: loads every page of the built site in headless Chrome, on a phone and a
 * desktop, and checks what a screenshot pass would otherwise have to catch by eye. Whoever built the site still looks
 * at the pages afterwards; this finds the mechanical failures first, in one run.
 *
 *   node scripts/check-look.mjs [--root <build>] [--port <n>] [--only <checks>] [--json <out.json>]
 *   node scripts/check-look.mjs --url <https://site/> [--only <checks>] [--json <out.json>]
 *
 * `--root` is the build to check (default out/, from `npm run build`). The script serves it with scripts/serve.mjs on
 * a free port and stops the server at the end. `--port <n>` checks the build where `npm run serve -- --port <n>`
 * already serves it, else serves it on that port; a server there with another build is an error. `--url` checks a
 * live site instead: its pages are the sitemap's, else every page its links reach, under the URL's folder.
 * `--only dead-space,contrast` runs just those.
 * Devices are the ones scripts/shoot.mjs uses: a 390x844 phone (iPhone UA, touch) and a 1440x900 desktop. Each page is
 * scrolled slowly to the bottom (lazy images) and left to go network-idle, then checked:
 *
 *   overflow  the document scrolls sideways, or a visible element's box passes the viewport's right edge (unless an
 *             ancestor clips it, or it is a fixed drawer parked off-screen). The outermost such element is reported.
 *   images    an <img> that finished loading with no picture; any same-origin request answered 4xx/5xx or failed
 *             (CSS background images included).
 *   phone     a visible tel: link in the site header/nav, on every page and device. Skipped (and said once) when the
 *             site has no tel: link anywhere.
 *   contrast  axe-core's color-contrast rule alone: each failing element, its text and its ratio.
 *   headings  exactly one h1; no empty h1-h3; no h2/h3 whose text is on every page of the site, or on every page of a
 *             template (3+ pages under one path prefix): a template label, not a heading.
 *   tap-targets  on the phone, a link, button or field under 48x48px with another within a fingertip of it
 *             (scripts/tap-targets.mjs, Lighthouse's rule). Links in running text are left out.
 *
 * And one warning, which never fails the run:
 *
 *   dead-space  columns side by side where one column's content is much shorter than its neighbour's, leaving a large
 *             empty area (scripts/dead-space.mjs), on the desktop at 1440px and again narrowed to a 1024px tablet.
 *             Look at each one and judge: some uneven columns are meant.
 *
 * Stdout is short (a summary line per check, the top failures and warnings, the path of the details); the full
 * results, with every page's h1-h3 and each element axe could not judge for contrast (`contrastUnclear`), go to --json
 * (default .look/look.json). Exit 0 when all pass, 1 when any check fails, 2 on a usage or setup error. Chrome is
 * driven by scripts/chrome.mjs: found at CHROME, else its standard install, with its profile in .look/, removed
 * afterwards. No dependencies but axe-core.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromePath, close, connect, launch, sleep } from './chrome.mjs';
import { DEAD_SPACE, deadSpace } from './dead-space.mjs';
import { TAP_TARGETS, tapTargets } from './tap-targets.mjs';

const FRONTEND = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DEVICES = {
  phone: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
};
/** The desktop page narrowed for the dead-space warning: the narrowest width where columns still sit side by side. */
const TABLET = { width: 1024, height: 768 };
const PHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const CONCURRENCY = 6;
const TOP_LINES = 25;
const CHECKS = ['overflow', 'images', 'phone', 'contrast', 'headings', 'tap-targets'];

function usage(message) {
  if (message) console.error(`check-look: ${message}`);
  console.error('usage: node scripts/check-look.mjs [--root <build>] [--port <n>] | --url <https://site/>  [--only <checks>] [--json <out.json>]');
  process.exit(2);
}

function arg(name) {
  const at = process.argv.indexOf(`--${name}`);
  if (at === -1) return undefined;
  const value = process.argv[at + 1];
  if (!value || value.startsWith('--')) usage(`--${name} needs a value`);
  return value;
}

// ---------------------------------------------------------------- arguments and pages

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`usage: node scripts/check-look.mjs [--root <build>] [--port <n>] | --url <https://site/>  [--only <checks>] [--json <out.json>]
Every page on a 390px phone and a 1440px desktop: overflow, images, phone, contrast, headings; tap targets on the
phone; dead space warned at 1440 and 1024. All results in .look/look.json.
--port <n>  check the build already served there (npm run serve -- --port <n>), else serve it there; default: a free port`);
  process.exit(0);
}
const urlArg = arg('url');
let START;
if (urlArg) {
  try {
    START = new URL(urlArg);
  } catch {
    usage(`--url ${urlArg} is not a URL`);
  }
}
/** `--only` runs some of the checks (comma-separated). The dead-space warning alone needs only the desktop. */
const ONLY = arg('only')?.split(',');
if (ONLY?.some((check) => ![...CHECKS, 'dead-space'].includes(check))) usage(`--only takes ${[...CHECKS, 'dead-space'].join(',')}`);
const runs = (check) => !ONLY || ONLY.includes(check);
const DEVICE_NAMES = CHECKS.some(runs) ? Object.keys(DEVICES) : ['desktop'];
const PORT = arg('port') === undefined ? undefined : Number(arg('port'));
if (PORT !== undefined && !(Number.isInteger(PORT) && PORT > 0 && PORT < 65536)) usage(`--port ${arg('port')} is not a port`);
const rootArg = arg('root') ?? join(FRONTEND, 'out');
const ROOT = resolve(rootArg);
const JSON_OUT = resolve(arg('json') ?? join(FRONTEND, '.look', 'look.json'));
if (!START && (!existsSync(ROOT) || !statSync(ROOT).isDirectory())) usage(`no build at ${rootArg} (run: npm run build)`);
/** The folder every page is under: / for a build, the --url's folder for a live site. */
const BASE = START ? START.pathname.replace(/[^/]*$/, '') : '/';

/** Every page of the site as a URL path: `x/index.html` is `/x/`, a kept `x.html` file is `/x.html`. */
function findPages(dir, prefix) {
  const pages = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('_') || entry.name.startsWith('.')) continue;
    // Next's own not-found page (out/404/), which no page of the site links.
    if (entry.isDirectory() && entry.name === '404' && prefix === '/') continue;
    if (entry.isDirectory()) pages.push(...findPages(join(dir, entry.name), `${prefix}${entry.name}/`));
    else if (entry.name === 'index.html') pages.push(prefix);
    else if (entry.name.endsWith('.html') && entry.name !== '404.html') pages.push(`${prefix}${entry.name}`);
  }
  return pages;
}
/** A live site's pages: its sitemap's, else every page its links reach (nav, footer and body) from the --url. */
async function livePages(start) {
  const inside = (u) => u.origin === start.origin && u.pathname.startsWith(BASE) && !/\.(?!html?$)[a-z0-9]{2,5}$/i.test(u.pathname);
  const get = (url) => fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20_000) }).catch(() => null);
  const sitemap = await get(new URL(`${BASE}sitemap.xml`, start.origin));
  if (sitemap?.ok && /xml/.test(sitemap.headers.get('content-type') ?? '')) {
    const listed = [...(await sitemap.text()).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => new URL(m[1].replace(/&amp;/g, '&'))).filter(inside);
    if (listed.length) return [...new Set(listed.map((u) => u.pathname))];
  }
  const pages = new Set();
  const seen = new Set([start.pathname]);
  const queue = [start.pathname];
  const visit = async (path) => {
    const res = await get(start.origin + path);
    if (!res?.ok || !/html/.test(res.headers.get('content-type') ?? '')) return;
    const at = new URL(res.url);
    if (!inside(at)) return;
    pages.add(at.pathname);
    seen.add(at.pathname);
    for (const m of (await res.text()).matchAll(/<a\b[^>]*?\shref\s*=\s*["']([^"'#]*)/gi)) {
      let u;
      try {
        u = new URL(m[1].replace(/&amp;/g, '&'), at);
      } catch {
        continue;
      }
      if (!inside(u) || seen.has(u.pathname) || seen.size >= 1000) continue;
      seen.add(u.pathname);
      queue.push(u.pathname);
    }
  };
  const running = new Set();
  while (queue.length || running.size) {
    while (queue.length && running.size < CONCURRENCY) {
      const job = visit(queue.shift()).finally(() => running.delete(job));
      running.add(job);
    }
    await Promise.race(running);
  }
  return [...pages];
}

const PAGES = (START ? await livePages(START) : findPages(ROOT, '/')).sort((a, b) => a.length - b.length || a.localeCompare(b));
if (!PAGES.length) usage(START ? `no pages found from ${START.href}` : `no pages under ${rootArg}`);
/** A page's path as the site's content writes it: from the --url's folder for a live site. */
const short = (page) => page.slice(BASE.length - 1) || '/';

const AXE = join(FRONTEND, 'node_modules', 'axe-core', 'axe.min.js');
if (!existsSync(AXE)) usage(`axe-core is missing (${relative(process.cwd(), AXE)}): run npm install`);
const AXE_SOURCE = readFileSync(AXE, 'utf8');
if (!chromePath()) usage('Chrome was not found (set CHROME to its path)');

// ---------------------------------------------------------------- server and Chrome

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, () => {
      const { port } = server.address();
      server.close(() => resolvePort(port));
    });
  });
}

/**
 * The build as a server already serves it on --port (`npm run serve -- --port <n>`), or null when nothing answers
 * there. A server that answers with another home page is serving another build: an error.
 */
async function servedAlready(port) {
  const res = await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(5000) }).catch(() => null);
  if (!res) return null;
  const home = join(ROOT, 'index.html');
  if (!res.ok || !existsSync(home) || (await res.text()) !== readFileSync(home, 'utf8')) {
    throw new Error(`port ${port} is serving something other than ${rootArg}: stop that server, or give another --port`);
  }
  return { server: null, origin: `http://localhost:${port}` };
}

async function startServer() {
  if (PORT) {
    const running = await servedAlready(PORT);
    if (running) return running;
  }
  let port = PORT ?? (await freePort());
  while (!PORT && port === 4400) port = await freePort();
  const server = spawn(process.execPath, [join(FRONTEND, 'scripts', 'serve.mjs'), '--root', ROOT, '--port', String(port)], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((ready, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error('the static server did not start in 10s')), 10_000);
    const read = (chunk) => {
      output += chunk;
      if (output.includes('site:')) {
        clearTimeout(timer);
        ready();
      }
    };
    server.stdout.on('data', read);
    server.stderr.on('data', read);
    server.on('exit', () => {
      clearTimeout(timer);
      reject(new Error(`the static server exited: ${output.slice(0, 400)}`));
    });
  });
  return { server, origin: `http://localhost:${port}` };
}

// ---------------------------------------------------------------- in-page code

/** Scrolls to the bottom a screen at a time, so lazy images and reveal-on-scroll sections fire. */
const SCROLL = `(async () => {
  const step = Math.round(innerHeight * 0.6);
  for (let y = 0, n = 0; y < Math.min(document.documentElement.scrollHeight, 30000) && n < 80; y += step, n += 1) {
    scrollTo(0, y); await new Promise((r) => setTimeout(r, 140));
  }
  scrollTo(0, document.documentElement.scrollHeight); await new Promise((r) => setTimeout(r, 300));
  document.querySelectorAll('img[loading=lazy]').forEach((img) => { if (!img.complete) img.loading = 'eager'; });
  const pending = [...document.images].filter((img) => !img.complete);
  await Promise.race([
    Promise.all(pending.map((img) => new Promise((r) => { img.addEventListener('load', r); img.addEventListener('error', r); }))),
    new Promise((r) => setTimeout(r, 6000)),
  ]);
  await document.fonts.ready;
})()`;

/** Runs in the page, scrolled back to the top: overflow, images, tel: links and headings. */
async function probe() {
  const html = document.documentElement;
  const vw = html.clientWidth;
  const clean = (text) => (text ?? '').replace(/\s+/g, ' ').trim();
  const snippet = (el, n = 60) => {
    const text = clean(el.innerText ?? el.textContent);
    return text.length > n ? `${text.slice(0, n - 1)}…` : text;
  };
  const path = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body && e !== html && parts.length < 4; e = e.parentElement) {
      let part = e.tagName.toLowerCase();
      if (e.id) {
        parts.unshift(`${part}#${CSS.escape(e.id)}`);
        break;
      }
      const classes = [...e.classList].filter((c) => /^[a-z][\w-]*$/i.test(c)).slice(0, 2);
      if (classes.length) part += `.${classes.join('.')}`;
      parts.unshift(part);
    }
    return parts.join(' > ');
  };
  window.__lookPath = path; // for the contrast step, which runs next in this page
  /** Hidden from a visitor: not displayed, invisible, transparent, inert or aria-hidden, on itself or an ancestor. */
  const hidden = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse' || Number(cs.opacity) === 0) return true;
      if (e.hasAttribute('inert') || e.getAttribute('aria-hidden') === 'true') return true;
      if (e.tagName === 'DETAILS' && !e.open && e !== el && !el.closest('summary')) return true;
      if (e.tagName === 'DIALOG' && !e.open) return true;
    }
    return false;
  };
  const fixedWithin = (el) => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) if (getComputedStyle(e).position === 'fixed') return true;
    return false;
  };
  /** A box that clips its children and itself ends inside the viewport hides whatever pokes out of it. */
  const clipped = (el) => {
    for (let e = el.parentElement; e && e !== document.body && e !== html; e = e.parentElement) {
      const cs = getComputedStyle(e);
      const clips = cs.overflowX !== 'visible' || /paint|strict|content/.test(cs.contain) || cs.clipPath !== 'none';
      if (clips && e.getBoundingClientRect().right <= vw + 1) return true;
    }
    return false;
  };

  // 1. Overflow. The real test of sideways scrolling is to try it.
  // A phone may zoom out rather than scroll, so the scroll width counts too, unless html/body clip it.
  scrollTo(9999, 0);
  const clipsX = [html, document.body].some((e) => /hidden|clip/.test(getComputedStyle(e).overflowX));
  const scrollsBy = Math.max(Math.round(scrollX), clipsX ? 0 : html.scrollWidth - vw);
  scrollTo(0, 0);
  const overflow = [];
  const reported = new Map();
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'BR'].includes(el.tagName)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.right <= vw + 1) continue;
    let parent = el.parentElement;
    while (parent && !reported.has(parent)) parent = parent.parentElement;
    if (parent) {
      reported.get(parent).inside += 1;
      continue;
    }
    if (hidden(el) || clipped(el)) continue;
    // A drawer or menu parked off-screen, waiting to slide in.
    if (r.left >= vw - 1 && fixedWithin(el)) continue;
    const record = { selector: path(el), text: snippet(el, 40), right: Math.round(r.right), width: Math.round(r.width), by: Math.round(r.right - vw), inside: 0 };
    reported.set(el, record);
    overflow.push(record);
  }

  // 2. Images that finished loading with nothing to show. decode() rejects only for a really broken one (an SVG with
  // no intrinsic size can report naturalWidth 0 and still draw).
  const brokenImages = [];
  let notLoaded = 0;
  for (const img of document.images) {
    const src = img.currentSrc || img.getAttribute('src');
    if (!src) continue;
    if (!img.complete) {
      notLoaded += 1;
      continue;
    }
    if (img.naturalWidth > 0) continue;
    const broken = await img.decode().then(() => false, () => true);
    if (broken) brokenImages.push({ selector: path(img), src, alt: img.getAttribute('alt') ?? '' });
  }

  // 3. tel: links: any on the page, and a visible one in the header or nav.
  const tels = [...document.querySelectorAll('a[href^="tel:"]')];
  const inHeader = tels.filter((a) => a.closest('header, nav, [role=banner]'));
  const visibleTel = inHeader.find((a) => {
    const r = a.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 0 && r.left < vw && !hidden(a);
  });
  // Two numbers or more: on a phone the header's Call opens a list of them (CallMenu), which counts as a visible number.
  const callMenu = [...document.querySelectorAll('header [data-call-menu] > summary, nav [data-call-menu] > summary')].find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 0 && r.left < vw && !hidden(el);
  });
  const shown = visibleTel ?? callMenu?.parentElement.querySelector('a[href^="tel:"]');
  const tel = { any: tels.length, inHeader: inHeader.length, visible: shown ? shown.getAttribute('href') : null };

  // 5. Headings, as a screen reader meets them (sr-only ones count; display:none ones do not).
  const headings = [...document.querySelectorAll('h1, h2, h3')]
    .filter((h) => {
      for (let e = h; e && e.nodeType === 1; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      }
      return true;
    })
    .map((h) => {
      const alts = [...h.querySelectorAll('img[alt], [aria-label]')].map((e) => e.getAttribute('alt') || e.getAttribute('aria-label'));
      return { level: Number(h.tagName[1]), text: clean(h.textContent) || clean(h.getAttribute('aria-label')) || clean(alts.join(' ')), selector: path(h) };
    });

  return { vw, scrollsBy, overflow, brokenImages, notLoaded, tel, headings };
}

/** Runs axe's color-contrast rule alone, with the failing element's text and numbers. */
const CONTRAST = `(async () => {
  const r = await axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] }, resultTypes: ['violations', 'incomplete'] });
  // The elements axe could not judge (text over a picture or a gradient), named so they can be found and looked at.
  const unclear = r.incomplete.flatMap((rule) => rule.nodes.map((node) => {
    let el = null; try { el = document.querySelector(node.target[node.target.length - 1]); } catch {}
    const text = ((el && (el.innerText || el.textContent)) || '').replace(/\\s+/g, ' ').trim();
    const data = (node.any[0] && node.any[0].data) || {};
    return { path: el && window.__lookPath ? window.__lookPath(el) : node.target.flat().join(' '), text: text.length > 60 ? text.slice(0, 59) + '…' : text, why: data.messageKey || '' };
  }));
  const incomplete = unclear.length;
  const failures = r.violations.flatMap((rule) => rule.nodes.map((node) => {
    const target = node.target.flat().join(' ');
    let el = null; try { el = document.querySelector(node.target[node.target.length - 1]); } catch {}
    const text = ((el && (el.innerText || el.textContent)) || '').replace(/\\s+/g, ' ').trim();
    const data = (node.any[0] && node.any[0].data) || {};
    return { selector: target, path: el && window.__lookPath ? window.__lookPath(el) : target, text: text.length > 60 ? text.slice(0, 59) + '…' : text, ratio: data.contrastRatio,
      needs: Number(String(data.expectedContrastRatio || '').replace(':1', '')) || null, fg: data.fgColor, bg: data.bgColor,
      fontSize: data.fontSize, fontWeight: data.fontWeight };
  }));
  return { failures, incomplete, unclear };
})()`;

// ---------------------------------------------------------------- one page on one device

async function evaluate(send, sessionId, expression) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description?.split('\n')[0] ?? exceptionDetails.text);
  return result.value;
}

async function checkPage(conn, origin, page, deviceName) {
  const { send, on, once } = conn;
  const device = DEVICES[deviceName];
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const inFlight = new Set();
  let lastActivity = Date.now();
  const requests = [];
  const failed = new Map();
  const off = on((msg) => {
    if (msg.sessionId !== sessionId) return;
    const p = msg.params;
    if (msg.method === 'Network.requestWillBeSent') {
      inFlight.add(p.requestId);
      requests[p.requestId] = p.request.url;
      lastActivity = Date.now();
    } else if (msg.method === 'Network.responseReceived') {
      if (p.response.status >= 400) failed.set(p.requestId, { url: p.response.url, status: p.response.status, type: p.type });
    } else if (msg.method === 'Network.loadingFinished' || msg.method === 'Network.loadingFailed') {
      inFlight.delete(p.requestId);
      lastActivity = Date.now();
      if (msg.method === 'Network.loadingFailed' && !p.canceled && !failed.has(p.requestId)) {
        failed.set(p.requestId, { url: requests[p.requestId], status: p.errorText, type: p.type });
      }
    }
  });
  const networkIdle = async (quiet = 500, max = 8000) => {
    const start = Date.now();
    while (Date.now() - start < max) {
      if (inFlight.size === 0 && Date.now() - lastActivity >= quiet) return true;
      await sleep(100);
    }
    return false;
  };
  try {
    await send('Page.enable', {}, sessionId);
    await send('Network.enable', {}, sessionId);
    await send('Emulation.setDeviceMetricsOverride', device, sessionId);
    if (device.mobile) {
      await send('Emulation.setUserAgentOverride', { userAgent: PHONE_UA }, sessionId);
      await send('Emulation.setTouchEmulationEnabled', { enabled: true }, sessionId);
    }
    // Several tabs run at once; keep each one's timers and observers at full speed.
    await send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId).catch(() => {});
    const loaded = once('Page.loadEventFired', sessionId);
    const nav = await send('Page.navigate', { url: origin + page }, sessionId);
    if (nav.errorText) throw new Error(`navigation failed: ${nav.errorText}`);
    if (!(await loaded)) throw new Error('the page did not finish loading in 30s');
    await networkIdle(300, 4000);
    await evaluate(send, sessionId, SCROLL);
    await networkIdle();
    await evaluate(send, sessionId, 'scrollTo(0, 0)');
    await sleep(700); // reveal transitions and the sticky header settle
    const found = await evaluate(send, sessionId, `(${probe.toString()})()`);
    if (runs('contrast')) {
      await evaluate(send, sessionId, AXE_SOURCE);
      found.contrast = await evaluate(send, sessionId, CONTRAST);
    } else found.contrast = { failures: [], incomplete: 0, unclear: [] };
    if (device.mobile && runs('tap-targets')) found.tapTargets = await evaluate(send, sessionId, `(${tapTargets.toString()})(${JSON.stringify(TAP_TARGETS)})`);
    found.network = [...failed.values()];
    if (deviceName === 'desktop' && runs('dead-space')) {
      // Dead space at 1440, then on the same page narrowed to a tablet, where columns still sit side by side but the
      // text runs longer.
      const measure = `(${deadSpace.toString()})(${JSON.stringify(DEAD_SPACE)})`;
      found.deadSpace = await evaluate(send, sessionId, measure);
      await send('Emulation.setDeviceMetricsOverride', { ...device, ...TABLET }, sessionId);
      await sleep(500);
      found.deadSpace.push(...(await evaluate(send, sessionId, measure)));
    }
    return found;
  } finally {
    off();
    await send('Target.closeTarget', { targetId }).catch(() => {});
  }
}

// ---------------------------------------------------------------- the run

const started = Date.now();
let server;
let browser;
let conn;
// Chrome is stopped, and its folder in .look/ removed, by close(), or on the way out if the run is cut short.
const cleanup = () => server?.server?.kill();
process.on('SIGINT', () => {
  cleanup();
  process.exit(2);
});

const results = {}; // page -> device -> probe result | { error }
let origin;
try {
  try {
    if (START) origin = START.origin;
    else {
      server = await startServer();
      origin = server.origin;
    }
    browser = await launch();
    conn = await connect(browser.wsUrl);
  } catch (error) {
    if (browser) await close(browser, conn);
    cleanup();
    console.error(`check-look: setup failed: ${error.message}`);
    process.exit(2);
  }
  const jobs = PAGES.flatMap((page) => DEVICE_NAMES.map((device) => ({ page, device })));
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const { page, device } = jobs[next++];
      results[page] ??= {};
      try {
        results[page][device] = await Promise.race([
          checkPage(conn, origin, page, device),
          sleep(90_000).then(() => Promise.reject(new Error('timed out after 90s'))),
        ]);
      } catch (error) {
        results[page][device] = { error: error.message };
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
} finally {
  if (browser) await close(browser, conn);
  cleanup();
}

// ---------------------------------------------------------------- findings

/** Each failure: the check, the page and device, a key that is the same for the same problem on other pages, a line. */
const failures = [];
const fail = (check, page, device, key, line, detail) => runs(check) && failures.push({ check, page, device, key, line, ...detail });
const runErrors = [];
const each = (fn) => {
  for (const page of PAGES) for (const device of DEVICE_NAMES) {
    const found = results[page]?.[device];
    if (!found || found.error) continue;
    fn(page, device, found);
  }
};
for (const page of PAGES) for (const device of DEVICE_NAMES) {
  const found = results[page]?.[device];
  if (!found || found.error) runErrors.push({ page, device, error: found?.error ?? 'not run' });
}

// 1. Overflow
each((page, device, found) => {
  if (found.scrollsBy > 0) fail('overflow', page, device, `document|${found.scrollsBy}`, `the page scrolls sideways by ${found.scrollsBy}px`, { by: found.scrollsBy });
  for (const o of found.overflow) {
    const text = o.text ? ` "${o.text}"` : '';
    fail('overflow', page, device, `${o.selector}|${o.by}`, `${o.selector}${text} ends at ${o.right}px, ${o.by}px past the ${found.vw}px viewport`, { element: o });
  }
});

// 2. Images and same-origin requests
const crossOrigin = [];
const prefetchMisses = new Set();
each((page, device, found) => {
  for (const img of found.brokenImages) {
    fail('images', page, device, `img|${img.src}`, `broken <img> ${img.src.replace(origin, '')} (${img.selector})`, { image: img });
  }
  for (const req of found.network) {
    if (!req.url) continue;
    if (!req.url.startsWith(origin)) {
      crossOrigin.push({ page, device, ...req });
      continue;
    }
    const url = req.url.replace(origin, '');
    // Next's link prefetches (RSC payloads) miss for a page flattened to a .html file (scripts/html-pages.mjs), and
    // the router then just loads the page: not a visitor-facing failure. check:links covers links to missing pages.
    // /favicon.ico is Chrome's own guess for a page that names no icon.
    if (url === '/favicon.ico' || /[?&]_rsc=/.test(url) || /\/(__next\.[^/]*|index)\.txt(\?|$)/.test(url)) {
      prefetchMisses.add(url.replace(/\?.*/, ''));
      continue;
    }
    fail('images', page, device, `net|${url}|${req.status}`, `${req.status} ${req.type ?? ''} ${url}`.replace(/\s+/g, ' '), { request: req });
  }
});

// 3. Phone
let phoneSkipped = null;
{
  let anyTel = false;
  each((_p, _d, found) => {
    if (found.tel.any) anyTel = true;
  });
  if (!anyTel && runs('phone')) phoneSkipped = 'the site has no tel: link anywhere';
  else
    each((page, device, found) => {
      if (found.tel.visible) return;
      const why = found.tel.inHeader ? 'its header tel: link is hidden' : 'no tel: link in the header/nav';
      fail('phone', page, device, why, why);
    });
}

// 4. Contrast
each((page, device, found) => {
  for (const c of found.contrast.failures) {
    const colours = c.fg && c.bg ? ` ${c.fg} on ${c.bg}` : '';
    // Keyed by colours, not text: one style failing on nine cards is one finding.
    fail('contrast', page, device, `${c.fg}|${c.bg}|${c.ratio}|${c.needs}`, `${c.ratio}:1 < ${c.needs ?? '?'}${colours}: "${c.text}" (${c.path})`, { element: c, text: c.text });
  }
});

// 5. Headings
each((page, device, found) => {
  const h1s = found.headings.filter((h) => h.level === 1);
  if (h1s.length !== 1) {
    const which = h1s.map((h) => `"${h.text.slice(0, 40)}"`).join(', ');
    fail('headings', page, device, `h1x${h1s.length}`, h1s.length ? `${h1s.length} h1s: ${which}` : 'no h1');
  }
  for (const h of found.headings) if (!h.text) fail('headings', page, device, `empty|${h.selector}`, `empty h${h.level} (${h.selector})`);
});
/** h2/h3 text on every page of a group: the whole site (3+ pages) and each template (3+ pages under one prefix). */
const groups = [];
if (PAGES.length >= 3) groups.push({ name: 'every page', pages: PAGES });
const byPrefix = new Map();
for (const page of PAGES) {
  const rest = page.slice(BASE.length).replace(/\/$/, '');
  const segments = rest.split('/');
  if (segments.length < 2) continue;
  const prefix = `${BASE}${segments.slice(0, -1).join('/')}/`;
  byPrefix.set(prefix, [...(byPrefix.get(prefix) ?? []), page]);
}
for (const [prefix, pages] of byPrefix) if (pages.length >= 3 && pages.length < PAGES.length) groups.push({ name: `every ${short(prefix)}* page`, pages });
const templateLabels = new Set();
for (const group of groups) {
  for (const device of DEVICE_NAMES) {
    const sets = group.pages.map((page) => results[page]?.[device]).filter((f) => f && !f.error)
      .map((f) => new Set(f.headings.filter((h) => h.level > 1 && h.text).map((h) => `h${h.level}|${h.text.toLowerCase()}`)));
    if (sets.length < 3) continue;
    for (const label of sets[0]) {
      if (!sets.every((s) => s.has(label)) || templateLabels.has(`${label}|${device}`)) continue;
      templateLabels.add(`${label}|${device}`);
      const [level, text] = label.split('|');
      for (const page of group.pages) fail('headings', page, device, `label|${label}`, `${level} "${text.slice(0, 50)}" is on ${group.name}: a template label, not a heading`);
    }
  }
}

// 6. Tap targets, on the phone. Keyed by the pair's places, not text: one crowded card style is one finding.
each((page, device, found) => {
  for (const t of found.tapTargets ?? []) {
    fail('tap-targets', page, device, `${t.selector}|${t.near.selector}`, `"${t.text}" ${t.width}x${t.height}px is within a fingertip of "${t.near.text}" (${t.selector}; ${t.near.selector})`, { element: t, text: t.text });
  }
});

// 7. Dead space: a warning to look at and judge, never a failure. Each place once, with what it measured at each width.
const warnings = [];
each((page, _device, found) => {
  for (const d of found.deadSpace ?? []) warnings.push({ check: 'dead-space', page, ...d });
});
const places = new Map();
for (const w of warnings) {
  const id = `${w.page}|${w.selector}|${w.short.selector}`;
  if (!places.has(id)) places.set(id, { ...w, widths: [] });
  places.get(id).widths.push(w);
}
const placeLines = [...places.values()]
  .sort((a, b) => Math.max(...b.widths.map((w) => w.empty)) - Math.max(...a.widths.map((w) => w.empty)))
  .map((p) => {
    const section = [p.section.id && `#${p.section.id}`, p.section.heading && `"${p.section.heading}"`].filter(Boolean).join(' ') || p.selector;
    const widths = p.widths.map((w) => `${w.short.height}px beside ${w.tall.height}px at ${w.width} (${w.empty}px empty ${w.where})`).join('; ');
    return `${short(p.page)} ${section}: ${p.short.what}, ${widths}`;
  });

// ---------------------------------------------------------------- report

/** The same problem on several pages and devices is one finding. */
const grouped = new Map();
for (const f of failures) {
  const id = `${f.check}|${f.key}`;
  if (!grouped.has(id)) grouped.set(id, { check: f.check, line: f.line, pages: new Set(), devices: new Set(), texts: new Set(), count: 0 });
  const g = grouped.get(id);
  if (f.text !== undefined) g.texts.add(f.text);
  g.pages.add(f.page);
  g.devices.add(f.device);
  g.count += 1;
}
const findings = [...grouped.values()].sort((a, b) => b.pages.size - a.pages.size);
const where = (g) => {
  const devices = g.devices.size === 2 ? 'both' : [...g.devices][0];
  const pages = g.pages.size === PAGES.length && PAGES.length > 1 ? 'all pages' : [...g.pages].map(short).slice(0, 3).join(' ') + (g.pages.size > 3 ? ` +${g.pages.size - 3}` : '');
  return `[${devices}; ${pages}]`;
};

const pagesWith = (check) => new Set(failures.filter((f) => f.check === check).map((f) => f.page)).size;
const distinct = (check) => findings.filter((g) => g.check === check).length;
const ok = (check) => !failures.some((f) => f.check === check);
const totalOf = (check) => failures.filter((f) => f.check === check).length;
const n = PAGES.length;
let unclear = 0;
each((_p, _d, found) => {
  unclear += found.contrast.incomplete;
});
const summary = {
  overflow: ok('overflow') ? 'no sideways overflow' : `${distinct('overflow')} distinct (${totalOf('overflow')} page-device hits) on ${pagesWith('overflow')}/${n} pages`,
  images: ok('images')
    ? `no broken images or failed same-origin requests${crossOrigin.length ? ` (${new Set(crossOrigin.map((c) => c.url)).size} cross-origin failures in the json)` : ''}`
    : `${distinct('images')} distinct broken images/failed requests on ${pagesWith('images')}/${n} pages`,
  phone: phoneSkipped ? `skipped: ${phoneSkipped}` : ok('phone') ? 'header tel: link visible on every page and device'
    : `${pagesWith('phone')}/${n} pages lack a visible header tel: link (phone ${failures.filter((f) => f.check === 'phone' && f.device === 'phone').length}, desktop ${failures.filter((f) => f.check === 'phone' && f.device === 'desktop').length})`,
  contrast: (ok('contrast') ? 'no color-contrast failures'
    : `${totalOf('contrast')} failing elements (page-device hits) in ${distinct('contrast')} colour pairs, on ${pagesWith('contrast')}/${n} pages`)
    + (unclear ? `; ${unclear} elements axe could not judge (text over an image or gradient: check by eye; each in the json's contrastUnclear)` : ''),
  headings: ok('headings') ? 'one h1 per page, no empty or template-label headings' : `${distinct('headings')} distinct problems on ${pagesWith('headings')}/${n} pages`,
  'tap-targets': ok('tap-targets') ? `no phone tap target under ${TAP_TARGETS.size}px crowds another`
    : `${distinct('tap-targets')} crowded pairs (${totalOf('tap-targets')} page hits) on ${pagesWith('tap-targets')}/${n} pages: make each ${TAP_TARGETS.size}px, or space them apart`,
  'dead-space': places.size
    ? `${places.size} likely cases on ${new Set(warnings.map((w) => w.page)).size}/${n} pages: look at each and judge (a warning, never a failure)`
    : `no column leaves a large empty area beside its neighbour (at ${DEVICES.desktop.width} and ${TABLET.width})`,
};
if (phoneSkipped) failures.push({ check: 'phone-note', line: phoneSkipped });
/** Each element axe could not judge, once for the devices and pages it is on. */
const unclearAt = new Map();
each((page, device, found) => {
  for (const u of found.contrast.unclear ?? []) {
    const id = `${u.path}|${u.text}`;
    if (!unclearAt.has(id)) unclearAt.set(id, { ...u, devices: new Set(), pages: new Set() });
    unclearAt.get(id).devices.add(device);
    unclearAt.get(id).pages.add(short(page));
  }
});

const seconds = Math.round((Date.now() - started) / 1000);
const details = {
  root: START ? START.href : ROOT,
  ranAt: new Date().toISOString(),
  seconds,
  devices: DEVICES,
  summary,
  runErrors,
  findings: findings.map((g) => ({ check: g.check, line: g.line, ...(g.texts.size > 1 ? { texts: [...g.texts] } : {}), devices: [...g.devices], pages: [...g.pages].map(short) })),
  failures: failures.filter((f) => f.check !== 'phone-note').map(({ key, ...f }) => ({ ...f, page: short(f.page) })),
  warnings: warnings.map((w) => ({ ...w, page: short(w.page) })),
  contrastUnclear: [...unclearAt.values()].map((u) => ({ ...u, devices: [...u.devices], pages: [...u.pages] })),
  crossOriginFailures: crossOrigin.map((c) => ({ ...c, page: short(c.page) })),
  ignoredPrefetchMisses: [...prefetchMisses].sort(),
  pages: Object.fromEntries(
    PAGES.map((page) => {
      const r = results[page] ?? {};
      const entry = {};
      for (const device of DEVICE_NAMES) {
        const f = r[device];
        if (!f || f.error) {
          entry[device] = { error: f?.error ?? 'not run' };
          continue;
        }
        entry[device] = {
          headings: f.headings.map((h) => `h${h.level} ${h.text}`),
          scrollsSideways: f.scrollsBy,
          overflow: f.overflow,
          brokenImages: f.brokenImages,
          imagesNotLoaded: f.notLoaded,
          tel: f.tel,
          contrastIncomplete: f.contrast.incomplete,
        };
      }
      // The headings are usually the same on both devices; keep one list then.
      if (JSON.stringify(entry.phone?.headings) === JSON.stringify(entry.desktop?.headings) && entry.phone) delete entry.phone.headings;
      return [short(page), entry];
    }),
  ),
};
mkdirSync(dirname(JSON_OUT), { recursive: true });
writeFileSync(JSON_OUT, `${JSON.stringify(details, null, 2)}\n`);

const out = [`check-look: ${n} pages x ${DEVICE_NAMES.length} devices in ${seconds}s`];
for (const check of CHECKS.filter(runs)) out.push(`${check.padEnd(9)} ${ok(check) ? 'ok  ' : 'FAIL'} ${summary[check]}`);
if (runs('dead-space')) out.push(`dead-space ${places.size ? 'warn' : 'ok  '} ${summary['dead-space']}`);
if (runErrors.length) out.push(`errors    ${runErrors.length} page loads failed: ${runErrors.slice(0, 3).map((e) => `${short(e.page)} ${e.device}: ${e.error}`).join('; ')}`);
// The top failures, taken from each failing check in turn so one noisy check does not hide the others.
const queues = CHECKS.map((check) => findings.filter((g) => g.check === check)).filter((q) => q.length);
const top = [];
for (let i = 0; top.length < TOP_LINES && queues.some((q) => q.length > i); i += 1) {
  for (const q of queues) if (q[i] && top.length < TOP_LINES) top.push(q[i]);
}
if (top.length) {
  out.push('top failures:');
  top.sort((a, b) => CHECKS.indexOf(a.check) - CHECKS.indexOf(b.check));
  for (const g of top) out.push(`  ${g.check}: ${g.line}${g.texts.size > 1 ? ` +${g.texts.size - 1} more elements` : ''} ${where(g)}`);
  if (findings.length > top.length) out.push(`  … ${findings.length - top.length} more`);
}
if (placeLines.length) {
  out.push('dead space to look at (the short column first):');
  for (const line of placeLines.slice(0, TOP_LINES)) out.push(`  ${line}`);
  if (placeLines.length > TOP_LINES) out.push(`  … ${placeLines.length - TOP_LINES} more`);
}
const shown = relative(process.cwd(), JSON_OUT);
out.push(`full details: ${shown.startsWith('..') ? JSON_OUT : shown}`);
console.log(out.join('\n'));
process.exit(failures.some((f) => f.check !== 'phone-note') || runErrors.length ? 1 : 0);
