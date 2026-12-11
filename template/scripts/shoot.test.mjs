import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import sharp from 'sharp';

import { chromePath } from './chrome.mjs';
import { addressOf, clicksOf, deviceFor, expand, parts, screenOnly, shotName } from './shoot.mjs';

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));

test('a width under 1024px is a phone unless a device is named; from 1024px a desktop', () => {
  assert.deepEqual(deviceFor({ width: 320 }), { name: 'phone', width: 320, height: 844, deviceScaleFactor: 2, mobile: true });
  assert.deepEqual(deviceFor({ width: 1280 }), { name: 'desktop', width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  assert.equal(deviceFor({ width: 800, device: 'desktop' }).mobile, false);
  assert.deepEqual(deviceFor({}), { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  assert.throws(() => deviceFor({ device: 'tablet' }), /--device takes phone or desktop/);
});

test('a shot with no file named is named by its page and its device or width, in .look/shots/', () => {
  assert.equal(shotName('http://localhost:4600/', 'phone', '/p'), '/p/.look/shots/home-phone.png');
  assert.equal(shotName('http://localhost:4600/services/hot-water/#prices', '1024', '/p'), '/p/.look/shots/services-hot-water-1024.png');
  assert.equal(shotName('https://example.com/perth/electrician.html', 'desktop', '/p'), '/p/.look/shots/perth-electrician-desktop.png');
  const jobs = expand({ url: 'http://localhost:4600/about/', width: '320,414,1280' }, '/p');
  assert.deepEqual(jobs.map((job) => [job.width, job.out]), [[320, '/p/.look/shots/about-320.png'], [414, '/p/.look/shots/about-414.png'], [1280, '/p/.look/shots/about-1280.png']]);
  assert.deepEqual(expand({ url: 'http://localhost:4600/', out: '/x/home.png', width: [320, 1024] }).map((job) => job.out), ['/x/home-320.png', '/x/home-1024.png'], 'a named file takes each width');
  assert.deepEqual(expand({ url: 'http://localhost:4600/', out: '/x/home.png', width: 320 }).map((job) => job.out), ['/x/home.png'], 'one width keeps the name');
  assert.deepEqual(expand({ url: 'http://localhost:4600/', device: 'phone' }, '/p').map((job) => job.out), ['/p/.look/shots/home-phone.png']);
  assert.throws(() => expand({ url: 'http://x/', width: '32O' }), /--width takes whole pixels/);
});

test('shoot draws a page at each width it is given', { skip: !chromePath(), timeout: 90_000 }, async () => {
  const server = createServer((_, res) => res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><meta name="viewport" content="width=device-width"><h1>Example Plumbing</h1>'));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const dir = mkdtempSync(join(tmpdir(), 'shoot-'));
  try {
    const url = `http://127.0.0.1:${server.address().port}/`;
    const { stdout } = await run(process.execPath, [join(here, 'shoot.mjs'), '--url', url, '--out', join(dir, 'home.png'), '--width', '320,1280', '--viewport']);
    assert.match(stdout, /shot: phone 320px/);
    assert.match(stdout, /shot: desktop 1280px/);
    assert.equal((await sharp(join(dir, 'home-320.png')).metadata()).width, 640, 'a phone is drawn at 2x');
    assert.equal((await sharp(join(dir, 'home-1280.png')).metadata()).width, 1280);
    assert.ok(!existsSync(join(dir, 'home.png')));
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a site path is shot at the build served on --port; a full address as it is', () => {
  assert.equal(addressOf('/services/hot-water/', '4600'), 'http://localhost:4600/services/hot-water/');
  assert.equal(addressOf('/', 4600), 'http://localhost:4600/');
  assert.equal(addressOf('https://www.example.com/about/', '4600'), 'https://www.example.com/about/');
  assert.equal(addressOf('http://localhost:4600/about/'), 'http://localhost:4600/about/');
  assert.throws(() => addressOf('/about/'), /add --port <n>/);
  assert.throws(() => addressOf('/about/', 'abc'), /--port takes the port/);
  assert.deepEqual(expand({ url: addressOf('/about/', '4600'), device: 'phone' }, '/p').map((job) => job.out), ['/p/.look/shots/about-phone.png']);
});

test('a click is a CSS selector or a named one, alone or in a list; the phone menu shoots the screen', () => {
  assert.deepEqual(clicksOf({}), []);
  assert.deepEqual(clicksOf({ click: '#faq summary' }), [{ selector: '#faq summary' }]);
  assert.deepEqual(clicksOf({ click: ['menu', '.more'] }), [
    { name: 'menu', selector: 'summary[aria-label="Navigation menu"]', opens: 'nav[aria-label="Mobile navigation"]' },
    { selector: '.more' },
  ]);
  assert.throws(() => clicksOf({ click: [''] }), /--click takes a CSS selector or menu/);
  assert.equal(screenOnly({ click: 'menu' }), true, 'the open menu is a screen, not a page');
  assert.equal(screenOnly({ click: 'menu', selector: 'header' }), false);
  assert.equal(screenOnly({ click: '#faq summary' }), false);
  assert.equal(screenOnly({ viewport: true }), true);
});

test("a clip taller than Chrome draws at once is cut into parts it can draw, top to bottom", () => {
  assert.deepEqual(parts({ x: 0, y: 0, width: 390, height: 7000, scale: 1 }, 2), [{ x: 0, y: 0, width: 390, height: 7000, scale: 1 }]);
  const phone = parts({ x: 0, y: 0, width: 390, height: 20904, scale: 1 }, 2);
  assert.deepEqual(phone.map((part) => [part.y, part.height]), [[0, 8000], [8000, 8000], [16000, 4904]]);
  assert.deepEqual(parts({ x: 0, y: 100, width: 1440, height: 20000, scale: 1 }, 1).map((part) => [part.y, part.height]), [[100, 16000], [16100, 4000]]);
  assert.deepEqual(parts({ x: 0, y: 0, width: 300, height: 9000, scale: 2 }, 2).map((part) => part.height), [4000, 4000, 1000], 'a shot at twice the size is cut finer');
});

test('a tall phone page is shot whole at full size, and a click opens the phone menu first', { skip: !chromePath(), timeout: 120_000 }, async () => {
  const pages = {
    '/tall/': '<div style="height:4500px;background:rgb(255,0,0)"></div><div style="height:4500px;background:rgb(0,0,255)"></div>',
    '/menu/': '<style>@media (min-width: 1024px) { details { display: none } }</style><details><summary aria-label="Navigation menu">Menu</summary><nav aria-label="Mobile navigation" style="position:fixed;inset:0;background:rgb(0,128,0)">Home</nav></details><div style="height:3000px"></div>',
  };
  const server = createServer((req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(`<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0}</style>${pages[req.url] ?? ''}`));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const dir = mkdtempSync(join(tmpdir(), 'shoot-'));
  try {
    const url = `http://127.0.0.1:${server.address().port}`;
    const jobs = [
      { url: `${url}/tall/`, device: 'phone', out: join(dir, 'tall.png') },
      { url: `${url}/menu/`, device: 'phone', click: 'menu', out: join(dir, 'menu.png') },
      { url: `${url}/menu/`, width: 1280, click: 'menu', out: join(dir, 'wide.png') },
    ];
    writeFileSync(join(dir, 'jobs.json'), JSON.stringify(jobs));
    const failed = await run(process.execPath, [join(here, 'shoot.mjs'), '--list', join(dir, 'jobs.json')]).catch((error) => error);
    assert.match(failed.stdout, /tall\.png \(9000px tall, drawn in 2 parts\)/);
    assert.match(failed.stderr, /the menu button is not shown at 1280px/, 'no phone menu on a desktop');
    const pixel = async (file, left, top) => [...(await sharp(file).extract({ left, top, width: 1, height: 1 }).removeAlpha().raw().toBuffer())];
    const tall = await sharp(join(dir, 'tall.png')).metadata();
    assert.deepEqual([tall.width, tall.height], [780, 18000], 'the whole page, at 2x');
    assert.deepEqual(await pixel(join(dir, 'tall.png'), 10, 17900), [0, 0, 255], 'the foot of the page, not its top again');
    const menu = await sharp(join(dir, 'menu.png')).metadata();
    assert.deepEqual([menu.width, menu.height], [780, 1688], 'the screen only');
    assert.deepEqual(await pixel(join(dir, 'menu.png'), 390, 1000), [0, 128, 0], 'the menu is open');
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
