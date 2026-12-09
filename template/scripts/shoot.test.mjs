// The screenshot script's widths and file names, and a real shot at two widths in headless Chrome.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import sharp from 'sharp';

import { chromePath } from './chrome.mjs';
import { deviceFor, expand, shotName } from './shoot.mjs';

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
