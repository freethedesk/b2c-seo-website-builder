#!/usr/bin/env node
/**
 * Serves the built site (`out/`) at http://localhost:4400/, as a static host would: `/x/` is `/x/index.html`.
 * Build first (`npm run build`). `--port N` to change the port, `--root DIR` to serve another build.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.argv.includes('--help')) {
  console.log('usage: node scripts/serve.mjs [--port 4400] [--root out]   serves the build until stopped');
  process.exit(0);
}
const rootAt = process.argv.indexOf('--root');
/** The build to read: out/ by default. */
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)), rootAt === -1 ? 'out' : process.argv[rootAt + 1]);
const at = process.argv.indexOf('--port');
const PORT = at === -1 ? 4400 : Number(process.argv[at + 1]);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.txt': 'text/plain', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.ico': 'image/x-icon', '.xml': 'application/xml',
};

async function fileFor(urlPath) {
  let path = join(ROOT, normalize(decodeURIComponent(urlPath.split('?')[0])));
  // A `..` path that climbs out of out/ is refused.
  if (!path.startsWith(ROOT)) return null;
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

createServer(async (req, res) => {
  const path = await fileFor(req.url ?? '/');
  if (!path) {
    const notFound = join(ROOT, '404.html');
    res.writeHead(404, { 'Content-Type': TYPES['.html'], 'X-Robots-Tag': 'noindex' });
    res.end(await readFile(notFound).catch(() => 'Not found'));
    return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'X-Robots-Tag': 'noindex' });
  res.end(await readFile(path));
}).listen(PORT, () => console.log(`site: http://localhost:${PORT}/`));
