import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { freePort, openCommand, redirectFor, serve, serveFree } from './serve.mjs';

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));

const REDIRECTS = [
  { from: '/home', to: '/' },
  { from: '/new-page-1/', to: '/services/#landscaping' },
  { from: '/?quote=c', to: '/quotes/' },
  { from: '/book', to: 'https://bookings.example.com/example-plumbing' },
];

test('an old address matches with or without its last slash, and one with a query only that query', () => {
  assert.equal(redirectFor('/home', REDIRECTS), '/');
  assert.equal(redirectFor('/home/', REDIRECTS), '/');
  assert.equal(redirectFor('/new-page-1?utm_source=x', REDIRECTS), '/services/#landscaping');
  assert.equal(redirectFor('/?quote=c', REDIRECTS), '/quotes/');
  assert.equal(redirectFor('/', REDIRECTS), null);
  assert.equal(redirectFor('/?quote=d', REDIRECTS), null);
  assert.equal(redirectFor('/homes/', REDIRECTS), null);
});

test('the server redirects old addresses, serves pages and files, and says plainly when its port is busy', async () => {
  const root = mkdtempSync(join(tmpdir(), 'serve-'));
  for (const [path, body] of Object.entries({ 'index.html': '<h1>Home</h1>', 'services/index.html': '<h1>Services</h1>', 'old.html': '<h1>Old</h1>', '404.html': '<h1>Not here</h1>' })) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  const server = await serve({ root, port: 0, redirects: REDIRECTS });
  const { port } = server.address();
  try {
    const get = (path) => fetch(`http://localhost:${port}${path}`, { redirect: 'manual' });
    const moved = await get('/new-page-1/');
    assert.deepEqual([moved.status, moved.headers.get('location')], [301, '/services/#landscaping']);
    assert.equal((await get('/book')).headers.get('location'), 'https://bookings.example.com/example-plumbing');
    assert.equal(await (await get('/services/')).text(), '<h1>Services</h1>');
    assert.equal(await (await get('/old')).text(), '<h1>Old</h1>');
    const missing = await get('/nowhere/');
    assert.deepEqual([missing.status, await missing.text()], [404, '<h1>Not here</h1>']);
    await assert.rejects(serve({ root, port }), { message: `port ${port} is in use: another server is running there. Stop it, or pick another port with --port <n>` });
    const busy = await run(process.execPath, [join(here, 'serve.mjs'), '--root', root, '--port', String(port)]).catch((error) => error);
    assert.equal(busy.code, 1);
    assert.equal(busy.stderr, `serve: port ${port} is in use: another server is running there. Stop it, or pick another port with --port <n>\n`);
    const help = await run(process.execPath, [join(here, 'serve.mjs'), '--help'], { timeout: 5000 });
    assert.match(help.stdout, /^usage: node scripts\/serve.mjs/);
  } finally {
    server.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('the site opens in the default browser: open on macOS, start on Windows, xdg-open elsewhere', () => {
  const url = 'http://localhost:4400/';
  assert.deepEqual(openCommand(url, 'darwin'), ['open', [url], {}]);
  assert.deepEqual(openCommand(url, 'win32'), ['cmd', ['/c', 'start', '""', url], { windowsVerbatimArguments: true }]);
  assert.deepEqual(openCommand(url, 'linux'), ['xdg-open', [url], {}]);
});

test('with no port chosen it takes the next free one, past a server bound to 127.0.0.1 only, and says when all are taken', async () => {
  const root = mkdtempSync(join(tmpdir(), 'serve-'));
  writeFileSync(join(root, 'index.html'), '<h1>Home</h1>');
  // A server on 127.0.0.1 alone does not stop a listen on every address, so only asking the port finds it.
  const other = createServer((req, res) => res.end('other'));
  await new Promise((ready) => other.listen(0, '127.0.0.1', ready));
  const taken = other.address().port;
  let server;
  try {
    server = await serveFree({ root, from: taken, tries: 10 });
    const { port } = server.address();
    assert.ok(port > taken && port < taken + 10, `took ${port}`);
    assert.equal(await (await fetch(`http://localhost:${port}/`)).text(), '<h1>Home</h1>');
    await assert.rejects(serveFree({ root, from: taken, tries: 1 }), { message: `ports ${taken} to ${taken} are all in use: pick one with --port <n>` });
  } finally {
    server?.close();
    other.close();
    rmSync(root, { recursive: true, force: true });
  }
});

test('--free gives a port nothing uses, passing over one in use', async () => {
  const other = createServer();
  await new Promise((done) => other.listen(0, done));
  const taken = other.address().port;
  try {
    assert.equal(await freePort({ from: taken, to: taken + 5, pick: () => 0 }), taken + 1);
    await assert.rejects(freePort({ from: taken, to: taken }), { message: `ports ${taken} to ${taken} are all in use` });
    const { stdout } = await run('node', [join(here, 'serve.mjs'), '--free']);
    const port = Number(stdout.trim());
    assert.ok(port >= 4430 && port <= 4999, stdout);
  } finally {
    other.close();
  }
});
