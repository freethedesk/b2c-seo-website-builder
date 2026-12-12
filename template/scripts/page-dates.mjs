#!/usr/bin/env node
/**
 * The day each page's text last changed, for the sitemap's lastmod and the page markup's dateModified. `npm run build`
 * runs it first (prebuild). It keeps src/content/dates.json: per page path, a digest of the page's file and the day.
 * A page whose file is unchanged keeps its day; a new or changed one takes the day its file was last written, in the
 * business's time zone. So a rebuild moves no date, and no date is made up: commit the file with the pages.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import matter from 'gray-matter';

const NOTE = 'Written by scripts/page-dates.mjs before each build: the day each page\'s text last changed. Commit it with the pages.';

export function digest(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

/** YYYY-MM-DD of a moment, in a time zone (the business's; else the machine's). */
export function dayOf(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/**
 * `pages`: `[{ path, text, written }]`, `written` the file's modification time. Returns the new ledger's pages and what
 * changed. A page no longer there is dropped.
 */
export function updateDates(previous, pages, timeZone) {
  const next = {};
  const changed = [];
  for (const page of pages) {
    const hash = digest(page.text);
    const was = previous[page.path];
    if (was && was.digest === hash && was.updated) {
      next[page.path] = was;
    } else {
      next[page.path] = { digest: hash, updated: dayOf(page.written, timeZone) };
      changed.push(page.path);
    }
  }
  const dropped = Object.keys(previous).filter((p) => !(p in next));
  return { pages: next, changed, dropped };
}

/** Every Markdown page under src/content with a `path` in its frontmatter, whatever folder holds it. */
export function readPages(contentDir) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.md')) {
        const text = readFileSync(full, 'utf8');
        let path;
        try {
          path = matter(text).data.path;
        } catch {
          continue;
        }
        if (typeof path === 'string' && path.startsWith('/')) out.push({ path, text, written: statSync(full).mtime });
      }
    }
  };
  if (existsSync(contentDir)) walk(contentDir);
  return out;
}

function timeZoneOf(root) {
  const file = join(root, 'src/content/business.ts');
  if (!existsSync(file)) return undefined;
  const zone = readFileSync(file, 'utf8').match(/\btimeZone:\s*['"]([^'"]+)['"]/)?.[1];
  try {
    if (zone) new Intl.DateTimeFormat('en', { timeZone: zone });
    return zone;
  } catch {
    return undefined;
  }
}

export function run(root) {
  const contentDir = join(root, 'src/content');
  const file = join(contentDir, 'dates.json');
  const before = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const { pages, changed, dropped } = updateDates(before.pages ?? {}, readPages(contentDir), timeZoneOf(root));
  if (changed.length || dropped.length || before.note !== NOTE) {
    writeFileSync(file, `${JSON.stringify({ note: NOTE, pages }, null, 1)}\n`);
  }
  return { file, changed, dropped, total: Object.keys(pages).length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log(`usage: node scripts/page-dates.mjs   keeps src/content/dates.json: the day each page's text last changed (npm run build runs it first)
A page whose file is unchanged keeps its day; a new or changed one takes the day its file was written, in business.ts's timeZone.
The sitemap's lastmod and each page's dateModified come from it. Commit it with the pages.`);
    process.exit(0);
  }
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const { file, changed, dropped, total } = run(root);
  const what = [changed.length ? `${changed.length} new or changed` : '', dropped.length ? `${dropped.length} gone` : ''].filter(Boolean).join(', ');
  console.log(`page-dates: ${total} pages in ${relative(process.cwd(), file)}${what ? ` (${what})` : ', none changed'}`);
}
