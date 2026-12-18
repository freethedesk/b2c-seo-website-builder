import assert from 'node:assert/strict';
import { test } from 'node:test';

import { batch, centreOf, panelUrl, phoneForms, placeUrl, urls } from './gbp-urls.mjs';

test('every form of a phone number', () => {
  assert.deepEqual(phoneForms('0412 345 678'), ['0412345678', '0412 345 678', '+61 412 345 678']);
  assert.deepEqual(phoneForms('+61 8 9123 4567'), ['0891234567', '08 9123 4567', '(08) 9123 4567', '+61 8 9123 4567']);
  assert.deepEqual(phoneForms('1300 123 456'), ['1300123456', '1300 123 456', '+61 1300 123 456']);
  assert.deepEqual(phoneForms('13 12 34'), ['131234', '13 12 34', '+61 13 12 34']);
});

test('the hunt and the rival searches, centred, each once', () => {
  const centre = centreOf({ city: 'Perth' });
  const list = urls({ phones: ['0412 345 678'], names: ['Harbourline Plumbing'], trades: ['plumber'], addresses: ['12 Wharf St Fremantle'], services: ['hot water repairs'], places: ['Harbourline Plumbing=0x1a:0x2b'], kg: '/g/11abc', centre });
  assert.deepEqual(list, [
    'https://www.google.com/maps/search/0412345678/@-31.95,115.86,11z?hl=en',
    'https://www.google.com/maps/search/0412+345+678/@-31.95,115.86,11z?hl=en',
    'https://www.google.com/maps/search/%2B61+412+345+678/@-31.95,115.86,11z?hl=en',
    'https://www.google.com/maps/search/Harbourline+Plumbing/@-31.95,115.86,11z?hl=en',
    'https://www.google.com/maps/search/plumber/@-31.95,115.86,11z?hl=en',
    'https://www.google.com/maps/search/plumber+12+Wharf+St+Fremantle/@-31.95,115.86,18z?hl=en',
    'https://www.google.com/maps/search/hot+water+repairs/@-31.95,115.86,13z?hl=en',
    'https://www.google.com/maps/place/Harbourline+Plumbing/data=!4m2!3m1!1s0x1a:0x2b?hl=en',
    'https://www.google.com/search?kgmid=/g/11abc&hl=en',
  ]);
  assert.deepEqual(centreOf({ centre: '-32.05,115.75,13' }), [-32.05, 115.75, 13]);
  assert.equal(centreOf({}), null);
  assert.throws(() => centreOf({ city: 'Atlantis' }), /no centre known/);
  assert.throws(() => placeUrl('x', 'ChIJabc'), /ftid/);
  assert.equal(panelUrl('/g/1x'), 'https://www.google.com/search?kgmid=/g/1x&hl=en');
});

test('a browser_batch list: navigate, wait, then where it landed', () => {
  const list = batch(['https://www.google.com/maps/search/plumber?hl=en'], 7);
  assert.deepEqual(list.map((step) => step.name), ['navigate', 'computer', 'javascript_tool']);
  assert.equal(list[0].input.tabId, 7);
  assert.match(list[2].input.text, /gbp_place/);
});
