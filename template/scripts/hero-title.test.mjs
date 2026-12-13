import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GLYPH, heroTitleSize, lineChars, SERVICE_STEP, WORD_GLYPH } from '../src/lib/hero-title.ts';

test('a short title is broken into two even lines, a long one into three, only between words', () => {
  assert.deepEqual(lineChars('Roof restoration in Perth'), { line: 16, word: 11 });
  assert.deepEqual(lineChars('Gutters, downpipes & flashings in Perth'), { line: 18, word: 9 });
  assert.deepEqual(lineChars('Commercial and residential air-conditioning installation, servicing & repairs across Perth'), { line: 32, word: 16 });
});

test('one long word sets the line however short the title', () => {
  assert.deepEqual(lineChars('Air-conditioning'), { line: 16, word: 16 });
  assert.deepEqual(lineChars('Waterproofing'), { line: 13, word: 13 });
});

test('the size is the share of the column its longest line fills, at most the hero size, a step smaller on a service page', () => {
  const fit = (line) => Math.round((100 / (line * GLYPH)) * 100) / 100;
  assert.equal(heroTitleSize('Roof restoration in Perth'), `min(var(--site-hero-size), ${fit(16)}cqi)`);
  assert.equal(heroTitleSize('Roof restoration in Perth', { service: true }), `min(calc(var(--site-hero-size) * ${SERVICE_STEP}), ${fit(16)}cqi)`);
  // A long word on its own is held to its own, wider measure.
  assert.equal(heroTitleSize('Air-conditioning'), `min(var(--site-hero-size), ${Math.round((100 / (16 * WORD_GLYPH)) * 100) / 100}cqi)`);
});

test('the count is of characters, not code units or the spaces around the title', () => {
  assert.deepEqual(lineChars('  Roof restoration in Perth  '), lineChars('Roof restoration in Perth'));
  assert.deepEqual(lineChars('é'.repeat(12)), { line: 12, word: 12 });
  assert.deepEqual(lineChars('🔧'.repeat(12)), { line: 12, word: 12 });
});
