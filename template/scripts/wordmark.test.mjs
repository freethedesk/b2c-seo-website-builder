// The wordmark for a business with no logo: the face asked of Google Fonts, the page Chrome draws, and the drawing.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import sharp from 'sharp';

import { fontCssUrl, markPage, ttfFrom, wordmark } from './wordmark.mjs';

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
