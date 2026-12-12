import assert from 'node:assert/strict';
import { test } from 'node:test';

import { heroTitleSize } from '../src/lib/hero-title.ts';

const title = (length) => 'x'.repeat(length);

test('a home title of 40 characters or fewer keeps the full hero size', () => {
  assert.equal(heroTitleSize(title(33)), undefined);
  assert.equal(heroTitleSize(title(40)), undefined);
});

test('a home title of 41 to 49 characters is set at 60/72 of the hero size', () => {
  assert.equal(heroTitleSize(title(41)), 'calc(var(--site-hero-size) * 60 / 72)');
  assert.equal(heroTitleSize(title(49)), 'calc(var(--site-hero-size) * 60 / 72)');
});

test('a home title of 50 characters or more is set at 52/72 of the hero size', () => {
  assert.equal(heroTitleSize(title(50)), 'calc(var(--site-hero-size) * 52 / 72)');
  assert.equal(heroTitleSize(title(63)), 'calc(var(--site-hero-size) * 52 / 72)');
});

test('the count is of characters, not code units or the spaces around the title', () => {
  assert.equal(heroTitleSize(`  ${title(40)}  `), undefined);
  assert.equal(heroTitleSize('é'.repeat(40)), undefined);
  assert.equal(heroTitleSize('🔧'.repeat(40)), undefined);
});
