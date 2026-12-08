import assert from 'node:assert/strict';
import { test } from 'node:test';

import { closest, stubPage } from './assemble.mjs';

const built = (path, title, more = {}) => ({ path, title, summary: '', text: '', kind: 'page', from: [], ...more });
const pages = [
  built('/', 'Home', { kind: 'home' }),
  built('/colorbond-fencing', 'Colorbond fencing', { kind: 'service' }),
  built('/projects', 'Projects', { text: '- [Smith Street, Morley](/smith-street)\n' }),
  built('/about', 'About us'),
];
const plan = { nav: [{ label: 'About', href: '/about' }, { label: 'Projects', href: '/projects' }] };

test('a stub lists the built pages closest to it: one that links it, then one of its kind', () => {
  const linked = closest({ path: '/smith-street', kind: 'page', name: 'Smith Street, Morley', from: [] }, pages, plan);
  assert.deepEqual([linked.alike, linked.near.map((page) => page.path)], [true, ['/projects']]);
  const service = closest({ path: '/pool-fencing', kind: 'service', name: 'Pool fencing', from: [] }, pages, plan);
  assert.deepEqual(service.near.map((page) => page.path), ['/colorbond-fencing']);
});

test('a stub with nothing like it lists the menu pages, and never the home page', () => {
  const none = closest({ path: '/privacy-policy', kind: 'page', name: 'Privacy policy', from: [] }, pages, plan);
  assert.deepEqual([none.alike, none.near.map((page) => page.path)], [false, ['/about', '/projects', '/colorbond-fencing']]);
});

test('a stub page links built pages and the home page, and never the original site', () => {
  const stub = { path: '/smith-street', kind: 'page', name: 'Smith Street, Morley', from: ['https://example.com.au/smith-street'], stub: true };
  const text = stubPage(stub, new Map(), closest(stub, pages, plan));
  assert.match(text, /lead: "This page isn't built yet\."/);
  assert.match(text, /The closest pages:\n\n- \[Projects\]\(\/projects\)/);
  assert.doesNotMatch(text, /https?:/);
});
