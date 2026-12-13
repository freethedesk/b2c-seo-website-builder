import assert from 'node:assert/strict';
import { test } from 'node:test';

import { IMAGE_FIT, pixelsPerPoint, tooLarge } from './image-fit.mjs';

test('a photo is too large where it gives far more pixels than its box draws', () => {
  // 2400px on a 400px card: 6 to 1.
  assert.equal(tooLarge({ naturalWidth: 2400, naturalHeight: 1600, boxWidth: 400, boxHeight: 300, fit: 'cover' }), true);
  // A phone's 828 copy at 390px wide is about 2 to 1: what a sharp screen needs.
  assert.equal(tooLarge({ naturalWidth: 828, naturalHeight: 552, boxWidth: 390, boxHeight: 195, fit: 'cover' }), false);
  // A small file drawn small is never worth a finding: 128px for a 40px logo spares a few pixels.
  assert.equal(tooLarge({ naturalWidth: 128, naturalHeight: 128, boxWidth: 40, boxHeight: 40, fit: 'fill' }), false);
  assert.deepEqual(IMAGE_FIT, { most: 3, slack: 300 });
});

test("cover counts the box's tighter side, contain the looser: a tall photo cut to a wide frame needs its width", () => {
  const tall = { naturalWidth: 1200, naturalHeight: 1800, boxWidth: 600, boxHeight: 300 };
  assert.equal(pixelsPerPoint({ ...tall, fit: 'cover' }), 2);
  assert.equal(pixelsPerPoint({ ...tall, fit: 'contain' }), 6);
  assert.equal(pixelsPerPoint({ ...tall, fit: 'fill' }), 2);
  assert.equal(pixelsPerPoint({ ...tall, fit: 'none' }), 1);
});
