#!/usr/bin/env node
/**
 * Serves the built site (`out/`) at http://localhost:4400/, as a static host would: `/x/` is `/x/index.html`, and
 * each old address in src/content/redirects.json answers with a permanent redirect to its new one, as the host will
 * send it. Build first (`npm run build`).
 *
 *   node scripts/serve.mjs [--port 4400] [--root out] [--redirects src/content/redirects.json]
 *
 * An old address matches with or without its last slash; one written with a query (`/?quote=c`) matches only that
 * query. A port already in use is said plainly, with the way out.
 */
import { existsSync, readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const USAGE = 'usage: node scripts/serve.mjs [--port 4400] [--root out] [--redirects src/content/redirects.json]   serves the build, with its redirects, until stopped';
const HELP = `${USAGE}
Serves the build (npm run build first) at http://localhost:<port>/, as a static host would:
  /x/ and /x are x/index.html, or x.html where there is one; anything else is 404.html, with a 404.
  Each old address in the redirects file answers 301 to its new one. It matches with or without its last slash;
  one written with a query (/?quote=c) matches only that query. Every answer is noindex.
  It runs until stopped: start it in the background, on a port of your own, and stop it when done
  (pkill -f "serve.mjs --port <port>"). A port in use fails with a line saying so: pick another.`;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.txt': 'text/plain', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.ico': 'image/x-icon', '.xml': 'application/xml',
};

const bare = (path) => {
  let decoded = path;
  try {
    decoded = decodeURI(path);
  } catch {
    /* Keep it as written. */
  }
  return decoded.replace(/(.)\/$/, '$1');
};

/** The address an old one goes to (`{ redirects: [{ from, to }] }`), or null. `url` is the path and query asked for. */
export function redirectFor(url, redirects) {
  const [path, query = ''] = url.split('#')[0].split('?');
  for (const { from, to } of redirects) {
    const [fromPath, fromQuery] = String(from).split('?');
    if (bare(fromPath) !== bare(path)) continue;
    if (fromQuery !== undefined && new URLSearchParams(fromQuery).toString() !== new URLSearchParams(query).toString()) continue;
    return to;
  }
  return null;
}

/** The old addresses in `file`, or none when there is no file. */
export function readRedirects(file) {
  if (!file || !existsSync(file)) return [];
  return JSON.parse(readFileSync(file, 'utf8')).redirects ?? [];
}

async function fileFor(root, urlPath) {
  let path;
  try {
    path = join(root, normalize(decodeURIComponent(urlPath.split('?')[0])));
  } catch {
    return null;
  }
  // A `..` path that climbs out of the build is refused.
  if (!path.startsWith(root)) return null;
  try {
    if ((await stat(path)).isDirectory()) path = join(path, 'index.html');
    await stat(path);
    return path;
  } catch {
    try {
      await stat(`${path}.html`);
      return `${path}.html`;
    } catch {
      return null;
    }
  }
}

/**
 * Starts serving `root` on `port`, with `redirects`. Resolves with the server once it listens; rejects with a plain
 * message when the port is in use or cannot be used.
 */
export function serve({ root, port = 4400, redirects = [] }) {
  const server = createServer(async (req, res) => {
    const url = req.url ?? '/';
    const to = redirectFor(url, redirects);
    if (to) {
      res.writeHead(301, { Location: to, 'X-Robots-Tag': 'noindex' });
      res.end();
      return;
    }
    const path = await fileFor(root, url.split('#')[0]);
    if (!path) {
      res.writeHead(404, { 'Content-Type': TYPES['.html'], 'X-Robots-Tag': 'noindex' });
      res.end(await readFile(join(root, '404.html')).catch(() => 'Not found'));
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'X-Robots-Tag': 'noindex' });
    res.end(await readFile(path));
  });
  return new Promise((ready, reject) => {
    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE') reject(new Error(`port ${port} is in use: another server is running there. Stop it, or pick another port with --port <n>`));
      else if (error.code === 'EACCES') reject(new Error(`port ${port} cannot be used without special rights: pick one from 1024 up with --port <n>`));
      else reject(error);
    });
    server.listen(port, () => ready(server));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log(HELP);
    process.exit(0);
  }
  const value = (name, fallback) => {
    const at = process.argv.indexOf(`--${name}`);
    return at === -1 ? fallback : process.argv[at + 1];
  };
  const root = resolve(PROJECT, value('root', 'out'));
  const port = Number(value('port', 4400));
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(`serve: --port ${value('port')} is not a port\n${USAGE}`);
    process.exit(2);
  }
  if (!existsSync(join(root, 'index.html'))) {
    console.error(`serve: no build at ${root} (run: npm run build)`);
    process.exit(2);
  }
  const redirects = readRedirects(resolve(PROJECT, value('redirects', 'src/content/redirects.json')));
  try {
    await serve({ root, port, redirects });
  } catch (error) {
    console.error(`serve: ${error.message}`);
    process.exit(1);
  }
  console.log(`site: http://localhost:${port}/${redirects.length ? ` (${redirects.length} old addresses redirected)` : ''}`);
}
