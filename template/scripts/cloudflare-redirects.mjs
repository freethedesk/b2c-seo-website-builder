#!/usr/bin/env node
/**
 * Writes out/_redirects for Cloudflare (developers.cloudflare.com/workers/static-assets/redirects/) from
 * src/content/redirects.json, keeping to its rules:
 *   - 2,000 static redirects at most, 1,000 characters a line; the first line for an address wins.
 *   - A redirect is followed even where a file matches, so an old address that is still a page is left out.
 *   - No query string is matched, so an old address with one is left out: the page at its path loads.
 *   - `*` and `:name` are patterns, so an old address holding either is left out.
 *   - Its docs don't say a source matches with and without its last slash, so each is written as given and then,
 *     while there is room, in its other form.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const STATIC_LIMIT = 2000;
export const LINE_LIMIT = 1000;

/**
 * A path or address in its encoded form, keeping escapes already there as they are (%3F stays %3F, never %253F): no
 * space can split a line.
 */
export const encode = (value) =>
  String(value)
    .split(/(%[0-9a-f]{2})/i)
    .map((part, at) => (at % 2 ? part.toUpperCase() : encodeURI(part)))
    .join('');

const decode = (value) => {
  try {
    return decodeURI(value);
  } catch {
    return value;
  }
};

const isFile = (path) => /\.[a-z0-9]{1,8}$/i.test(path);

export function otherForm(path) {
  if (path === '/' || isFile(path)) return null;
  return path.endsWith('/') ? path.slice(0, -1) : `${path}/`;
}

/**
 * Whether `path` under `root` is there, letter case and all: on a disk that ignores case (macOS), /Tall-Fences/ would
 * otherwise find the tall-fences/ folder, though the host serves only the address as built.
 */
export function existsExact(root, path) {
  const parts = String(path).split('/').filter(Boolean);
  let dir = root;
  for (const part of parts) {
    let names;
    try {
      names = readdirSync(dir);
    } catch {
      return false;
    }
    if (!names.some((name) => name.normalize('NFC') === part.normalize('NFC'))) return false;
    dir = join(dir, part);
  }
  return existsSync(dir);
}

export function pageIn(root) {
  return (path) => existsExact(root, join(path, 'index.html')) || (isFile(path) && existsExact(root, path));
}

/** `skipped`: what was left out and why; `over`: old addresses past the limit; `unpaired`: other forms left out. */
export function redirectLines(redirects, { isPage = () => false } = {}) {
  const skipped = [];
  const given = [];
  const others = [];
  for (const { from, to } of redirects) {
    const raw = String(from ?? '').trim();
    const [path, query] = raw.split('#')[0].split('?');
    const why = !raw.startsWith('/')
      ? 'not a path of the site'
      : !String(to ?? '').trim()
        ? 'goes nowhere'
        : query !== undefined
          ? 'Cloudflare matches no query string: the page at its path loads'
          : /[*]|\/:/.test(path)
            ? 'holds * or :, which Cloudflare reads as a pattern'
            : isPage(decode(path))
              ? 'still a page of the site'
              : null;
    if (why) {
      skipped.push({ from: raw, why });
      continue;
    }
    const target = encode(String(to).trim());
    given.push([encode(path), target, raw]);
    const other = otherForm(path);
    if (other && !isPage(decode(other))) others.push([encode(other), target]);
  }

  const lines = [];
  const seen = new Set();
  let over = 0;
  let unpaired = 0;
  for (const [source, target, raw] of given) {
    if (seen.has(source)) continue;
    const line = `${source} ${target} 301`;
    if (line.length > LINE_LIMIT) {
      skipped.push({ from: raw, why: `longer than Cloudflare's ${LINE_LIMIT} characters a line` });
      continue;
    }
    if (lines.length >= STATIC_LIMIT) {
      over += 1;
      continue;
    }
    seen.add(source);
    lines.push(line);
  }
  for (const [source, target] of others) {
    if (seen.has(source)) continue;
    const line = `${source} ${target} 301`;
    if (line.length > LINE_LIMIT) continue;
    if (lines.length >= STATIC_LIMIT) {
      unpaired += 1;
      continue;
    }
    seen.add(source);
    lines.push(line);
  }
  return { lines, skipped, over, unpaired };
}

export function readRedirects(file) {
  if (!existsSync(file)) return [];
  return JSON.parse(readFileSync(file, 'utf8')).redirects ?? [];
}

export function writeRedirects(root, redirectsFile) {
  const result = redirectLines(readRedirects(redirectsFile), { isPage: pageIn(root) });
  if (result.lines.length) {
    const head = "# The original site's old addresses, each to its new page (src/content/redirects.json). Written by the build.";
    writeFileSync(join(root, '_redirects'), `${head}\n${result.lines.join('\n')}\n`);
  }
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log('usage: node scripts/cloudflare-redirects.mjs [<root>] [--redirects <file>]   writes <root>/_redirects (default out/) for Cloudflare from src/content/redirects.json');
    process.exit(0);
  }
  const project = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const at = args.indexOf('--redirects');
  const file = resolve(project, at >= 0 ? args[at + 1] : 'src/content/redirects.json');
  const rootArg = args.find((arg, i) => !arg.startsWith('--') && args[i - 1] !== '--redirects');
  const root = resolve(project, rootArg ?? 'out');
  if (!existsSync(root)) {
    console.error(`cloudflare-redirects: no build at ${relative(process.cwd(), root) || '.'}: run npm run build`);
    process.exit(1);
  }
  const { lines, skipped, over, unpaired } = writeRedirects(root, file);
  const where = relative(process.cwd(), join(root, '_redirects'));
  console.log(lines.length ? `cloudflare-redirects: ${lines.length} line${lines.length === 1 ? '' : 's'} in ${where}` : 'cloudflare-redirects: no old addresses, no _redirects');
  for (const { from, why } of skipped) console.log(`cloudflare-redirects: left out ${from}: ${why}`);
  if (over) console.log(`cloudflare-redirects: WARNING ${over} old address${over === 1 ? '' : 'es'} over Cloudflare's ${STATIC_LIMIT} left out. Fold them into fewer redirects in the plan; a live build fails until then.`);
  else if (unpaired) console.log(`cloudflare-redirects: ${unpaired} old address${unpaired === 1 ? '' : 'es'} written in one form only (with or without the last slash): the ${STATIC_LIMIT} limit`);
}
