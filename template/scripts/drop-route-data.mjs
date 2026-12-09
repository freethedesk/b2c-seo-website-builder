#!/usr/bin/env node
/**
 * Deletes the page data Next writes beside each page of the export, for changing pages in place (`index.txt`,
 * `<name>.txt`) and for fetching pages ahead (`__next.*.txt`). The site's links are plain `<a>`
 * (src/components/common/Link.tsx): a click loads the next page whole, as on any static site, so nothing asks for
 * these files, and they are about half of a large site's upload. The data inside each page's HTML stays.
 *
 *   node scripts/drop-route-data.mjs [<root>]    default out/. `npm run build` runs it (postbuild), after html-pages.mjs.
 *
 * A file goes only when it is page data three ways over: named as Next names it (`__next.*.txt`, or `<name>.txt`
 * beside the page `<name>.html` or `<name>/index.html`), starting as Next's data starts (`1:"…`, `:HL[…`), and
 * neither one of the site's own files (public/) nor named by any page. So robots.txt, llms.txt and a business's own
 * .txt downloads stay.
 */
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** How Next's data starts: a row `1:"$Sreact.fragment"` or `2:I[…`, or the head's `:HL[…`. */
const DATA = /^(?:[0-9a-f]{1,6}:[["{$A-Z]|:[A-Z]{1,2}\[)/;

const startsAsData = (file) => {
  const fd = openSync(file, 'r');
  const head = Buffer.alloc(16);
  const read = readSync(fd, head, 0, 16, 0);
  closeSync(fd);
  return DATA.test(head.subarray(0, read).toString('latin1'));
};

/** Every file under `dir`, as full paths; `_next/` (scripts, styles, fonts) is left out. */
const filesIn = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === '_next' ? [] : filesIn(full);
    return [full];
  });

/** The paths, from the root, of every .txt a page names in an href or src. */
function namedByPages(root, files) {
  const named = new Set();
  for (const page of files.filter((file) => file.endsWith('.html'))) {
    const html = readFileSync(page, 'utf8');
    if (!/\.txt\b/i.test(html)) continue;
    const base = new URL(`/${relative(root, page).split(sep).join('/')}`, 'http://site');
    for (const [, value] of html.matchAll(/\b(?:href|src)\s*=\s*["']([^"']+)["']/gi)) {
      try {
        const { pathname } = new URL(value.replace(/&amp;/g, '&'), base);
        if (pathname.toLowerCase().endsWith('.txt')) named.add(decodeURIComponent(pathname).replace(/^\/+/, ''));
      } catch {
        // Not an address.
      }
    }
  }
  return named;
}

/** Deletes the page data under `root` (the export); `publicDir` holds the site's own files. Returns what went. */
export function dropRouteData(root, publicDir) {
  if (!existsSync(root)) return { files: 0, bytes: 0 };
  const files = filesIn(root);
  const named = namedByPages(root, files);
  let count = 0;
  let bytes = 0;
  for (const file of files) {
    const name = file.slice(file.lastIndexOf(sep) + 1);
    if (!name.endsWith('.txt')) continue;
    const path = relative(root, file).split(sep).join('/');
    if (named.has(path) || (publicDir && existsSync(join(publicDir, path)))) continue;
    const stem = file.slice(0, -'.txt'.length);
    const asNextNamesIt = name.startsWith('__next.') || existsSync(`${stem}.html`) || existsSync(join(stem, 'index.html'));
    if (!asNextNamesIt || !startsAsData(file)) continue;
    bytes += statSync(file).size;
    rmSync(file);
    count += 1;
  }
  return { files: count, bytes };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log('usage: node scripts/drop-route-data.mjs [<root>]   deletes the page data (.txt) Next writes beside each page of the build (default out/)');
    process.exit(0);
  }
  const project = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const root = resolve(project, process.argv[2] ?? 'out');
  const { files, bytes } = dropRouteData(root, join(project, 'public'));
  console.log(`drop-route-data: ${files} page data files deleted (${(bytes / 1048576).toFixed(1)} MB) in ${relative(process.cwd(), root) || '.'}`);
}
