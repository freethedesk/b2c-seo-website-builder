#!/usr/bin/env node
/**
 * Serves the build (`out/`) as a static host would, each old address in redirects.json answering with a permanent
 * redirect as the host will (`--help`). An old address matches with or without its last slash; one with a query
 * matches only that query.
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const USAGE = 'usage: node scripts/serve.mjs [--port 4400] [--open] [--root out] [--redirects src/content/redirects.json]   serves the build, with its redirects, until stopped\n       node scripts/serve.mjs --free   prints a free port for a step to serve on, and stops';
const HELP = `${USAGE}
Serves the build (npm run build first) at http://localhost:<port>/, as a static host would:
  /x/ and /x are x/index.html, or x.html where there is one; anything else is 404.html, with a 404.
  Each old address in the redirects file answers 301 to its new one. It matches with or without its last slash;
  one written with a query (/?quote=c) matches only that query. Every answer is noindex.
  It runs until stopped: start it in the background, on a port of your own, and stop it when done
  (pkill -f "serve.mjs --port <port>"). A port in use fails with a line saying so: pick another.
  With no --port it takes 4400, or the next free port up to 4429. --open opens the site in the default browser
  once it answers. It prints the address and the way to stop it.
--free prints a port nothing uses, from 4430 to 4999 at random, and stops: a run picks one for the step that serves
  its build, so runs at once don't clash.`;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.txt': 'text/plain', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.ico': 'image/x-icon', '.xml': 'application/xml',
  '.webmanifest': 'application/manifest+json',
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

export function openCommand(url, platform = process.platform) {
  if (platform === 'darwin') return ['open', [url], {}];
  // `start` is a cmd built-in; its first quoted argument is a window title, so an empty one goes first.
  if (platform === 'win32') return ['cmd', ['/c', 'start', '""', url], { windowsVerbatimArguments: true }];
  return ['xdg-open', [url], {}];
}

/** Asks the port: a server bound to only 127.0.0.1 or ::1 doesn't stop a listen on every address. */
export function answers(port) {
  const tryHost = (host) =>
    new Promise((done) => {
      const socket = connect({ host, port });
      const end = (yes) => {
        socket.destroy();
        done(yes);
      };
      socket.setTimeout(500, () => end(false));
      socket.once('connect', () => end(true));
      socket.once('error', () => end(false));
    });
  return Promise.all([tryHost('127.0.0.1'), tryHost('::1')]).then(([v4, v6]) => v4 || v6);
}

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
      if (error.code === 'EADDRINUSE') reject(Object.assign(new Error(`port ${port} is in use: another server is running there. Stop it, or pick another port with --port <n>`), { code: 'EADDRINUSE' }));
      else if (error.code === 'EACCES') reject(new Error(`port ${port} cannot be used without special rights: pick one from 1024 up with --port <n>`));
      else reject(error);
    });
    server.listen(port, () => ready(server));
  });
}

export async function serveFree({ root, redirects = [], from = 4400, tries = 30 }) {
  for (let port = from; port < from + tries; port += 1) {
    if (await answers(port)) continue;
    try {
      return await serve({ root, port, redirects });
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
    }
  }
  throw new Error(`ports ${from} to ${from + tries - 1} are all in use: pick one with --port <n>`);
}

/**
 * A port nothing answers on, for a run to give the step that serves its build. Picked at random from 4430 to 4999,
 * above the ports `serve` takes for the person, so runs at once rarely pick the same one.
 */
export async function freePort({ from = 4430, to = 4999, pick = Math.random } = {}) {
  const span = to - from + 1;
  const first = Math.floor(pick() * span);
  for (let step = 0; step < span; step += 1) {
    const port = from + ((first + step) % span);
    if (await answers(port)) continue;
    const free = await new Promise((done) => {
      const probe = createServer();
      probe.once('error', () => done(false));
      probe.listen(port, () => probe.close(() => done(true)));
    });
    if (free) return port;
  }
  throw new Error(`ports ${from} to ${to} are all in use`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log(HELP);
    process.exit(0);
  }
  if (process.argv.includes('--free')) {
    console.log(await freePort());
    process.exit(0);
  }
  const value = (name, fallback) => {
    const at = process.argv.indexOf(`--${name}`);
    return at === -1 ? fallback : process.argv[at + 1];
  };
  const root = resolve(PROJECT, value('root', 'out'));
  const chosen = process.argv.includes('--port');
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
  let server;
  try {
    server = chosen ? await serve({ root, port, redirects }) : await serveFree({ root, redirects });
  } catch (error) {
    console.error(`serve: ${error.message}`);
    process.exit(1);
  }
  const url = `http://localhost:${server.address().port}/`;
  console.log(`site: ${url}${redirects.length ? ` (${redirects.length} old addresses redirected)` : ''}`);
  console.log(`stop: ${process.platform === 'win32' ? `taskkill /pid ${process.pid} /f` : `kill ${process.pid}`}`);
  if (process.argv.includes('--open')) {
    // It listens already, so the page answers when the browser asks.
    const [command, args, options] = openCommand(url);
    const opener = spawn(command, args, { ...options, detached: true, stdio: 'ignore' });
    opener.once('error', () => console.log(`open ${url} in a browser: ${command} could not be run`));
    opener.unref();
  }
}
