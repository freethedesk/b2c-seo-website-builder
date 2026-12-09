// The stock-photo search on Openverse: what is asked, what is kept, where a larger file is found, and the record kept.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import sharp from 'sharp';

import { candidatesFrom, commonsQuery, listLine, sameShape, saveStock, searchUrl, usable, useFor, withLine } from './stock.mjs';

test('a search asks for CC0 and the public domain mark only, from the sources with modern photos unless told otherwise', () => {
  const url = new URL(searchUrl('hot water system'));
  assert.equal(url.searchParams.get('q'), 'hot water system');
  assert.equal(url.searchParams.get('license'), 'cc0,pdm');
  assert.equal(url.searchParams.get('source'), 'stocksnap,rawpixel,wikimedia');
  assert.equal(new URL(searchUrl('x', { allSources: true })).searchParams.get('source'), null);
});

test('a result is kept only with a licence taken, and not when it is known to be small', () => {
  const results = [
    { id: 'a', license: 'cc0', width: 4000, height: 3000 },
    { id: 'b', license: 'by', width: 4000, height: 3000 },
    { id: 'c', license: 'pdm', width: 400, height: 300 },
    { id: 'd', license: 'pdm', width: null, height: null },
  ];
  assert.deepEqual(usable(results).map((result) => result.id), ['a', 'd']);
  assert.equal(
    listLine(1, { id: 'a', source: 'stocksnap', license: 'cc0', width: 4000, height: 3000, title: ' Pipes ', creator: 'Jo', foreign_landing_url: 'https://stocksnap.io/photo/pipes-X1' }),
    '1. a | stocksnap | 4000x3000 at the source | CC0 1.0 | "Pipes" | by Jo | https://stocksnap.io/photo/pipes-X1',
  );
});

test("a Commons photo's original is asked of the Commons API, by its page id or its file name", () => {
  const byId = new URL(commonsQuery('https://commons.wikimedia.org/w/index.php?curid=144074456'));
  assert.equal(byId.searchParams.get('pageids'), '144074456');
  assert.equal(byId.searchParams.get('iiurlwidth'), '2400');
  assert.equal(new URL(commonsQuery('https://commons.wikimedia.org/wiki/File:Copper%20pipes.jpg')).searchParams.get('titles'), 'File:Copper pipes.jpg');
  assert.equal(commonsQuery('https://stocksnap.io/photo/pipes-X1'), null);
});

test("a photo's own page offers its share image, its download links and its widest image as larger files", () => {
  const html = `<html><head><meta property="og:image" content="https://cdn.example/pipes-960.jpg"></head><body>
    <a href="/photo/download/X1">Free download</a><a href="/about/">About</a><a href="https://cdn.example/pipes-full.jpg">Full size</a>
    <img srcset="https://cdn.example/pipes-480.jpg 480w, https://cdn.example/pipes-2400.jpg 2400w, https://cdn.example/pipes-960.jpg 960w"></body></html>`;
  assert.deepEqual(candidatesFrom(html, 'https://stocksnap.example/photo/pipes-X1'), [
    'https://cdn.example/pipes-960.jpg',
    'https://stocksnap.example/photo/download/X1',
    'https://cdn.example/pipes-full.jpg',
    'https://cdn.example/pipes-2400.jpg',
  ]);
  assert.ok(sameShape({ width: 4000, height: 3000 }, { width: 960, height: 721 }));
  assert.ok(!sameShape({ width: 4000, height: 3000 }, { width: 960, height: 960 }));
});

test('a stock photo is graded by its real width and recorded with its source, creator and licence', async () => {
  const project = mkdtempSync(join(tmpdir(), 'stock-'));
  writeFileSync(join(project, 'photos.txt'), 'van.webp | 1600x1200 | photo | hero | A white van | on: / | opens: /\nold.webp | x\n');
  const bytes = await sharp({ create: { width: 1000, height: 750, channels: 3, background: '#557799' } }).jpeg().toBuffer();
  const record = { id: '9437c7ee-e525', title: 'Copper pipes | fittings', license: 'cc0', creator: 'Jo', foreign_landing_url: 'https://stocksnap.io/photo/pipes-X1' };
  const line = await saveStock(project, record, bytes, 'Copper pipes | on a bench');
  assert.equal(line, 'stock-copper-pipes-fittings-9437c7.webp | 1000x750 | stock | body | Copper pipes, on a bench | source: https://stocksnap.io/photo/pipes-X1 | by: Jo | licence: CC0 1.0');
  assert.equal(readFileSync(join(project, 'photos.txt'), 'utf8'), `van.webp | 1600x1200 | photo | hero | A white van | on: / | opens: /\nold.webp | x\n${line}\n`);
  const images = JSON.parse(readFileSync(join(project, 'capture/images.json'), 'utf8'));
  assert.deepEqual(images['https://stocksnap.io/photo/pipes-X1'].stock, { page: 'https://stocksnap.io/photo/pipes-X1', creator: 'Jo', licence: 'CC0 1.0' });
  // Saved again, its line is replaced, not repeated.
  await saveStock(project, record, bytes, 'Copper pipes');
  assert.equal(readFileSync(join(project, 'photos.txt'), 'utf8').match(/stock-copper/g).length, 1);
  assert.deepEqual([useFor(2400), useFor(1000), useFor(500)], ['hero', 'body', 'small']);
  assert.equal(withLine('', 'a.webp | x'), 'a.webp | x\n');
});
