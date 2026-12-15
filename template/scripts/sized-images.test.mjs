import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { createJiti } from 'jiti';
import sharp from 'sharp';

import { SERVED_MAX, drawnPictures, servedProblems } from './check-photos.mjs';
import { PLAIN_WIDTH, capWidths, sizeImages, sizedPath, sourceName } from './sized-images.mjs';

const jiti = createJiti(import.meta.url);
const { sizedImage } = await jiti.import('../src/lib/image-loader.ts');

const photo = (width, height, format) => sharp({ create: { width, height, channels: 3, background: '#3a7' } })[format]().toBuffer();
const widthOf = async (file) => (await sharp(file).metadata()).width;

test("the loader names a WebP copy at the width asked for a picture of the site's own, and leaves the rest", () => {
  assert.equal(sizedImage('/images/van.webp', 828), '/images/sized/828/van.webp');
  assert.equal(sizedImage('/images/team/van.JPG', 640), '/images/sized/640/team/van.JPG.webp');
  assert.equal(sizedImage('/images/van.png?v=2', 64), '/images/sized/64/van.png.webp');
  assert.equal(sizedImage('/images/logo.svg', 256), '/images/logo.svg');
  assert.equal(sizedImage('/og/home.jpg', 640), '/og/home.jpg');
  assert.equal(sizedImage('https://cdn.example.com/images/van.jpg', 640), 'https://cdn.example.com/images/van.jpg');
  assert.equal(sizedImage('/images/sized/640/van.webp', 828), '/images/sized/640/van.webp');
  assert.equal(sourceName('van.webp'), 'van.webp');
  assert.equal(sourceName('van.jpg.webp'), 'van.jpg');
  assert.equal(sizedPath('van.jpg', 1600), '/images/sized/1600/van.jpg.webp');
});

test('the loader names a picture narrower than the width asked at its own width, so no copy is wider than it', () => {
  const widths = { 'van.jpg': 900, 'team/my van.png': 500 };
  assert.equal(sizedImage('/images/van.jpg', 828, widths), '/images/sized/828/van.jpg.webp');
  assert.equal(sizedImage('/images/van.jpg', 1080, widths), '/images/sized/900/van.jpg.webp');
  assert.equal(sizedImage('/images/van.jpg', 1920, widths), '/images/sized/900/van.jpg.webp');
  assert.equal(sizedImage('/images/team/my%20van.png', 640, widths), '/images/sized/500/team/my%20van.png.webp');
  assert.equal(sizedImage('/images/hero.jpg', 1920, widths), '/images/sized/1920/hero.jpg.webp');
});

test('a srcset stops at its picture\'s own width, listing that copy once', () => {
  const widthOf = (name) => ({ 'van.jpg': 900, 'small.webp': 300 })[sourceName(name)];
  assert.equal(
    capWidths('<img srcSet="/images/sized/640/van.jpg.webp 640w, /images/sized/1080/van.jpg.webp 1080w, /images/sized/1920/van.jpg.webp 1920w" src="/images/sized/1920/van.jpg.webp"/>', widthOf),
    '<img srcSet="/images/sized/640/van.jpg.webp 640w, /images/sized/900/van.jpg.webp 900w" src="/images/sized/900/van.jpg.webp"/>',
  );
  // As the loader writes it: one copy at its own width, listed once.
  assert.equal(
    capWidths('<link rel="preload" imageSrcSet="/images/sized/256/small.webp 256w, /images/sized/300/small.webp 384w, /images/sized/300/small.webp 640w"/>', widthOf),
    '<link rel="preload" imageSrcSet="/images/sized/256/small.webp 256w, /images/sized/300/small.webp 300w"/>',
  );
  assert.equal(capWidths('<img srcset="/images/sized/300/small.webp 1x, /images/sized/300/small.webp 2x"/>', widthOf), '<img srcset="/images/sized/300/small.webp 1x"/>');
  const wide = '<img srcset="/images/sized/640/hero.webp 640w, /images/sized/1920/hero.webp 1920w"/>';
  assert.equal(capWidths(wide, () => 2400), wide);
});

test('the build serves every picture as WebP no wider than asked, points other mentions at theirs, and drops originals no page names', async () => {
  const root = mkdtempSync(join(tmpdir(), 'sized-'));
  const cacheDir = `${root}-cache`;
  mkdirSync(join(root, 'images'), { recursive: true });
  mkdirSync(join(root, '_next/static/css'), { recursive: true });
  writeFileSync(join(root, 'images/hero.webp'), await photo(2400, 1600, 'webp'));
  writeFileSync(join(root, 'images/van.jpg'), await photo(1024, 680, 'jpeg'));
  writeFileSync(join(root, 'images/wide.png'), await photo(2000, 400, 'png'));
  writeFileSync(join(root, 'images/small.webp'), await photo(300, 200, 'webp'));
  writeFileSync(join(root, 'images/icon.png'), await photo(180, 180, 'png'));
  writeFileSync(join(root, 'images/unused.jpg'), await photo(500, 500, 'jpeg'));
  writeFileSync(join(root, 'images/mark.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>');
  writeFileSync(join(root, 'sitemap.xml'), '<urlset><url><loc>https://www.plumber.example/</loc></url></urlset>');
  writeFileSync(
    join(root, 'index.html'),
    [
      '<link rel="icon" href="/images/icon.png"/><meta property="og:image" content="https://www.plumber.example/images/van.jpg"/>',
      '<link rel="preload" as="image" imageSrcSet="/images/sized/640/hero.webp 640w, /images/sized/1920/hero.webp 1920w" fetchPriority="high"/>',
      '<img srcset="/images/sized/640/hero.webp 640w, /images/sized/1920/hero.webp 1920w" src="/images/sized/1920/hero.webp"/>',
      '<img srcset="/images/sized/640/small.webp 640w" src="/images/sized/640/small.webp"/>',
      '<img src="/images/van.jpg"/><img src="/images/small.webp"/><img src="/images/mark.svg"/>',
      '<script>self.__next_f.push([1,"5:T1c,<img src=\\"/images/van.jpg\\"/>"])</script>',
      '<script type="application/ld+json">{"image":"https://www.plumber.example/images/van.jpg","logo":"https://elsewhere.example/images/van.jpg"}</script>',
    ].join(''),
  );
  writeFileSync(join(root, '_next/static/css/site.css'), '.hero{background:url(/images/wide.png)}');

  const done = await sizeImages(root, { cacheDir });
  assert.deepEqual(done.missing, []);
  assert.equal(await widthOf(join(root, 'images/sized/640/hero.webp')), 640);
  assert.equal(await widthOf(join(root, 'images/sized/1920/hero.webp')), 1920);
  // Never wider than the picture: asked for 640, a 300px picture is named and served at 300.
  assert.equal(await widthOf(join(root, 'images/sized/300/small.webp')), 300);
  assert.ok(!existsSync(join(root, 'images/sized/640/small.webp')));
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  assert.match(html, /<img srcset="\/images\/sized\/300\/small\.webp 300w" src="\/images\/sized\/300\/small\.webp"\/>/);
  // A JPEG in a page's text, and the schema's own-site address, point at the WebP; another site's address, the icon
  // and the share tag stay.
  assert.match(html, /<img src="\/images\/sized\/1024\/van\.jpg\.webp"\/>/);
  assert.match(html, /"image":"https:\/\/www\.plumber\.example\/images\/sized\/1024\/van\.jpg\.webp"/);
  assert.match(html, /"logo":"https:\/\/elsewhere\.example\/images\/van\.jpg"/);
  assert.match(html, /<link rel="icon" href="\/images\/icon\.png"\/>/);
  assert.match(html, /content="https:\/\/www\.plumber\.example\/images\/van\.jpg"/);
  assert.match(html, /<img src="\/images\/small\.webp"\/>/);
  // Next's page data counts its text's length: an address in it is left as it is.
  assert.match(html, /T1c,<img src=\\"\/images\/van\.jpg\\"\/>/);
  assert.equal(await widthOf(join(root, 'images/sized/1024/van.jpg.webp')), 1024);
  assert.equal((await sharp(join(root, 'images/sized/1024/van.jpg.webp')).metadata()).format, 'webp');
  assert.equal(readFileSync(join(root, '_next/static/css/site.css'), 'utf8'), '.hero{background:url(/images/sized/1600/wide.png.webp)}');
  assert.equal(await widthOf(join(root, 'images/sized/1600/wide.png.webp')), PLAIN_WIDTH);
  // The originals stay only where something still names them: the share tag's JPEG, the icon.
  assert.deepEqual(done.dropped.sort(), ['hero.webp', 'unused.jpg', 'wide.png']);
  assert.ok(existsSync(join(root, 'images/van.jpg')) && existsSync(join(root, 'images/icon.png')) && existsSync(join(root, 'images/mark.svg')));

  // A second build makes nothing again.
  rmSync(join(root, 'images/sized'), { recursive: true });
  writeFileSync(join(root, 'images/hero.webp'), await photo(2400, 1600, 'webp'));
  const again = await sizeImages(root, { cacheDir });
  assert.equal(again.made, 0);
  assert.ok(again.cached >= 1);

  // And the check passes what the build serves.
  const pages = [{ path: '/', html: readFileSync(join(root, 'index.html'), 'utf8') }];
  assert.deepEqual(await servedProblems(pages, (src) => widthOf(join(root, src)).catch(() => null)), []);
  rmSync(root, { recursive: true, force: true });
  rmSync(cacheDir, { recursive: true, force: true });
});

test('a sized address whose picture is missing is reported, not made', async () => {
  const root = mkdtempSync(join(tmpdir(), 'sized-'));
  mkdirSync(join(root, 'images'));
  writeFileSync(join(root, 'index.html'), '<img src="/images/sized/640/gone.webp"/>');
  const done = await sizeImages(root);
  assert.deepEqual(done.missing, ['/images/sized/640/gone.webp']);
  assert.deepEqual(readdirSync(join(root, 'images')), []);
  rmSync(root, { recursive: true, force: true });
});

test("the photos check fails a drawn picture of the site's own that is not WebP, too wide, or wider than its srcset says", async () => {
  const widths = { '/images/a.webp': 800, '/images/big.webp': 2400, '/images/sized/640/c.webp': 1200, '/images/sized/828/d.webp': 828 };
  const html = [
    '<link rel="preload" as="image" href="/images/hero.jpg"/>',
    '<img src="/images/a.webp"/><img src="/images/b.png"/><img src="/images/big.webp"/><img src="/images/logo.svg"/>',
    '<img srcset="/images/sized/640/c.webp 640w, /images/sized/828/d.webp 828w"/>',
    '<div style="background-image:url(\'/images/band.jpeg\')"></div><img src="https://cdn.example.com/x.jpg"/>',
    '<link rel="icon" href="/favicon.png"/>',
  ].join('');
  assert.equal(drawnPictures(html).length, 9);
  const problems = await servedProblems([{ path: '/', html }], async (src) => widths[src] ?? null);
  assert.deepEqual(problems.map((p) => `${p.url} ${p.why}`), [
    '/images/b.png is not WebP (src)',
    '/images/big.webp is 2400px wide, more than any screen draws it (1920px at most)',
    '/images/sized/640/c.webp is 1200px wide but its srcset says 640w',
    '/images/hero.jpg is not WebP (preload)',
    '/images/band.jpeg is not WebP (style)',
  ]);
  assert.equal(SERVED_MAX, 1920);
});
