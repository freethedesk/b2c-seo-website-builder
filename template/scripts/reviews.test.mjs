import assert from 'node:assert/strict';
import { test } from 'node:test';

import { reviewDisplay, reviewsFor } from '../src/lib/reviews.ts';

/* Invented reviews, newest first as collected: the author is one letter, to read an order at a glance. */
const review = (author, about) => ({ author, date: 'a month ago', text: `Review by ${author}.`, ...(about ? { about } : {}) });
const POOL = [review('a'), review('b', ['/service/']), review('c', ['/tyres']), review('d'), review('e', ['/service', '/tyres/']), review('f', ['/hire/'])];
const order = (reviews) => reviews.map((r) => r.author).join('');

test('the home page, and a carousel told no page, show the newest first', () => {
  assert.equal(order(reviewsFor(POOL)), 'abcdef');
  assert.equal(order(reviewsFor(POOL, '/')), 'abcdef');
});

test("a page shows its own reviews, then the general ones, then another page's", () => {
  assert.equal(order(reviewsFor(POOL, '/service')), 'beadcf');
  // A trailing slash on either side is the same page.
  assert.equal(order(reviewsFor(POOL, '/tyres/')), 'ceadbf');
  // A page with no review of its own leads with the general ones.
  assert.equal(order(reviewsFor(POOL, '/parts/')), 'adbcef');
});

test("a page's own review shows however old it is, and the home page keeps to the newest twelve", () => {
  const fiveStar = [...Array.from({ length: 14 }, (_, at) => review(`g${at}`)), review('old', ['/service/'])];
  const business = { regulatedHealth: false, reviews: { rating: 4.2, count: 114, url: 'https://www.example.com/reviews', fiveStar } };
  const service = reviewDisplay(business, '/service/');
  assert.equal(service.reviews.length, 12);
  assert.equal(service.reviews[0].author, 'old');
  assert.equal(reviewDisplay(business, '/').reviews.some((r) => r.author === 'old'), false);
});

test('too few reviews is no carousel on any page, and regulated health shows none', () => {
  const few = { regulatedHealth: false, reviews: { rating: 5, count: 2, url: 'https://www.example.com/reviews', fiveStar: [review('a', ['/service/']), review('b')] } };
  assert.equal(reviewDisplay(few, '/service/'), null);
  const health = { regulatedHealth: true, reviews: { rating: 5, count: 40, url: 'https://www.example.com/reviews', fiveStar: POOL } };
  assert.equal(reviewDisplay(health, '/service/'), null);
});
