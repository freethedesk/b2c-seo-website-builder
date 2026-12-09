// The related block at the foot of a page, as the content contract builds it: four cards, a shorter block failing the
// build, and a card that keeps its place without the photo its page already shows.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createJiti } from 'jiti';

const src = fileURLToPath(new URL('../src', import.meta.url));
// The contract reads src/content/ under the working folder, so each test writes its site there.
const root = mkdtempSync(join(tmpdir(), 'related-'));
process.chdir(root);
const jiti = createJiti(import.meta.url, { alias: { '@': src } });
const { defineSite } = await jiti.import(`${src}/lib/site-content.ts`);
const example = await jiti.import(`${src}/content/business.ts`);
// The example's reviews are about its own pages, which these sites do not have.
const business = { ...example.business, reviews: undefined };
const settings = { nav: [], footer: { blurb: '', columns: [] }, services: { kicker: '' }, panel: { title: '' }, enquiry: { title: '', text: '' } };

/** A site of these pages (path -> frontmatter to add, `stub` for a preview's stub), each with a photo of its own name. */
function site(pages, related) {
  rmSync(join(root, 'src'), { recursive: true, force: true });
  Object.entries(pages).forEach(([path, { stub, ...extra }], order) => {
    const name = path === '/' ? 'home' : path.split('/').filter(Boolean).pop();
    const service = path.startsWith('/services/');
    const front = {
      title: name, path, metaTitle: name, metaDescription: `${name}.`, h1: name, lead: `${name}.`, image: `/images/${name}.webp`, imageAlt: name,
      ...(service ? { menuLabel: name, order, summary: `${name}.` } : {}), ...extra,
    };
    const dir = join(root, 'src/content', service ? 'services' : 'pages');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${stub ? 'stub-' : ''}${name}.md`), `---\n${Object.entries(front).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')}\n---\n`);
  });
  return defineSite({ business, settings, related });
}
const topics = (paths) => Object.fromEntries(paths.map((path) => [path, path.split('/').filter(Boolean).pop()]));
const cards = (made, path) => made.relatedBlock(path)?.pages.map((page) => `${page.path.split('/').filter(Boolean).pop()}${page.image ? '' : ' (no photo)'}`);

const A = '/services/a/';
const B = '/services/b/';
const C = '/services/c/';
const SEVEN = { '/': {}, [A]: {}, [B]: {}, [C]: {}, '/about/': {}, '/gallery/': {}, '/contact/': {} };
const OTHERS = [A, B, C, '/about/', '/gallery/', '/contact/'];

test('the pinned pages lead every block, and fill tops a page list of three up to four', () => {
  const made = site(SEVEN, { topics: topics(OTHERS), pinned: [A], fill: [B, C, '/about/', '/gallery/', '/contact/'], by: { [C]: ['/gallery/', B, '/about/'] } });
  assert.deepEqual(cards(made, C), ['a', 'gallery', 'b', 'about']);
  // Never a card to itself: its place goes to the next in line.
  assert.deepEqual(cards(made, A), ['b', 'c', 'about', 'gallery']);
});

test('a block short of four, where the site has four other pages to link, fails the build and names each page', () => {
  const made = site(SEVEN, { topics: topics([A, B, C, '/about/', '/gallery/']), by: { [A]: [B, C, '/about/'], [B]: [A], [C]: [A, B, '/about/', '/gallery/'] } });
  // A page with no list has no block, and nothing to fill.
  assert.throws(() => made.entries(), { message: `${business.slug} related.ts: a related block has four cards: ${A} has 3, ${B} has 1. Fill each from the most relevant other pages` });
});

test('a small site fills each block from every page it has: one card a service page is not enough', () => {
  const pages = { '/': {}, [A]: {}, [B]: {}, '/gallery/': {}, '/contact/': {} };
  const one = site(pages, { kicker: 'Our other service', topics: topics([A, B]), by: { [A]: [B], [B]: [A] } });
  assert.throws(() => one.entries(), { message: `${business.slug} related.ts: a related block has a card for each other page but home (3): ${A} has 1, ${B} has 1. Fill each from the most relevant other pages` });
  const all = site(pages, { topics: topics([A, B, '/gallery/', '/contact/']), by: { [A]: [B, '/gallery/', '/contact/'], [B]: [A, '/gallery/', '/contact/'] } });
  assert.deepEqual(cards(all, A), ['b', 'gallery', 'contact']);
});

test("a preview's stubs are no pages to link", () => {
  const made = site({ '/': {}, [A]: {}, [B]: {}, '/contact/': {}, '/x/': { stub: true }, '/y/': { stub: true }, '/z/': { stub: true } }, { topics: topics([A, B, '/contact/']), by: { [A]: [B, '/contact/'] } });
  assert.deepEqual(cards(made, A), ['b', 'contact']);
});

test('a card whose photo its page already shows keeps its place without the photo', () => {
  const pages = {
    ...SEVEN,
    '/gallery/': { blocks: [{ type: 'photos', photos: [{ file: '/images/a.webp', alt: 'a' }, { file: 'b.webp', alt: 'b' }] }] },
    '/about/': { blocks: [{ type: 'cards', cards: [C] }] },
  };
  const made = site(pages, { topics: topics(OTHERS), pinned: [A, B], fill: [C, '/about/', '/gallery/', '/contact/'] });
  // The grid holds a's and b's photos (one named as a file, one as a path): both cards stay, in words.
  assert.deepEqual(cards(made, '/gallery/'), ['a (no photo)', 'b (no photo)', 'c', 'about']);
  // A cards block above shows c's photo.
  assert.deepEqual(cards(made, '/about/'), ['a', 'b', 'c (no photo)', 'gallery']);
  // Elsewhere every card has its photo.
  assert.deepEqual(cards(made, C), ['a', 'b', 'about', 'gallery']);
});
