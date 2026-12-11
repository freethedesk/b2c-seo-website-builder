import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

import { LINE_LIMIT, STATIC_LIMIT, existsExact, otherForm, pageIn, redirectLines, writeRedirects } from './cloudflare-redirects.mjs';

const work = mkdtempSync(join(tmpdir(), 'cf-redirects-'));
after(() => rmSync(work, { recursive: true, force: true }));

test('each old address is a 301, as given first, then in its other form; a file name has one form', () => {
  const { lines, skipped } = redirectLines([
    { from: '/old-page/', to: '/about/' },
    { from: '/hot-water', to: '/services/hot-water-systems/#costs' },
    { from: '/menu.html', to: '/menu/' },
  ]);
  assert.deepEqual(lines, [
    '/old-page/ /about/ 301',
    '/hot-water /services/hot-water-systems/#costs 301',
    '/menu.html /menu/ 301',
    '/old-page /about/ 301',
    '/hot-water/ /services/hot-water-systems/#costs 301',
  ]);
  assert.deepEqual(skipped, []);
  assert.equal(otherForm('/'), null);
  assert.equal(otherForm('/files/price-list.pdf'), null);
});

test('left out, each with why: a query, a pattern, a page that still exists, no path, nowhere to go', () => {
  const isPage = (path) => path === '/about/' || path === '/about';
  const { lines, skipped } = redirectLines(
    [
      { from: '/?quote=c', to: '/contact/' },
      { from: '/shop/*', to: '/products/' },
      { from: '/item/:id', to: '/products/' },
      { from: '/about', to: '/' },
      { from: 'https://www.example.com/x/', to: '/' },
      { from: '/gone/', to: '' },
    ],
    { isPage },
  );
  assert.deepEqual(lines, []);
  assert.deepEqual(
    skipped.map(({ from, why }) => `${from}: ${why.split(/[,:]/)[0]}`),
    ['/?quote=c: Cloudflare matches no query string', '/shop/*: holds * or ', '/item/:id: holds * or ', '/about: still a page of the site', 'https://www.example.com/x/: not a path of the site', '/gone/: goes nowhere'],
  );
});

test('a space or other character is encoded, an escape already there is kept, an address given twice is written once', () => {
  const { lines } = redirectLines([
    { from: '/blog/my post.html', to: '/blog/' },
    { from: '/caf%C3%A9.html', to: 'https://shop.example.net/a b' },
    { from: '/blog/my post.html', to: '/elsewhere/' },
  ]);
  assert.deepEqual(lines, ['/blog/my%20post.html /blog/ 301', '/caf%C3%A9.html https://shop.example.net/a%20b 301']);
});

test("Cloudflare's limits: 2,000 lines, the addresses as given before any other form, and 1,000 characters a line", () => {
  const many = Array.from({ length: STATIC_LIMIT + 3 }, (_, i) => ({ from: `/old-${i}/`, to: '/' }));
  const full = redirectLines(many);
  assert.equal(full.lines.length, STATIC_LIMIT);
  assert.equal(full.over, 3);
  assert.equal(full.unpaired, STATIC_LIMIT + 3);
  const some = redirectLines(many.slice(0, 1500));
  assert.equal(some.lines.length, STATIC_LIMIT);
  assert.equal(some.over, 0);
  assert.equal(some.unpaired, 1000);
  const long = redirectLines([{ from: `/${'a'.repeat(LINE_LIMIT)}.html`, to: '/' }]);
  assert.deepEqual([long.lines, long.skipped[0].why], [[], `longer than Cloudflare's ${LINE_LIMIT} characters a line`]);
});

test('writes out/_redirects from redirects.json, leaving out an address that is still a page of the build; none, no file', () => {
  const root = join(work, 'out');
  mkdirSync(join(root, 'about'), { recursive: true });
  writeFileSync(join(root, 'about/index.html'), '<html></html>');
  const file = join(work, 'redirects.json');
  writeFileSync(file, JSON.stringify({ redirects: [{ from: '/about-us/', to: '/about/' }, { from: '/about/', to: '/' }] }));
  const { lines, skipped } = writeRedirects(root, file);
  assert.deepEqual(lines, ['/about-us/ /about/ 301', '/about-us /about/ 301']);
  assert.equal(skipped[0].from, '/about/');
  const written = readFileSync(join(root, '_redirects'), 'utf8').split('\n');
  assert.match(written[0], /^# /);
  assert.deepEqual(written.slice(1, -1), lines);

  const empty = join(work, 'empty');
  mkdirSync(empty);
  assert.deepEqual(writeRedirects(empty, join(work, 'none.json')).lines, []);
  assert.ok(!existsSync(join(empty, '_redirects')));
});

test('an encoded ? (%3F) or other escape in an old address is written once encoded, never %253F', () => {
  const { lines } = redirectLines([
    { from: '/tips/which-paint%3F', to: '/tips/' },
    { from: '/notes/before-%e2%80%93-after%3F/', to: '/notes/' },
  ]);
  assert.deepEqual(lines.slice(0, 2), ['/tips/which-paint%3F /tips/ 301', '/notes/before-%E2%80%93-after%3F/ /notes/ 301']);
  assert.ok(lines.every((line) => !line.includes('%25')));
});

test('an old address that differs from a page only in letter case is a redirect, not the page, even where the disk ignores case', () => {
  const root = join(work, 'case');
  mkdirSync(join(root, 'fences/tall-fences'), { recursive: true });
  writeFileSync(join(root, 'fences/tall-fences/index.html'), '<html></html>');
  const isPage = pageIn(root);
  assert.deepEqual([isPage('/fences/tall-fences/'), isPage('/fences/Tall-Fences/'), isPage('/fences/tall-Fences')], [true, false, false]);
  assert.equal(existsExact(root, 'Fences/tall-fences/index.html'), false);
  const file = join(work, 'case.json');
  writeFileSync(file, JSON.stringify({ redirects: [{ from: '/fences/tall-Fences/', to: '/fences/tall-fences/' }] }));
  const { lines, skipped } = writeRedirects(root, file);
  assert.deepEqual([lines, skipped], [['/fences/tall-Fences/ /fences/tall-fences/ 301', '/fences/tall-Fences /fences/tall-fences/ 301'], []]);
});
