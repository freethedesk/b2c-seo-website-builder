#!/usr/bin/env node
/**
 * Writes out/_headers for Cloudflare (developers.cloudflare.com/workers/static-assets/headers/): security headers on
 * every page and file the host serves from out/. The worker's own answers (/api/*) don't get them. Its rules: 100 rules
 * at most, 2,000 characters a line.
 *
 * The Content-Security-Policy allows the site itself and what its settings load: the map's frame (business.ts mapEmbed,
 * a service-area block's map), Google Analytics where `live.analyticsId` is set, the sign-up box's post in live mode,
 * Cloudflare Turnstile's script and frame where the live form has `live.turnstileSiteKey`, and a custom component's
 * other sites (data.ts `loads`). Then every built page is read, and a page that loads from
 * anywhere else fails the build: on the host it would break.
 *
 * Next's static export puts some 40 inline scripts in each page, each different, so they can't be listed by hash within
 * the file's limits: script-src keeps 'unsafe-inline'. A script from another site still needs its origin listed.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LINE_LIMIT = 2000;

/**
 * A year, and no includeSubDomains: a business's other names (a webmail, an old shop, a booking system on its own
 * subdomain) may not all answer on https, and the header would lock visitors out of them for the year.
 */
export const HSTS = 'max-age=31536000';

/** The features no page of the library uses: a frame (a map, a video) can't ask for them either. */
export const PERMISSIONS = ['accelerometer', 'bluetooth', 'camera', 'display-capture', 'geolocation', 'gyroscope', 'hid', 'magnetometer', 'microphone', 'midi', 'serial', 'usb'];

/** Google's list for GA4 (developers.google.com/tag-platform/security/guides/csp). */
const GA4 = {
  script: ['https://*.googletagmanager.com'],
  img: ['https://*.google-analytics.com', 'https://*.googletagmanager.com'],
  connect: ['https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com'],
};

/** Where Turnstile's widget loads from (lib/forms.ts TURNSTILE_ORIGIN). */
export const TURNSTILE = 'https://challenges.cloudflare.com';

/** Where a Google Maps embed may redirect its frame (`policyOf`). */
const MAPS_REDIRECT = 'https://www.google.com';

const originOf = (url) => {
  try {
    const parsed = new URL(url);
    return /^https?:$/.test(parsed.protocol) ? parsed.origin : null;
  } catch {
    return null;
  }
};

/** An origin as data.ts `loads` names it: https, and nothing after the host but a port. `*.` may lead the host. */
export const isOrigin = (value) => /^https:\/\/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/i.test(String(value));

/** What the site loads, from its settings (`site` as data.ts defines it). */
export function sourcesOf(site) {
  const { business, settings } = site;
  const maps = [business.mapEmbed];
  for (const entry of site.entries()) for (const block of entry.data.blocks ?? []) if (block.type === 'service-area' && typeof block.map === 'string') maps.push(block.map);
  return {
    maps: maps.filter(Boolean),
    analyticsId: business.live?.analyticsId,
    signup: business.live?.mode === 'live' ? settings.footer?.signup?.send?.action : undefined,
    // As lib/forms.ts turnstileSiteKey: only where the live form posts.
    turnstile: Boolean(business.enquiryForm && business.live?.mode === 'live' && business.live.forms && business.live.turnstileSiteKey?.trim()),
    loads: settings.loads ?? {},
  };
}

const unique = (list) => [...new Set(list.filter(Boolean))];

/** Each directive's sources, from `sourcesOf`. A value in `loads` that is not an origin is a problem, not a source. */
export function policyOf({ maps = [], analyticsId, signup, turnstile = false, loads = {} } = {}) {
  const problems = [];
  const extra = (key) =>
    (loads[key] ?? []).filter((value) => {
      if (isOrigin(value)) return true;
      problems.push(`data.ts loads.${key}: '${value}' is not an origin (https://host)`);
      return false;
    });
  const ga = analyticsId ? GA4 : { script: [], img: [], connect: [] };
  const challenge = turnstile ? [TURNSTILE] : [];
  // maps.google.com/maps?...&output=embed redirects to www.google.com, and a frame's redirect is checked too.
  const mapFrames = maps.flatMap((map) => [originOf(map), MAPS_REDIRECT]);
  const frames = unique([...mapFrames, ...challenge, ...extra('frames')]);
  const directives = {
    'default-src': ["'self'"],
    'script-src': unique(["'self'", "'unsafe-inline'", ...ga.script, ...challenge, ...extra('scripts')]),
    'style-src': unique(["'self'", "'unsafe-inline'", ...extra('styles')]),
    'img-src': unique(["'self'", 'data:', ...ga.img, ...extra('images')]),
    'font-src': ["'self'"],
    'connect-src': unique(["'self'", ...ga.connect, ...extra('connect')]),
    'media-src': unique(["'self'", ...extra('media')]),
    'frame-src': frames.length ? frames : ["'none'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': unique(["'self'", originOf(signup ?? '')]),
    'frame-ancestors': ["'self'"],
  };
  return { directives, problems };
}

export const cspOf = (directives) =>
  Object.entries(directives)
    .map(([name, list]) => `${name} ${list.join(' ')}`)
    .join('; ');

export function headerLines(directives) {
  return [
    '/*',
    `  Strict-Transport-Security: ${HSTS}`,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    `  Permissions-Policy: ${PERMISSIONS.map((name) => `${name}=()`).join(', ')}`,
    '  X-Frame-Options: SAMEORIGIN',
    `  Content-Security-Policy: ${cspOf(directives)}`,
  ];
}

/** Whether `list` (a directive's sources) lets `url` load. Only an absolute http(s) address is asked about. */
export function allows(list, url) {
  const parsed = (() => {
    try {
      return new URL(url);
    } catch {
      return null;
    }
  })();
  if (!parsed) return true;
  return list.some((source) => {
    if (source === parsed.origin) return true;
    const wild = source.match(/^https:\/\/\*\.(.+)$/);
    return Boolean(wild) && parsed.protocol === 'https:' && parsed.hostname.endsWith(`.${wild[1]}`);
  });
}

/** Each tag that loads from another site, and the directive that must allow it. */
const LOADERS = [
  { tag: 'iframe', attr: 'src', directive: 'frame-src' },
  { tag: 'frame', attr: 'src', directive: 'frame-src' },
  { tag: 'script', attr: 'src', directive: 'script-src' },
  { tag: 'img', attr: 'src', directive: 'img-src' },
  { tag: 'img', attr: 'srcset', directive: 'img-src' },
  { tag: 'source', attr: 'srcset', directive: 'img-src' },
  { tag: 'source', attr: 'src', directive: 'media-src' },
  { tag: 'video', attr: 'src', directive: 'media-src' },
  { tag: 'audio', attr: 'src', directive: 'media-src' },
  { tag: 'form', attr: 'action', directive: 'form-action' },
  { tag: 'embed', attr: 'src', directive: 'object-src' },
  { tag: 'object', attr: 'data', directive: 'object-src' },
];

const KEY = { 'frame-src': 'frames', 'script-src': 'scripts', 'img-src': 'images', 'media-src': 'media', 'connect-src': 'connect', 'style-src': 'styles' };

/** The addresses in one page's HTML that `directives` would block, each with the tag and the directive. */
export function blockedIn(html, directives) {
  const blocked = [];
  for (const match of html.matchAll(/<(iframe|frame|script|img|source|video|audio|form|embed|object|link)\b([^>]*)>/gi)) {
    const tag = match[1].toLowerCase();
    const attrs = match[2];
    const get = (name) => attrs.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find((v) => v !== undefined);
    const checks = tag === 'link' ? (/\brel\s*=\s*["']?stylesheet/i.test(attrs) ? [{ attr: 'href', directive: 'style-src' }] : []) : LOADERS.filter((l) => l.tag === tag);
    for (const { attr, directive } of checks) {
      const value = get(attr);
      if (!value) continue;
      const urls = attr === 'srcset' ? value.split(',').map((part) => part.trim().split(/\s+/)[0]) : [value.replace(/&amp;/g, '&')];
      for (const url of urls) if (/^(https?:)?\/\//i.test(url) && !allows(directives[directive], new URL(url, 'https://x.invalid').href)) blocked.push({ tag, url, directive });
    }
  }
  return blocked;
}

function htmlFiles(root) {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (name !== '_next') walk(full);
      } else if (name.endsWith('.html')) files.push(full);
    }
  };
  walk(root);
  return files;
}

/** Writes `root`/_headers for `sources`, then reads every page. `problems`: what fails the build. */
export function writeHeaders(root, sources) {
  const { directives, problems } = policyOf(sources);
  const lines = headerLines(directives);
  for (const line of lines) if (line.length > LINE_LIMIT) problems.push(`a header line is ${line.length} characters, over Cloudflare's ${LINE_LIMIT}: list fewer origins in data.ts loads`);
  const head = '# Security headers for every page and file (scripts/cloudflare-headers.mjs). Written by the build.';
  writeFileSync(join(root, '_headers'), `${head}\n${lines.join('\n')}\n`);
  for (const file of htmlFiles(root)) {
    for (const { tag, url, directive } of blockedIn(readFileSync(file, 'utf8'), directives)) {
      const key = KEY[directive];
      const fix = key ? `add ${originOf(url)} to data.ts loads.${key}` : directive === 'form-action' ? 'a form posts to the site or, live, the sign-up box\'s send' : 'none is allowed';
      problems.push(`${relative(root, file)}: <${tag}> loads ${url}, which the Content-Security-Policy blocks (${directive}): ${fix}`);
    }
  }
  return { directives, problems };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log("usage: node scripts/cloudflare-headers.mjs [<root>]   writes <root>/_headers (default out/) for Cloudflare: security headers and a Content-Security-Policy from the site's settings; fails a page that loads from a site the policy blocks");
    process.exit(0);
  }
  const project = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const root = resolve(project, args.find((arg) => !arg.startsWith('--')) ?? 'out');
  if (!existsSync(root)) {
    console.error(`cloudflare-headers: no build at ${relative(process.cwd(), root) || '.'}: run npm run build`);
    process.exit(1);
  }
  process.chdir(project);
  const { createJiti } = await import('jiti');
  const src = resolve(project, 'src');
  const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
  const { site } = await jiti.import(`${src}/content/data.ts`);
  const { directives, problems } = writeHeaders(root, sourcesOf(site));
  const where = relative(process.cwd(), join(root, '_headers'));
  if (problems.length) {
    console.error(`cloudflare-headers: ${problems.length} problem${problems.length === 1 ? '' : 's'}:\n${problems.map((line) => `- ${line}`).join('\n')}`);
    process.exit(1);
  }
  const others = unique(Object.values(directives).flat().filter((source) => /^https/.test(source)));
  console.log(`cloudflare-headers: ${where}, other sites allowed: ${others.length ? others.join(' ') : 'none'}`);
}
