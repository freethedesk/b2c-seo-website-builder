import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { load } from 'cheerio';
import { createJiti } from 'jiti';
import { renderToStaticMarkup } from 'react-dom/server';

const src = fileURLToPath(new URL('../src', import.meta.url));
const publicDir = fileURLToPath(new URL('../public', import.meta.url));
// The site reads src/content/ and public/ under the working folder, so the test writes its site there.
const root = mkdtempSync(join(tmpdir(), 'hero-image-'));
process.chdir(root);
cpSync(publicDir, join(root, 'public'), { recursive: true });
const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
const { defineSite } = await jiti.import(`${src}/lib/site-content.ts`);
const { contentRoutes, homeRoute } = await jiti.import(`${src}/components/site/SitePages.tsx`);
const example = await jiti.import(`${src}/content/business.ts`);

const settings = { nav: [], footer: { blurb: '', columns: [] }, services: { kicker: '' }, panel: { title: 'Talk to us' }, enquiry: { title: 'Ask us', text: 'Ask anything.' } };

function site() {
  rmSync(join(root, 'src'), { recursive: true, force: true });
  mkdirSync(join(root, 'src/content/pages'), { recursive: true });
  const page = (name, front, body = '') =>
    writeFileSync(join(root, 'src/content/pages', `${name}.md`), `---\n${Object.entries(front).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')}\n---\n${body}`);
  page('home', { title: 'Home', path: '/', metaTitle: 'Home', metaDescription: 'Home.', h1: 'Plumbing', lead: 'Plumbing.', image: '/images/hero.png', imageAlt: 'A van', kicker: 'Plumbers' });
  page('gas', { title: 'Gas', path: '/gas/', metaTitle: 'Gas', metaDescription: 'Gas.', h1: 'Gas fitting', lead: 'Gas.', image: '/images/gas.png', imageAlt: 'A heater', sections: ['what'] }, '<h2 id="what">What</h2>\n\nWords.\n');
  return defineSite({ business: { ...example.business, reviews: undefined }, settings, related: { topics: {} } });
}

const heroImages = ($) => $('[data-area="hero"] img').map((_, el) => ({ priority: $(el).attr('fetchpriority'), loading: $(el).attr('loading') ?? 'eager', sizes: $(el).attr('sizes') })).get();

test("the opening photo is fetched first and never lazily: the home hero's phone and desktop copies, and a page's hero", async () => {
  const made = site();
  const home = heroImages(load(renderToStaticMarkup(homeRoute(made).Page())));
  assert.ok(home.length >= 1);
  for (const img of home) assert.deepEqual(img, { priority: 'high', loading: 'eager', sizes: '(min-width: 1024px) 55vw, 100vw' });
  const page = await contentRoutes(made).Page({ params: Promise.resolve({ path: ['gas'] }) });
  const inner = heroImages(load(renderToStaticMarkup(page)));
  assert.ok(inner.length >= 1);
  for (const img of inner) assert.equal(img.priority, 'high');
  for (const img of inner) assert.equal(img.loading, 'eager');
});
