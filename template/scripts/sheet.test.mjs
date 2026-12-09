import assert from 'node:assert/strict';
import { test } from 'node:test';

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
    // The logo and a small tile come first; the slider's first slide opens the page.
    { url: 'https://x.test/', pieces: [img('logo.webp', { region: 'header' }), img('tile.webp'), img('slide-1.webp', { region: 'header' }), h('h1'), img('slide-2.webp', { region: 'header' })] },
    // A large photo after the second heading is a section's, not the page's opening.
    { url: 'https://x.test/about/', pieces: [h('h1'), h('h2'), img('late.webp')] },
    // A page shows a smaller size of a large picture: the picture opens it.
    { url: 'https://x.test/van/', pieces: [img('van-1024x576.webp')] },
  ];
  const photos = capturedPhotos(images, pages, { logo: 'logo.webp' });
  const opens = Object.fromEntries(photos.filter((photo) => photo.opens.size).map((photo) => [photo.file, [...photo.opens]]));
  assert.deepEqual(opens, { 'slide-1.webp': ['https://x.test/'], 'van.webp': ['https://x.test/van/'] });
  assert.match(capturedList(photos.filter((photo) => photo.file === 'slide-1.webp'), [], [], 3), /\| opens: \/$/);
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
