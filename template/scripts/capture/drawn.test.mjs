/* The capture's reading of what pages draw, in a hidden Chrome, against a small site served from this machine whose
   notice, form, map and chat button exist only once its scripts run, and whose banner is set by its stylesheet. */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import sharp from 'sharp';

import { chromePath } from '../chrome.mjs';

const run = promisify(execFile);
const scripts = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = mkdtempSync(join(tmpdir(), 'drawn-test-'));
const noChrome = chromePath() ? false : 'Chrome is not installed';
let server;
let origin;

const CSS = `.top { position: relative } .header-ground { position: absolute; inset: 0; background: #12304a }
  header { position: relative; color: #ffffff } header a { color: #ffffff } footer { background: #1d1d1d; color: #eeeeee }
  button[type="submit"] { text-transform: uppercase } .trap { position: absolute; left: -5000px }
  .hero { height: 480px; background-image: url(/img/hero.jpg); background-size: cover }
  a.button { background: #e8a33d; color: #111111; padding: 8px 16px } main a { color: #0a7f6f }
  .chat { position: fixed; right: 16px; bottom: 16px; width: 56px; height: 56px; border-radius: 28px }`;
// What the builder's script draws: the site's notice and chat button on every page, the form and the map where the
// page holds their data.
const DRAW = `
  document.querySelector('.announcement-bar-dropzone').innerHTML = '<div class="announcement-bar"><p>Closed 24 to 27 December.</p><button>Close</button></div>';
  const chat = document.createElement('button'); chat.className = 'chat'; chat.setAttribute('aria-label', 'Open chat'); document.body.append(chat);
  const form = document.querySelector('.form-block');
  if (form) form.innerHTML = '<form><div class="form-item"><label for="f-name">Name <span class="required">*</span></label><input id="f-name" name="fname"></div>' +
    '<div class="form-item"><div class="title">Phone</div><input type="tel" name="phone"></div>' +
    '<fieldset><legend>Job</legend><label><input type="radio" name="job" value="a"> Lawns</label><label><input type="radio" name="job" value="b"> Trees</label></fieldset>' +
    '<input name="hp_field" style="display:none"><div class="trap"><label for="f-co">Company</label><input id="f-co" name="company"></div>' +
    '<textarea name="message" placeholder="Message" required></textarea><button type="submit">Send</button></form>';
  const map = document.querySelector('.map-block > div');
  if (map) map.innerHTML = '<div class="gm-style" style="height:300px"></div>';`;
const layout = (title, body) => `<!doctype html><html><head><title>${title}</title><link rel="stylesheet" href="/site.css"></head><body>
<div class="announcement-bar-dropzone"></div>
<div class="top"><div class="header-ground"></div><header><a href="/"><img src="/img/logo.png" alt="Acme Gardens" width="240" height="80"></a><nav><a href="/about/">About</a><a href="/services/">Services</a><a href="/contact/">Contact</a></nav></header></div>
<main>${body}</main><footer><p>Acme Gardens, Perth</p></footer><script>${DRAW}</script></body></html>`;
const words = (seed) => Array.from({ length: 40 }, (_, i) => `word${(seed * 7 + i * 13) % 300}`).join(' ');

before(async () => {
  const logo = await sharp({ create: { width: 240, height: 80, channels: 4, background: '#0b6b63' } }).png().toBuffer();
  const hero = await sharp({ create: { width: 1920, height: 800, channels: 3, background: '#557744' } }).jpeg().toBuffer();
  const pages = {
    '/': layout('Acme Gardens', `<section class="hero"><h1>Gardens in Perth</h1></section><p>${words(1)} <a href="/about/">our story</a></p><a class="button" href="/contact/">Get a quote</a><h2>Lawns</h2>`),
    '/about/': layout('About', `<h1>About us</h1><p>${words(2)}</p>`),
    '/services/': layout('Services', `<h1>Services</h1><p>${words(3)}</p><a class="button" href="/contact/">Book</a>`),
    '/contact/': layout('Contact', `<h1>Contact</h1><div class="form-block"><script type="application/json">{"fields":"drawn by the builder"}</script></div>
      <div class="map-block"><div data-context='{"location":{"addressTitle":"Acme Gardens","addressLine1":"1 Test St","addressLine2":"Perth WA 6000","markerLat":-31.95,"markerLng":115.86}}'></div></div>`),
  };
  server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    const send = (type, body, status = 200) => res.writeHead(status, { 'content-type': type }).end(body);
    if (path === '/site.css') return send('text/css', CSS);
    if (path === '/img/logo.png') return send('image/png', logo);
    if (path === '/img/hero.jpg') return send('image/jpeg', hero);
    if (pages[path]) return send('text/html; charset=utf-8', pages[path]);
    return send('text/html', '<h1>Not found</h1>', 404);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server?.close();
  rmSync(out, { recursive: true, force: true });
});

const read = (file) => JSON.parse(readFileSync(join(out, file), 'utf8'));

test("each one-off page is read as Chrome draws it: notices, forms, maps, chat, banners and colours", { skip: noChrome, timeout: 120_000 }, async () => {
  const { stdout } = await run('node', [join(scripts, 'capture.mjs'), origin, '--out', out, '--pause', '0']);
  assert.match(stdout, /4 one-off pages read as Chrome draws them \([\d.]+s a page\)/);
  const drawn = read('drawn.json');
  assert.equal(Object.values(drawn.pages).filter((reading) => !reading.error).length, 4);

  // The notice the script draws is a line of every page, so it is written once, in the shared file.
  assert.match(readFileSync(join(out, 'shared.txt'), 'utf8'), /--- header ---\n\[notice\] Closed 24 to 27 December\.\n/);
  // The banner the stylesheet sets is the home page's picture, where its box sits: before the H1.
  const home = read('pages/home.json').pieces;
  const at = (test) => home.findIndex(test);
  assert.ok(at((piece) => piece.src?.endsWith('/img/hero.jpg') && piece.file === 'hero.webp') < at((piece) => piece.role === 'h1'));

  const colours = read('colours.json');
  assert.deepEqual([colours.header, colours.footer.ground, colours.buttons[0].ground, colours.links[0].colour], [{ ground: '#12304a', text: '#ffffff' }, '#1d1d1d', '#e8a33d', '#0a7f6f']);

  await run('node', [join(scripts, 'inventory.mjs'), '--capture', out]);
  const inventory = read('inventory.json');
  assert.deepEqual(inventory.forms.map((form) => [form.drawn, form.submit, form.pages]), [[true, 'Send', [`${origin}/contact/`]]]);
  assert.deepEqual(inventory.forms[0].fields.map((field) => [field.label, field.type, field.required]), [
    ['Name', 'text', true], ['Phone', 'tel', false], ['Job', 'radio', false], ['Message', 'textarea', true],
  ]);
  assert.deepEqual(inventory.maps.map((entry) => [entry.place, entry.pages]), [['Acme Gardens, 1 Test St, Perth WA 6000', [`${origin}/contact/`]]]);
  assert.deepEqual(inventory.addons.filter((entry) => entry.kind === 'chat').map((entry) => [entry.name, entry.label]), [['Chat button', 'Open chat']]);
});

test('a page Chrome cannot read stands as served', { skip: noChrome, timeout: 60_000 }, async () => {
  const { readDrawn } = await import('./drawn.mjs');
  const { allowHost } = await import('./net.mjs');
  allowHost('127.0.0.1');
  const { readings, error } = await readDrawn([`${origin}/`, 'http://10.0.0.1/'], { perPage: 15_000 });
  assert.equal(error, null);
  assert.equal(readings.get('http://10.0.0.1/').error, 'not a public web address');
  assert.ok(readings.get(`${origin}/`).forms !== undefined);
});
