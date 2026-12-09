#!/usr/bin/env node
/**
 * Every internal href and src in the built site resolves to a file in `out/`, and every old address in
 * src/content/redirects.json goes to a page that exists. A link to the original site's own address is counted: in a
 * preview (plan.json `preview`) no click leaves for the site it previews, so one fails the check. A link to any
 * other site must carry rel="nofollow": one without it fails. Run after `npm run build`.
 *
 *   node scripts/check-links.mjs [--root <build>]     default out/
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.argv.includes('--help')) {
  console.log('usage: node scripts/check-links.mjs [--root <build>]   every link, file and redirect of the build (default out/) resolves');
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
    if (!isFile && !existsSync(join(target, 'index.html'))) broken.set(to, [`redirects.json (from ${from})`]);
    // An old address sent to a section (`/page/#prices`) needs that section's id on the page.
    else if (anchor && !isFile && !readFileSync(join(target, 'index.html'), 'utf8').includes(`id="${anchor}"`)) {
      broken.set(to, [`redirects.json (from ${from}): the page has no section with id="${anchor}"`]);
    }
    if (existsSync(join(ROOT, from, 'index.html'))) broken.set(from, ['redirects.json: an old address that is still a page']);
  }
}
for (const [url, from] of broken) console.error(`broken: ${url}  <- ${from.slice(0, 3).join(', ')}`);
const clicks = [...leaving.values()].reduce((sum, from) => sum + from.length, 0);
if (plan.preview) for (const [url, from] of [...leaving].slice(0, 20)) console.error(`opens the original site: ${url}  <- ${from.slice(0, 3).join(', ')}`);
for (const [url, from] of [...followed].slice(0, 20)) console.error(`no nofollow: ${url}  <- ${from.slice(0, 3).join(', ')}`);
console.log(`links: ${pages.length} pages, ${moved} old addresses, ${broken.size} broken${clicks ? `, ${clicks} links open the original site` : ''}${followed.size ? `, ${followed.size} outside links without nofollow` : ''}`);
process.exit(broken.size || followed.size || (plan.preview && clicks) ? 1 : 0);
