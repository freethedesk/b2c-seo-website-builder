#!/usr/bin/env node
/**
 * A page kept at a live address that ends in .html (`/perth/electrician.html`, an address Google already ranks)
 * exports as a folder, `<name>.html/index.html`: with trailingSlash on, Next writes every app page that way, whatever
 * its last segment. A static host asked for `/<name>.html` then finds a folder, not the file, and most hosts add no
 * slash to a path ending in a file name, so the live address would not load. This turns each such folder into the
 * file itself, so the export holds the exact path. The folder's RSC payloads go with it: a link to the page then
 * loads it as a full page, which is all a static page needs.
 *
 *   node scripts/html-pages.mjs [<root>]     default out/. `npm run build` runs it (postbuild); a bare
 *                                             `npx next build` skips it: run it after.
 *
 * Nothing else changes: an export with no folder ending in .html is left as it is.
 */
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Every folder under `root` named `*.html` that holds an index.html, replaced by that file; returns their paths. */
export function flattenHtmlPages(root) {
  const done = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (!statSync(full).isDirectory()) continue;
      if (name.endsWith('.html') && existsSync(join(full, 'index.html'))) {
        const html = readFileSync(join(full, 'index.html'));
        rmSync(full, { recursive: true, force: true });
        writeFileSync(full, html);
        done.push(relative(root, full));
      } else {
        walk(full);
      }
    }
  };
  if (existsSync(root)) walk(root);
  return done;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log('usage: node scripts/html-pages.mjs [<root>]   turns each <name>.html/ folder of the build (default out/) into the file');
    process.exit(0);
  }
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)), process.argv[2] ?? 'out');
  const done = flattenHtmlPages(root);
  console.log(`html-pages: ${done.length ? done.join(', ') : 'none'} in ${relative(process.cwd(), root) || '.'}`);
}
