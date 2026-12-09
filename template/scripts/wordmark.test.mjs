// The wordmark for a business with no logo: the face asked of Google Fonts, the page Chrome draws, and the drawing.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import sharp from 'sharp';

import { fontCssUrl, markPage, shapeNote, splitName, ttfFrom, wordmark } from './wordmark.mjs';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FACE = ['/System/Library/Fonts/Supplemental/Georgia Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'].find(existsSync);

test("a face is asked of Google Fonts by its name and weight, and its Latin TrueType file is read from the answer", () => {
  assert.equal(fontCssUrl('Source Serif 4', 600), 'https://fonts.googleapis.com/css2?family=Source+Serif+4:wght@600');
  const css = `/* latin-ext */\n@font-face { font-family: 'X'; src: url(https://fonts.gstatic.com/x-ext.ttf) format('truetype'); unicode-range: U+0100-02BA; }
/* latin */\n@font-face { font-family: 'X'; src: url(https://fonts.gstatic.com/x.ttf) format('truetype'); unicode-range: U+0000-00FF; }`;
  assert.equal(ttfFrom(css), 'https://fonts.gstatic.com/x.ttf');
  assert.equal(ttfFrom("@font-face { src: url(https://fonts.gstatic.com/y.ttf) format('truetype'); }"), 'https://fonts.gstatic.com/y.ttf');
  assert.equal(ttfFrom('nothing here'), null);
});

test('the name is drawn as written, never as markup, in the face, colour and spacing asked for', () => {
  const page = markPage('Smith & Sons <Plumbing>', { font: Buffer.from('face'), weight: 800, colour: '#1f4e79', tracking: 0.04 });
  assert.match(page, /<span id="mark">Smith &amp; Sons &lt;Plumbing&gt;<\/span>/);
  assert.match(page, /src: url\(data:font\/ttf;base64,ZmFjZQ==\)/);
  assert.match(page, /font: 800 240px\/1\.2 "Mark"; letter-spacing: 0\.04em; color: #1f4e79;/);
});

test('a stacked mark splits the name after its first word, or the words asked for, and leaves neither line empty', () => {
  assert.deepEqual(splitName('Harbour Plumbing Services'), ['Harbour', 'Plumbing Services']);
  assert.deepEqual(splitName(' Smith & Sons  Plumbing ', 3), ['Smith & Sons', 'Plumbing']);
  assert.throws(() => splitName('Harbour Plumbing', 2), /leaves nothing for one of the lines/);
  assert.throws(() => splitName('Harbour', 1), /leaves nothing/);
  const page = markPage('Smith & Sons <Plumbing>', { font: Buffer.from('face'), stack: 3, tracking: 0.02 });
  assert.match(page, /<span id="large">Smith &amp; Sons<\/span><span id="small">&lt;Plumbing&gt;<\/span>/);
  assert.match(page, /#small \{[^}]*text-transform: uppercase;/, 'the small line is in capitals');
  assert.match(page, /#large \{[^}]*letter-spacing: 0\.02em;/, 'the tracking asked for spaces the large line');
});

test("the run gives a mark's width to its height, and over 6:1 says to stack it", () => {
  assert.equal(shapeNote(800, 200), '4.0:1');
  assert.equal(shapeNote(1200, 200), '6.0:1');
  assert.match(shapeNote(2400, 181), /^13\.3:1, over 6:1: .*Try --stack \(first word large\) or --stack 2$/);
  assert.match(shapeNote(2400, 300, { words: 2 }), /Try --stack$/);
  assert.doesNotMatch(shapeNote(2400, 300, { words: 1 }), /--stack/, 'one word cannot be stacked');
  assert.match(shapeNote(1400, 200, { stacked: true }), /^7\.0:1, still wide/);
});

test('the wordmark is a transparent PNG trimmed to its letters, and a face Chrome cannot use is an error', { skip: (!existsSync(CHROME) && `no Chrome at ${CHROME}`) || (!FACE && 'no TrueType face on this machine to draw with') }, async () => {
  const { data, info } = await wordmark('Harbour Plumbing', { font: readFileSync(FACE), weight: 700, colour: '#1f4e79' });
  const meta = await sharp(data).metadata();
  assert.equal(meta.format, 'png');
  assert.ok(meta.hasAlpha);
  assert.ok(info.width > info.height * 5, `${info.width}x${info.height}: one line of letters`);
  const corner = await sharp(data).extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer();
  assert.equal(corner[3], 0, 'the ground is transparent');
  await assert.rejects(wordmark('Harbour', { font: Buffer.from('not a face') }), /could not use the face/);
});

/** The rows of a PNG that have ink, as bands, each with the columns its ink spans. */
async function inkBands(png) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bands = [];
  let band = null;
  for (let y = 0; y < info.height; y++) {
    let left = -1;
    let right = -1;
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] > 40) {
        if (left === -1) left = x;
        right = x;
      }
    }
    if (left === -1) band = null;
    else if (!band) bands.push((band = { top: y, bottom: y, left, right }));
    else Object.assign(band, { bottom: y, left: Math.min(band.left, left), right: Math.max(band.right, right) });
  }
  return bands;
}

test('a stacked mark is two lines, the small one spaced to the width of the large one', { skip: (!existsSync(CHROME) && `no Chrome at ${CHROME}`) || (!FACE && 'no TrueType face on this machine to draw with') }, async () => {
  const { data, info } = await wordmark('Harbour Plumbing Services', { font: readFileSync(FACE), weight: 700, colour: '#1f4e79', stack: 1 });
  assert.ok(info.width < info.height * 6, `${info.width}x${info.height}: no wider than 6:1`);
  const bands = await inkBands(data);
  assert.equal(bands.length, 2, 'two lines with a gap between them');
  const [large, small] = bands.map((band) => ({ ...band, wide: band.right - band.left + 1, tall: band.bottom - band.top + 1 }));
  assert.ok(small.tall < large.tall / 2, 'the second line is small');
  assert.ok(Math.abs(small.wide - large.wide) <= large.wide * 0.03, `the lines are as wide as each other: ${large.wide} and ${small.wide}`);
});
