#!/usr/bin/env node
/**
 * Every internal href and src in the built site resolves to a file in `out/`, and every old address in
 * src/content/redirects.json goes to a page that exists. A link to the original site's own address is counted: in a
 * preview (plan.json `preview`) no click leaves for the site it previews, so one fails the check. A link to any
 * other site must carry rel="nofollow": one without it fails. Run after `npm run build`.
 *
 * Section links too: every link to a section (`#prices` on the same page, `/services/#landscaping` on another, and
 * an old address redirected to one) must find an element with that id on that page, and no page may give one id to
 * two elements (a link to it lands on the first).
 *
 *   node scripts/check-links.mjs [--root <build>]     default out/
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The page's own markup, without scripts, styles and templates, whose text is not the page's elements. */
const markup = (html) => html.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, '');

const decode = (value) => {
  try {
    return decodeURIComponent(value.replace(/&amp;/g, '&'));
  } catch {
    return value;
  }
};

/** Every id on a page, with how many elements carry it. An `<a name>` is a place a link can land too. */
export function idsOf(html) {
  const ids = new Map();
  for (const [, id] of markup(html).matchAll(/<[a-zA-Z][^>]*?\sid="([^"]*)"/g)) {
    const value = decode(id);
    if (value) ids.set(value, (ids.get(value) ?? 0) + 1);
  }
  for (const [, name] of markup(html).matchAll(/<a\b[^>]*?\sname="([^"]+)"/g)) if (!ids.has(decode(name))) ids.set(decode(name), 1);
  return ids;
}

/** The section links on a page: `{ path, id }`, `path` empty for the page itself. `#`, `#top` and text links are none. */
export function sectionLinks(html) {
  const links = [];
  for (const [, href] of markup(html).matchAll(/<a\b[^>]*?\shref="([^"]*#[^"]*)"/g)) {
    if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(href)) continue;
    const at = href.indexOf('#');
    const id = decode(href.slice(at + 1));
    if (!id || id === 'top' || id.startsWith(':~:')) continue;
    links.push({ path: href.slice(0, at).split('?')[0], id });
  }
  return links;
}

/** The page a path is in the build: its index.html, or a kept `.html` file; null for a file that is not a page. */
export function pageFile(root, path) {
  const target = join(root, decode(path));
  if (existsSync(target) && statSync(target).isFile()) return /\.html?$/i.test(target) ? target : null;
  if (existsSync(join(target, 'index.html'))) return join(target, 'index.html');
  if (existsSync(`${target}.html`)) return `${target}.html`;
  return null;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log(`usage: npm run check:links -- [--root <build>]   the build, default out/ (npm run build first)
Fails:
  - an internal href or src with no file in the build;
  - an old address in src/content/redirects.json that goes to no page;
  - a link to a section (#prices, /services/#gas, or an old address redirected to one) whose page has no such id;
  - one id on two elements of a page;
  - in a preview (plan.json "preview"), a link to the site it previews;
  - a link to any other site without rel="nofollow".`);
    process.exit(0);
  }
  const rootAt = process.argv.indexOf('--root');
  const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)), rootAt === -1 ? 'out' : process.argv[rootAt + 1]);
  if (!existsSync(ROOT)) {
    console.error(`links: no build at ${ROOT} (run: npm run build)`);
    process.exit(2);
  }
  const walk = (d) => readdirSync(d).flatMap((e) => (statSync(join(d, e)).isDirectory() ? walk(join(d, e)) : [join(d, e)]));
  const pages = walk(ROOT).filter((f) => f.endsWith('.html'));
  const broken = new Map();
  const host = (address) => {
    try {
      return new URL(/^https?:/.test(address) ? address : `https://${address}`).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  };
  const PLAN = resolve(fileURLToPath(new URL('../plan.json', import.meta.url)));
  const plan = existsSync(PLAN) ? JSON.parse(readFileSync(PLAN, 'utf8')) : {};
  const original = plan.site ? host(plan.site) : '';
  const leaving = new Map();
  const followed = new Map();
  /** Each page's ids, read once. */
  const idCache = new Map();
  const idsAt = (file) => {
    if (!idCache.has(file)) idCache.set(file, idsOf(readFileSync(file, 'utf8')));
    return idCache.get(file);
  };
  const noSection = new Map();
  const twice = [];
  const shown = (file) => `/${relative(ROOT, file)}`.replace(/index\.html$/, '');

  for (const page of pages) {
    const html = readFileSync(page, 'utf8');
    for (const [tag] of html.matchAll(/<a\b[^>]*>/g)) {
      const url = tag.match(/\bhref="(https?:\/\/[^"]+)"/)?.[1];
      if (!url) continue;
      if (original && host(url.replace(/&amp;/g, '&')) === original) leaving.set(url, [...(leaving.get(url) ?? []), relative(ROOT, page)]);
      else if (!/\brel="[^"]*\bnofollow\b/.test(tag)) followed.set(url, [...(followed.get(url) ?? []), relative(ROOT, page)]);
    }
    for (const [, url] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
      if (url.startsWith('//') || url.startsWith('/_next/')) continue;
      const target = join(ROOT, decodeURIComponent(url));
      const ok = existsSync(target) && (statSync(target).isFile() || existsSync(join(target, 'index.html')));
      if (!ok) broken.set(url, [...(broken.get(url) ?? []), relative(ROOT, page)]);
    }
    // Section links: the page they go to (this one, or another page of the build) has an element with the id.
    for (const { path, id } of sectionLinks(html)) {
      if (path && !path.startsWith('/')) continue;
      const target = path ? pageFile(ROOT, path) : page;
      // A link to a missing page is reported above; one to a file that is not a page (a PDF's #page=2) has no ids.
      if (!target || idsAt(target).has(id)) continue;
      const key = `${path || shown(page)}#${id}`;
      noSection.set(key, [...(noSection.get(key) ?? []), shown(page)]);
    }
    for (const [id, count] of idsAt(page)) if (count > 1) twice.push(`${shown(page)} gives id="${id}" to ${count} elements: a link to #${id} lands on the first`);
  }
  // The site's old addresses (src/content/redirects.json: `{ "redirects": [{ "from": "/old/", "to": "/new/" }] }`). The
  // host redirects them, so the page each goes to must exist, and no old address may be a page the site still builds.
  const REDIRECTS = resolve(fileURLToPath(new URL('../src/content/redirects.json', import.meta.url)));
  let moved = 0;
  if (existsSync(REDIRECTS)) {
    for (const { from, to } of JSON.parse(readFileSync(REDIRECTS, 'utf8')).redirects) {
      moved += 1;
      // An old address may also go to another site (a booking system): nothing here to check.
      if (/^https?:/.test(to)) continue;
      const [path, anchor] = to.split('#');
      const target = join(ROOT, decodeURIComponent(path));
      // An old download address may go to the same file in public/ (a PDF), not only to a page.
      const isFile = existsSync(target) && statSync(target).isFile();
      const page = pageFile(ROOT, path);
      if (!isFile && !page) broken.set(to, [`redirects.json (from ${from})`]);
      // An old address sent to a section (`/page/#prices`) needs that section's id on the page.
      else if (anchor && page && !idsAt(page).has(decode(anchor))) {
        broken.set(to, [`redirects.json (from ${from}): the page has no section with id="${anchor}"`]);
      }
      if (existsSync(join(ROOT, from, 'index.html'))) broken.set(from, ['redirects.json: an old address that is still a page']);
    }
  }
  for (const [url, from] of broken) console.error(`broken: ${url}  <- ${from.slice(0, 3).join(', ')}`);
  for (const [link, from] of noSection) console.error(`no section: ${link}: no element on that page has the id  <- ${from.slice(0, 3).join(', ')}${from.length > 3 ? ` +${from.length - 3}` : ''}`);
  for (const line of twice) console.error(`id twice: ${line}`);
  const clicks = [...leaving.values()].reduce((sum, from) => sum + from.length, 0);
  if (plan.preview) for (const [url, from] of [...leaving].slice(0, 20)) console.error(`opens the original site: ${url}  <- ${from.slice(0, 3).join(', ')}`);
  for (const [url, from] of [...followed].slice(0, 20)) console.error(`no nofollow: ${url}  <- ${from.slice(0, 3).join(', ')}`);
  console.log(
    `links: ${pages.length} pages, ${moved} old addresses, ${broken.size} broken${noSection.size ? `, ${noSection.size} section links to no section` : ''}${twice.length ? `, ${twice.length} ids used twice on a page` : ''}${clicks ? `, ${clicks} links open the original site` : ''}${followed.size ? `, ${followed.size} outside links without nofollow` : ''}`,
  );
  process.exit(broken.size || noSection.size || twice.length || followed.size || (plan.preview && clicks) ? 1 : 0);
}
