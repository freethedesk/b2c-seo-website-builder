// The business's own logo and photos, brought into the capture from a folder, and the logo checked.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import sharp from 'sharp';

import { bringIn, imagesIn, logoProblems, pickLogo } from './own-files.mjs';

const png = (width, height, background) => sharp({ create: { width, height, channels: 4, background } }).png().toBuffer();

test('a logo is checked: an SVG, or a PNG 1000px wide on a transparent background, and anything less is said exactly', () => {
  assert.deepEqual(logoProblems({ format: 'svg' }), []);
  assert.deepEqual(logoProblems({ format: 'png', width: 1200, transparent: true }), []);
  assert.deepEqual(logoProblems({ format: 'png', width: 640, transparent: false, ownGround: '#ffffff' }), [
    'it is 640px wide: a PNG logo needs to be at least 1000px wide to stay sharp',
    'its background is not transparent (it sits on a solid #ffffff box): the logo shows as a box on any other colour',
  ]);
  assert.match(logoProblems({ format: 'jpeg', width: 3000 })[0], /a JPEG, which cannot have a transparent background/);
});

test('the logo is the file named, else the one whose name says so, an SVG first', () => {
  const files = ['jobs/kitchen.jpg', 'logo-white.png', 'Logo.svg', 'van.jpg'];
  assert.equal(pickLogo(files), 'Logo.svg');
  assert.equal(pickLogo(files, 'van.jpg'), 'van.jpg');
  assert.equal(pickLogo(['van.jpg']), null);
});

test('the photos become WebP files in the capture and the logo its best guess, ahead of a captured site\'s', async () => {
  const root = mkdtempSync(join(tmpdir(), 'own-files-'));
  const folder = join(root, 'files');
  const capture = join(root, 'capture');
  mkdirSync(join(folder, 'jobs'), { recursive: true });
  mkdirSync(capture, { recursive: true });
  writeFileSync(join(folder, 'logo.png'), await png(600, 200, '#ffffff'));
  writeFileSync(join(folder, 'jobs', 'Kitchen Job.jpg'), await sharp({ create: { width: 3200, height: 2400, channels: 3, background: '#886644' } }).jpeg().toBuffer());
  writeFileSync(join(folder, 'notes.txt'), 'not an image');
  writeFileSync(join(folder, 'broken.jpg'), 'not really a photo');
  writeFileSync(join(capture, 'images.json'), JSON.stringify({ 'https://old.example/kitchen-job.webp': { file: 'kitchen-job.webp', width: 800, height: 600 } }));
  writeFileSync(join(capture, 'logo.json'), JSON.stringify({ best: { kind: 'image', file: 'old-logo.webp' }, candidates: [] }));
  assert.deepEqual(imagesIn(folder), ['broken.jpg', 'jobs/Kitchen Job.jpg', 'logo.png']);

  const done = await bringIn(folder, capture);
  assert.deepEqual(done.unread, ['broken.jpg']);
  assert.deepEqual(done.saved, [{ file: 'kitchen-job-2.webp', width: 2400, height: 1800, own: true }], 'the name a captured image has is not taken');
  assert.equal(done.logo.file, 'logo.png');
  assert.equal(done.logo.problems.length, 2);
  const logo = JSON.parse(readFileSync(join(capture, 'logo.json'), 'utf8'));
  assert.deepEqual([logo.best.kind, logo.best.file, logo.candidates[0].file], ['own', 'logo.png', 'old-logo.webp']);
  assert.equal(logo.chosen, undefined, 'a logo picked by its name still wants a look');
  await bringIn(folder, capture, { logo: 'logo.png' });
  assert.deepEqual(JSON.parse(readFileSync(join(capture, 'logo.json'), 'utf8')).chosen.file, 'logo.png', 'one named with --logo is the logo');
  assert.ok(existsSync(join(capture, 'images', 'kitchen-job-2.webp')));
  // Run again, nothing is brought in twice.
  assert.deepEqual((await bringIn(folder, capture)).saved, []);
  assert.equal(Object.keys(JSON.parse(readFileSync(join(capture, 'images.json'), 'utf8'))).length, 3);
});
