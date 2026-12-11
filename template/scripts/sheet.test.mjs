import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readPage } from './capture/read.mjs';
import { capturedList, capturedPhotos, described, listOf, photosOf, toDraw } from './sheet.mjs';

test('a photo is listed once, with every alt it is shown with and every page it is on', () => {
  const photos = photosOf([
    { path: '/', html: '<img src="/images/a.webp" alt="A fence"><img src="/_next/x.png" alt=""><img src="/icon.svg" alt=""><div inert><img src="/images/copy.webp" alt="A copy"></div>' },
    { path: '/gallery/', html: '<img src="/images/a.webp?v=2" alt="A grey fence"><img src="/images/b.jpg" alt="">' },
  ]);
  assert.deepEqual(photos.map((photo) => photo.src), ['/images/a.webp', '/images/b.jpg']);
  assert.deepEqual([...photos[0].alts], ['A fence', 'A grey fence']);
  assert.deepEqual([...photos[0].pages], ['/', '/gallery/']);
  assert.equal(listOf(photos), '1. /images/a.webp\n    alt: "A fence"\n    alt: "A grey fence"\n    pages: / /gallery/\n2. /images/b.jpg\n    alt: (none: decoration)\n    pages: /gallery/');
});

test("each page's opening photo is marked: the first large photo before its second heading, a slider's first slide", () => {
  const images = {
    a: { file: 'logo.webp', width: 1200, height: 400 }, b: { file: 'slide-1.webp', width: 1920, height: 1080 },
    c: { file: 'slide-2.webp', width: 1920, height: 1080 }, d: { file: 'tile.webp', width: 600, height: 400 },
    e: { file: 'late.webp', width: 1600, height: 900 }, f: { file: 'van-1024x576.webp', width: 1024, height: 576 },
    g: { file: 'van.webp', width: 2048, height: 1152 },
  };
  const img = (file, extra = {}) => ({ role: 'img', region: 'main', file, ...extra });
  const h = (role) => ({ role, region: 'main', text: 'A heading' });
  const pages = [
    { url: 'https://x.test/', pieces: [img('logo.webp', { region: 'header' }), img('tile.webp'), img('slide-1.webp', { region: 'header' }), h('h1'), img('slide-2.webp', { region: 'header' })] },
    { url: 'https://x.test/about/', pieces: [h('h1'), h('h2'), img('late.webp')] },
    // A page shows a smaller size of a large picture: the picture opens it.
    { url: 'https://x.test/van/', pieces: [img('van-1024x576.webp')] },
  ];
  const photos = capturedPhotos(images, pages, { logo: 'logo.webp' });
  const opens = Object.fromEntries(photos.filter((photo) => photo.opens.size).map((photo) => [photo.file, [...photo.opens]]));
  assert.deepEqual(opens, { 'slide-1.webp': ['https://x.test/'], 'van.webp': ['https://x.test/van/'] });
  assert.match(capturedList(photos.filter((photo) => photo.file === 'slide-1.webp'), [], [], 3), /\| opens: \/$/);
});

test("list.txt names every page a photo is on, however many: none is cut off", () => {
  const paths = Array.from({ length: 20 }, (_, at) => `/job-${at + 1}/`);
  const photo = { file: 'fence.webp', width: 1200, height: 800, pages: new Set(paths.map((p) => `https://x.test${p}`)), alts: new Set(), opens: new Set() };
  const line = capturedList([photo], [], [], 60);
  assert.equal(line, `1. fence.webp | 1200x800 | on: ${paths.join(' ')}`);
  assert.match(capturedList([photo], [], [], 22), /on: every page \(20 of 22\)/, 'one on most pages says so');
});

test('a full build after a preview draws only the images photos.txt does not describe yet', () => {
  const known = described('# kept as the preview wrote it\nvan.webp | 2048x1152 | photo | hero | the van | on: / | opens: /\nteam.webp | 900x600 | photo | body | the team | on: /about/\n');
  assert.deepEqual([...known], ['van.webp', 'team.webp']);
  const photo = (file, extra = {}) => ({ file, width: 1200, height: 800, pages: new Set(['https://x.test/']), alts: new Set(), ...extra });
  const all = [photo('van-2.webp', { copies: ['van.webp'] }), photo('team.webp'), photo('new.webp'), photo('icon.webp', { width: 40, height: 40 }), photo('loose.webp', { pages: new Set() })];
  const { small, skipped, done, drawn } = toDraw(all, { placed: true, known });
  assert.deepEqual([small, skipped, done, drawn].map((list) => list.map((entry) => entry.file)), [['icon.webp'], ['loose.webp'], ['van-2.webp', 'team.webp'], ['new.webp']]);
  assert.match(capturedList(drawn, [], [], 1, done.length), /Not drawn: 2 already described \(--except\)\.$/);
});

test('every size of a picture is one picture: Duda and GoDaddy, Webflow, a query, a CDN copy', () => {
  const images = {
    'https://irp.cdn-website.com//ab12/dms3rep/multi/opt/Salon-335w.jpg': { file: 'salon-335w.webp', width: 340, height: 255 },
    'https://lirp.cdn-website.com/ab12/dms3rep/multi/opt/Salon-1920w.jpg': { file: 'salon-1920w.webp', width: 1920, height: 1440 },
    'https://irp-cdn.multiscreensite.com/ab12/dms3rep/multi/Salon.jpg': { file: 'salon.webp', width: 800, height: 600 },
    'https://cdn.webflow.test/5f/63ab_team-p-500.jpeg': { file: '63ab-team-p-500.webp', width: 500, height: 333 },
    'https://cdn.webflow.test/5f/63ab_team.jpeg': { file: '63ab-team.webp', width: 2000, height: 1333 },
    'https://i0.wp.com/acme.test/up/care.jpg?fit=410%2C460&ssl=1': { file: 'care.webp', width: 410, height: 460 },
    'https://acme.test/up/care.jpg': { file: 'care-2.webp', width: 1200, height: 1346 },
    'https://acme.test/other/care.jpg': { file: 'care-3.webp', width: 900, height: 600 },
  };
  const img = (file) => ({ role: 'img', region: 'main', file });
  const pages = [{ url: 'https://acme.test/', pieces: [img('salon-335w.webp'), img('63ab-team-p-500.webp'), img('care.webp')] }, { url: 'https://acme.test/b/', pieces: [img('care-3.webp')] }];
  const photos = capturedPhotos(images, pages);
  assert.deepEqual(photos.map((photo) => [photo.file, photo.copies ?? []]), [
    ['salon-1920w.webp', ['salon-335w.webp', 'salon.webp']],
    ['63ab-team.webp', ['63ab-team-p-500.webp']],
    ['care-2.webp', ['care.webp']],
    ['care-3.webp', []],
  ], 'the same name in another folder is another picture');
  assert.deepEqual([...photos[0].pages], ['https://acme.test/']);
});

test("the logo is never a page's opening photo, at whatever size or transform a page shows it", () => {
  const media = 'https://static.wixstatic.com/media/ab12_cd~mv2.png';
  const images = { [media]: { file: 'ab12-cd-mv2.webp', width: 2048, height: 787 }, 'https://x.test/hero.jpg': { file: 'hero.webp', width: 1920, height: 900 } };
  const pages = [{ url: 'https://x.test/', pieces: [{ role: 'img', region: 'header', file: 'ab12-cd-mv2.webp' }, { role: 'img', region: 'main', file: 'hero.webp' }, { role: 'h1', region: 'main', text: 'Hi' }] }];
  const opens = (logo) => capturedPhotos(images, pages, { logo }).filter((photo) => photo.opens.size).map((photo) => photo.file);
  // logo.json names the logo by the address the page asked for: a transform of the media file.
  assert.deepEqual(opens({ file: null, src: `${media}/v1/fill/w_600,h_230,al_c,q_85/ab12_cd~mv2.png` }), ['hero.webp']);
  assert.deepEqual(opens({ file: 'ab12-cd-mv2.webp', src: null }), ['hero.webp']);
  assert.deepEqual(opens(null), ['ab12-cd-mv2.webp'], 'without the logo known, it would open the page');
});

test("a banner set in a page's <style> block opens that page", () => {
  const html = `<html><head><style>.et_pb_slider .et_pb_slide_0 { background-image: url(/up/smile.jpg) }</style></head><body>
    <header><a href="/"><img src="/up/logo.png" alt="Acme"></a></header><div class="et_pb_slider"><div class="et_pb_slide_0"><h1>Smiles</h1></div></div><h2>About</h2></body></html>`;
  const page = readPage(html, 'https://x.test/');
  const files = { 'https://x.test/up/smile.jpg': 'smile.webp', 'https://x.test/up/logo.png': 'logo.webp' };
  for (const piece of page.pieces) if (piece.role === 'img') piece.file = files[piece.src];
  const images = { 'https://x.test/up/smile.jpg': { file: 'smile.webp', width: 1920, height: 700 }, 'https://x.test/up/logo.png': { file: 'logo.webp', width: 400, height: 120 } };
  const photos = capturedPhotos(images, [{ url: 'https://x.test/', pieces: page.pieces }], { logo: 'logo.webp' });
  assert.deepEqual(photos.filter((photo) => photo.opens.size).map((photo) => photo.file), ['smile.webp']);
});
