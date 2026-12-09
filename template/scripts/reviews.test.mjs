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
  // Five five-star reviews with words make a carousel; four do not, and nor does a review with no words.
  const four = { regulatedHealth: false, reviews: { rating: 4.9, count: 40, url: 'https://www.example.com/reviews', fiveStar: [...POOL.slice(0, 4), { ...review('x'), text: ' ' }] } };
  assert.equal(reviewDisplay(four, '/'), null);
  const five = { ...four, reviews: { ...four.reviews, fiveStar: POOL.slice(0, 5) } };
  assert.equal(reviewDisplay(five, '/').reviews.length, 5);
  const health = { regulatedHealth: true, reviews: { rating: 5, count: 40, url: 'https://www.example.com/reviews', fiveStar: POOL } };
  assert.equal(reviewDisplay(health, '/service/'), null);
});

test('the rating shows at 4.7 or more and the count at 30 or more', () => {
  const at = (rating, count) => reviewDisplay({ regulatedHealth: false, reviews: { rating, count, url: 'https://www.example.com/reviews', fiveStar: POOL } }, '/');
  assert.deepEqual([at(4.7, 30).rating, at(4.7, 30).count], [4.7, 30]);
  assert.deepEqual([at(4.6, 29).rating, at(4.6, 29).count], [null, null]);
});
