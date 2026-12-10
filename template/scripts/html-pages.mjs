#!/usr/bin/env node
/**
 * A page kept at an address ending in .html (`/perth/electrician.html`) exports as a folder, `<name>.html/index.html`,
 * since trailingSlash is on. Most static hosts add no slash to a file name, so the address wouldn't load: this turns
 * each such folder into the file. `npm run build` runs it (postbuild); a bare `npx next build` doesn't.
 */
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
