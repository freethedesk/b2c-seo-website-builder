import assert from 'node:assert/strict';
import { test } from 'node:test';

import { contrast, mainEmail, palette, parseAddress, svgSize, warm } from './foundation.mjs';

test('a warm button colour leaves the grounds grey, a cool one tints them', () => {
  assert.equal(warm('#cc0000'), true);
  assert.equal(warm('#fcd803'), true);
  assert.equal(warm('#1f4e79'), false);
  assert.equal(warm('#777777'), false);
  const spread = (colour) => Math.max(...[1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16))) - Math.min(...[1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)));
  for (const action of ['#cc0000', '#fcd803', '#ef7d00']) {
    const tokens = palette(action, '#888888');
    assert.ok(spread(tokens['--surface-dark']) < 12, `${action}: the dark ground is a charcoal, not a brown (${tokens['--surface-dark']})`);
    assert.ok(spread(tokens['--surface-tint-strong']) < 8, `${action}: the pale ground is a grey, not a pink (${tokens['--surface-tint-strong']})`);
    assert.ok(contrast(tokens['--text-on-brand'], action) >= 4.5);
    assert.ok(contrast(tokens['--text-action'], '#ffffff') >= 4.5);
  }
  assert.ok(spread(palette('#1f4e79', '#e8a33d')['--surface-dark']) > 20, 'a blue still gives a navy');
});

test('a post office box is the note, never the street', () => {
  assert.deepEqual(parseAddress('PO Box 123, Midvale WA 6936'), { street: '', suburb: 'Midvale', state: 'WA', postcode: '6936', note: 'PO Box 123' });
  assert.deepEqual(parseAddress('Unit 3, 15-17 Example Street, Perth WA 6000'), { street: 'Unit 3, 15-17 Example Street', suburb: 'Perth', state: 'WA', postcode: '6000' });
});

test("a vector logo's size comes from its own markup", () => {
  assert.deepEqual(svgSize('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 534.2 283"><g/></svg>'), { width: 534, height: 283 });
  assert.deepEqual(svgSize('<svg width="120px" height="40">'), { width: 120, height: 40 });
  assert.deepEqual(svgSize('<svg>'), { width: 0, height: 0 });
});

test("the business's own mailbox comes before a person's", () => {
  assert.equal(mainEmail([{ email: 'jesse@example.com.au' }, { email: 'office@example.com.au' }]), 'office@example.com.au');
  assert.equal(mainEmail([{ email: 'troy@example.com.au' }]), 'troy@example.com.au');
  assert.equal(mainEmail([]), undefined);
});
