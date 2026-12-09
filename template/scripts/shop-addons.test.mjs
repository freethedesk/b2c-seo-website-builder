import assert from 'node:assert/strict';
import { test } from 'node:test';

import { COUNTRIES, countriesFrom, fillIn, isEmail, labelsFor, phoneDigits, ruleTags } from '../src/lib/shop-addons.ts';

const RULES = [
  { text: 'in stock', tone: 'success', icon: 'check', place: 'picture', pages: ['product', 'collection'], stock: 'in', notTags: ['gift vouchers', 'preorder'] },
  { text: 'out of stock', tone: 'warning', place: 'picture', pages: ['product', 'collection', 'home', 'search'], stock: 'out', notTags: ['preorder'] },
  { text: 'clearance', tone: 'danger', place: 'picture', corner: 'top-left', pages: ['product', 'collection'], tags: ['clearance'] },
  { text: 'Free shipping', tone: 'danger', place: 'badge', pages: ['product'], notTags: ['Courier', 'bulky'], price: { min: 250, max: 100000 } },
  { text: 'KG', tone: 'dark', icon: 'weight', place: 'badge', pages: ['product'], tags: ['Courier', 'courier bulky'] },
  { text: 'Dealer', tone: 'dark', place: 'picture', corner: 'top-left', pages: ['product'], products: ['a-mic'] },
];
const product = (over = {}) => ({ handle: 'a-guitar', tags: [], available: true, price: 100, ...over });
const texts = (labels) => labels.map((l) => l.text);

test('a sticker shows on the pages it names, for the stock it names', () => {
  assert.deepEqual(texts(labelsFor(product(), RULES, 'product', 'picture')), ['in stock']);
  assert.deepEqual(texts(labelsFor(product(), RULES, 'home', 'picture')), []);
  assert.deepEqual(texts(labelsFor(product({ available: false }), RULES, 'home', 'picture')), ['out of stock']);
  assert.deepEqual(texts(labelsFor(product({ available: false }), RULES, 'other', 'picture')), []);
});

test('tags match in any case; a tag a rule excludes takes the label off', () => {
  assert.deepEqual(texts(labelsFor(product({ tags: ['Clearance'] }), RULES, 'collection', 'picture')), ['in stock', 'clearance']);
  assert.deepEqual(texts(labelsFor(product({ tags: ['PreOrder'] }), RULES, 'product', 'picture')), []);
  assert.deepEqual(texts(labelsFor(product({ tags: ['courier'] }), RULES, 'product', 'badge')), ['KG']);
  assert.deepEqual(texts(labelsFor(product({ tags: ['courierbulky'] }), RULES, 'product', 'badge')), [], 'a whole tag, not part of one');
});

test('a price range and a list of products', () => {
  assert.deepEqual(texts(labelsFor(product({ price: 249.99 }), RULES, 'product', 'badge')), []);
  assert.deepEqual(texts(labelsFor(product({ price: 250 }), RULES, 'product', 'badge')), ['Free shipping']);
  assert.deepEqual(texts(labelsFor(product({ price: 900, tags: ['Courier'] }), RULES, 'product', 'badge')), ['KG']);
  assert.deepEqual(texts(labelsFor(product({ handle: 'a-mic', available: false }), RULES, 'product', 'picture')), ['out of stock', 'Dealer']);
});

test('a label keeps only what a page draws', () => {
  const [label] = labelsFor(product({ tags: ['clearance'], available: false }), RULES, 'collection', 'picture').filter((l) => l.text === 'clearance');
  assert.deepEqual(label, { text: 'clearance', tone: 'danger', corner: 'top-left' });
});

test('the tags a listing must carry for the rules', () => {
  assert.deepEqual(ruleTags(RULES).sort(), ['bulky', 'clearance', 'courier', 'courier bulky', 'gift vouchers', 'preorder']);
});

test('an email address', () => {
  for (const ok of ['test@example.com', ' a.b+c@mail.example.com.au ']) assert.ok(isEmail(ok), ok);
  for (const wrong of ['', 'test', 'test@', 'test@example', '@example.com', 'a b@example.com', 'a@b..com', 'a@@b.com']) assert.ok(!isEmail(wrong), wrong);
});

test('a phone number, written locally or with its country code', () => {
  assert.equal(phoneDigits('0412 345 678', '61'), '412345678');
  assert.equal(phoneDigits('+61 412 345 678', '61'), '412345678');
  assert.equal(phoneDigits('(08) 9123-4567', '61'), '891234567');
  assert.equal(phoneDigits('+64 21 123 4567', '61'), null, 'another country’s code');
  for (const wrong of ['', '12345', 'call me', '0412 345 67x', '+', '0412345678901234']) assert.equal(phoneDigits(wrong, '61'), null, wrong);
});

test('a title with its place put in', () => {
  assert.equal(fillIn('Shipping rate for {location}', { location: '2000, New South Wales, Australia' }), 'Shipping rate for 2000, New South Wales, Australia');
  assert.equal(fillIn('Not shipping to {location}? {other}', { location: 'Sydney' }), 'Not shipping to Sydney? {other}');
});

test('the countries: each once, the shop’s own first', () => {
  assert.equal(new Set(COUNTRIES.map((c) => c.code)).size, COUNTRIES.length);
  assert.ok(COUNTRIES.every((c) => /^[A-Z]{2}$/.test(c.code) && /^\d{1,4}$/.test(c.dial) && c.name));
  const list = countriesFrom('AU');
  assert.deepEqual(list[0], { code: 'AU', dial: '61', name: 'Australia' });
  assert.equal(list.length, COUNTRIES.length);
  assert.equal(countriesFrom('ZZ'), COUNTRIES);
});
