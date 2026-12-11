import assert from 'node:assert/strict';
import { test } from 'node:test';

import sharp from 'sharp';

import { analyseLogo } from './images.mjs';

const CYAN = [0, 182, 255, 255];
const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];
const NAVY = [12, 20, 40, 255];
const PALE_GREY = [240, 240, 240, 255];

/** A small PNG drawn from rectangles [x, y, width, height, colour] on a clear (or given) ground. */
async function drawn(rects, { width = 160, height = 60, ground = [0, 0, 0, 0] } = {}) {
  const pixels = Buffer.alloc(width * height * 4);
  for (let p = 0; p < width * height; p++) pixels.set(ground, p * 4);
  for (const [x0, y0, w, h, colour] of rects) {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) pixels.set(colour, (y * width + x) * 4);
  }
  return sharp(pixels, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

/** A filled block with a one-pixel ring of another colour around it. */
const ringed = (x, y, w, h, fill, ring) => [
  [x - 1, y - 1, w + 2, h + 2, ring],
  [x, y, w, h, fill],
];

test('a coloured wordmark over a thin white line cannot sit on white', async () => {
  const logo = await analyseLogo(await drawn([[10, 5, 140, 30, CYAN], [30, 45, 100, 2, WHITE]]));
  assert.equal(logo.transparent, true);
  assert.ok(logo.vanishes.onLight > 0.03 && logo.vanishes.onLight < 0.1, `the line is a small part: ${logo.vanishes.onLight}`);
  assert.equal(logo.suits, 'dark');
  assert.equal(logo.colours[0].hex, '#00b6ff');
});

test('the same wordmark alone suits a light ground', async () => {
  const logo = await analyseLogo(await drawn([[10, 5, 140, 30, CYAN]]));
  assert.deepEqual([logo.suits, logo.vanishes], ['light', { onLight: 0, onDark: 0 }]);
});

test('a near-white part held by the logo still reads on white', async () => {
  // A white panel inside the cyan shape: the cyan draws its edge.
  const inside = await analyseLogo(await drawn([[10, 5, 140, 30, CYAN], [50, 12, 60, 14, WHITE]]));
  assert.equal(inside.suits, 'light');
  // The pale fringe a cut-out keeps around a dark mark is half the mark's edge, half the ground's.
  const fringe = await analyseLogo(await drawn(ringed(20, 10, 120, 40, NAVY, PALE_GREY)));
  assert.equal(fringe.suits, 'light');
  assert.equal(fringe.vanishes.onLight, 0);
});

test('a white speck too small to notice does not move a logo to a dark ground', async () => {
  const logo = await analyseLogo(await drawn([[10, 5, 140, 30, CYAN], [150, 50, 4, 4, WHITE]]));
  assert.ok(logo.vanishes.onLight > 0 && logo.vanishes.onLight < 0.03);
  assert.equal(logo.suits, 'light');
});

test('a white logo suits a dark ground, and one with a noticeable near-black part suits neither', async () => {
  assert.equal((await analyseLogo(await drawn([[10, 5, 140, 30, WHITE]]))).suits, 'dark');
  const both = await analyseLogo(await drawn([[10, 5, 140, 30, WHITE], [30, 45, 100, 5, BLACK]]));
  assert.equal(both.suits, 'neither');
  assert.ok(both.vanishes.onLight > 0.5 && both.vanishes.onDark > 0.03);
  // A black wordmark is made for white: that a dark ground would hide it is no reason to call it anything else.
  assert.equal((await analyseLogo(await drawn([[10, 5, 140, 30, BLACK]]))).suits, 'light');
});

test('a logo on its own solid ground keeps the rule by that ground', async () => {
  const onWhite = await analyseLogo(await drawn([[10, 5, 140, 30, CYAN], [30, 45, 100, 2, PALE_GREY]], { ground: WHITE }));
  assert.deepEqual([onWhite.transparent, onWhite.ownGround, onWhite.suits, onWhite.vanishes], [false, '#ffffff', 'light', undefined]);
  const onBlack = await analyseLogo(await drawn([[10, 5, 140, 30, CYAN]], { ground: BLACK }));
  assert.deepEqual([onBlack.ownGround, onBlack.suits], ['#000000', 'dark']);
});
