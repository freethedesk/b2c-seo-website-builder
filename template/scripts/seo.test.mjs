import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { load } from 'cheerio';
import { createJiti } from 'jiti';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';

import { dayOf, readPages, run as runDates, updateDates } from './page-dates.mjs';
import { cardSvg, cropBox, makeShareImages, themeColours, titleLines } from './share-images.mjs';

const src = fileURLToPath(new URL('../src', import.meta.url));
// The contract reads src/content/ and public/ under the working folder, so the test's site is written there.
const root = mkdtempSync(join(tmpdir(), 'seo-'));
process.chdir(root);
const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
const { defineSite } = await jiti.import(`${src}/lib/site-content.ts`);
const { contentRoutes, homeRoute } = await jiti.import(`${src}/components/site/SitePages.tsx`);
const live = await jiti.import(`${src}/lib/live.ts`);
const meta = await jiti.import(`${src}/lib/page-meta.ts`);
const schema = await jiti.import(`${src}/lib/schema.ts`);
const example = await jiti.import(`${src}/content/business.ts`);

const REAL = 'https://www.harbourplumbing.com.au/';
const business = { ...example.business, url: REAL, reviews: undefined, locations: undefined };
const settings = {
  nav: [],
  footer: { blurb: '', columns: [] },
  services: { kicker: 'Licensed plumbers', crumb: { name: 'Services', path: '/services/' } },
  panel: { title: 'Talk to us' },
  enquiry: { title: 'Ask us', text: 'Ask anything.' },
};

function write(dir, name, front, body = '') {
  const yaml = Object.entries(front).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n');
  writeFileSync(join(root, 'src/content', dir, `${name}.md`), `---\n${yaml}\n---\n${body}`);
}

mkdirSync(join(root, 'src/content/pages'), { recursive: true });
mkdirSync(join(root, 'src/content/services'), { recursive: true });
mkdirSync(join(root, 'public/images'), { recursive: true });
cpSync(fileURLToPath(new URL('../public/images/hero.png', import.meta.url)), join(root, 'public/images/hero.png'));
const page = (title, path, extra = {}) => ({ title, path, metaTitle: `${title} | Harbour Plumbing`, metaDescription: `${title}.`, h1: title, lead: `${title}.`, ...extra });
write('pages', 'home', page('Plumbers in Harbour Town', '/', { image: '/images/hero.png', imageAlt: 'A van', kicker: 'Plumbers' }));
write('pages', 'services', page('Services', '/services/'));
// Titles say "&" for "and".
write('services', 'gas', page('Gas fitting', '/services/gas/', { h1: 'Gas fitting & repairs', metaTitle: 'Gas fitting & repairs | Harbour Plumbing', menuLabel: 'Gas fitting', order: 1, summary: 'Gas.', faqs: [{ q: 'Do you test?', a: 'Yes.' }] }));
// The day the gas page was written: its date, whatever day the build runs.
utimesSync(join(root, 'src/content/services/gas.md'), new Date('2026-03-04T02:00:00Z'), new Date('2026-03-04T02:00:00Z'));
writeFileSync(join(root, 'src/content/business.ts'), "export const business = { timeZone: 'Australia/Perth' };\n");
runDates(root);
const site = defineSite({ business, settings, related: { topics: {} } });

const graph = (html) =>
  load(html)('script[type="application/ld+json"]')
    .map((_, el) => [JSON.parse(load(el).text())].flat())
    .get();

test('page dates: an unchanged page keeps its day, a changed or new one takes the day its file was written, a gone one is dropped', () => {
  const written = new Date('2026-05-01T20:00:00Z');
  const first = updateDates({}, [{ path: '/', text: 'a', written }, { path: '/old/', text: 'x', written }], 'Australia/Perth');
  assert.deepEqual(first.changed, ['/', '/old/']);
  assert.equal(first.pages['/'].updated, '2026-05-02', "the business's own day, not UTC's");
  const later = new Date('2026-06-09T01:00:00Z');
  const second = updateDates(first.pages, [{ path: '/', text: 'a', written: later }, { path: '/new/', text: 'n', written: later }], 'Australia/Perth');
  assert.equal(second.pages['/'].updated, '2026-05-02', 'a rebuild or a copied file moves no date');
  assert.equal(second.pages['/new/'].updated, '2026-06-09');
  assert.deepEqual(second.dropped, ['/old/']);
  const third = updateDates(second.pages, [{ path: '/', text: 'b', written: later }], 'Australia/Perth');
  assert.equal(third.pages['/'].updated, '2026-06-09');
  assert.equal(dayOf(new Date('2026-12-31T23:30:00Z'), 'UTC'), '2026-12-31');
});

test('page dates: every Markdown page under src/content with a path, in any folder; the ledger is written beside them', () => {
  assert.deepEqual(readPages(join(root, 'src/content')).map((p) => p.path).sort(), ['/', '/services/', '/services/gas/']);
  const again = runDates(root);
  assert.deepEqual([again.changed, again.dropped, again.total], [[], [], 3], 'a second run changes nothing');
  assert.equal(meta.pageUpdated(site.at('/services/gas/')), '2026-03-04');
});

test('the sitemap gives each page the day its text last changed', () => {
  const sitemap = live.sitemapFor(site);
  assert.deepEqual(sitemap.find((e) => e.url === `${REAL}services/gas/`), { url: `${REAL}services/gas/`, lastModified: '2026-03-04' });
  for (const entry of sitemap) assert.match(entry.lastModified, /^\d{4}-\d{2}-\d{2}$/);
});

test('robots.txt, live: every crawler, and the AI crawlers by name in a group of their own, kept out of /api/ only', () => {
  const robots = live.robotsFor({ ...site, business: { ...business, live: { mode: 'live' } } });
  assert.deepEqual(robots.rules[0], { userAgent: '*', allow: '/' });
  assert.ok(robots.rules[1].userAgent.includes('GPTBot') && robots.rules[1].userAgent.includes('ClaudeBot'));
  assert.equal(robots.rules[1].disallow, '/api/');
  assert.deepEqual(live.robotsFor(site), { rules: { userAgent: '*', disallow: '/' } }, 'a preview still blocks everything');
});

test('share tags: Open Graph and the Twitter card, at the live address, with the page share image', async () => {
  const tags = await contentRoutes(site).generateMetadata({ params: Promise.resolve({ path: ['services', 'gas'] }) });
  assert.equal(tags.openGraph.url, `${REAL}services/gas/`);
  assert.equal(tags.openGraph.title, 'Gas fitting & repairs | Harbour Plumbing');
  assert.equal(tags.twitter.title, 'Gas fitting & repairs | Harbour Plumbing');
  assert.equal(tags.openGraph.siteName, business.name);
  assert.equal(tags.openGraph.locale, 'en_AU');
  assert.equal(tags.openGraph.type, 'website');
  assert.deepEqual(tags.openGraph.images, [{ url: `${REAL}og/services/gas.jpg`, width: 1200, height: 630, alt: 'Gas fitting' }]);
  assert.equal(tags.twitter.card, 'summary_large_image');
  assert.equal(tags.alternates.canonical, `${REAL}services/gas/`);
  const home = await homeRoute(site).generateMetadata();
  assert.deepEqual(home.openGraph.images[0], { url: `${REAL}og/index.jpg`, width: 1200, height: 630, alt: 'A van' });
  assert.deepEqual(meta.shareImageJobs(site).find((j) => j.out === '/og/index.jpg'), { out: '/og/index.jpg', title: 'Plumbers in Harbour Town', photo: '/images/hero.png' });
  assert.equal(meta.shareImagePath('/perth/electrician.html'), '/og/perth/electrician.html.jpg');
});

test('the @id graph: the business and website once, the page, its breadcrumb and service pointing at them', async () => {
  const html = renderToStaticMarkup(await contentRoutes(site).Page({ params: Promise.resolve({ path: ['services', 'gas'] }) }));
  const nodes = graph(html);
  // "&" in a title: escaped in the h1, plain in the markup's JSON.
  assert.match(html, /<h1[^>]*>Gas fitting &amp; repairs<\/h1>/);
  assert.equal(nodes.find((n) => n['@type'] === 'Service').name, 'Gas fitting & repairs');
  assert.equal(nodes.find((n) => n['@type'] === 'WebPage').name, 'Gas fitting & repairs | Harbour Plumbing');
  const byId = new Map(nodes.filter((n) => n['@id']).map((n) => [n['@id'], n]));
  const url = `${REAL}services/gas/`;
  const webPage = nodes.find((n) => n['@type'] === 'WebPage');
  assert.deepEqual(
    { id: webPage['@id'], isPartOf: webPage.isPartOf, publisher: webPage.publisher, breadcrumb: webPage.breadcrumb, mainEntity: webPage.mainEntity, dateModified: webPage.dateModified },
    { id: `${url}#webpage`, isPartOf: { '@id': `${REAL}#website` }, publisher: { '@id': `${REAL}#business` }, breadcrumb: { '@id': `${url}#breadcrumb` }, mainEntity: { '@id': `${url}#service` }, dateModified: '2026-03-04' },
  );
  assert.ok(byId.has(`${url}#breadcrumb`) && byId.get(`${url}#service`).provider['@id'] === `${REAL}#business`);
  assert.equal(nodes.find((n) => n['@type'] === 'FAQPage')['@id'], `${url}#webpage`, 'the questions join the page, not a second one');
  // The layout's nodes (SiteLayout): the business and the website, once each.
  const shared = [...schema.businessMarkup(business), schema.websiteSchema(business)];
  assert.deepEqual(shared.map((n) => n['@id']), [`${REAL}#business`, `${REAL}#website`]);
  assert.deepEqual(shared[1].publisher, { '@id': `${REAL}#business` });
  for (const n of [...nodes, ...shared]) for (const ref of JSON.stringify(n).matchAll(/\{"@id":"([^"]+)"\}/g)) assert.ok([...nodes, ...shared].some((m) => m['@id'] === ref[1]), `${ref[1]} is on the page`);
  const home = graph(renderToStaticMarkup(homeRoute(site).Page()));
  assert.deepEqual(home.map((n) => n['@type']), ['WebPage'], 'home: the page alone, about the business, with no breadcrumb');
  assert.deepEqual(home[0].about, { '@id': `${REAL}#business` });
});

test('share images: a photo cut to 1200x630 at its focus, a card for no photo or a small one, the theme colours read', async () => {
  assert.deepEqual(cropBox(2400, 1600, '50% 0%').extract, { left: 0, top: 0, width: 1200, height: 630 });
  assert.deepEqual(cropBox(2400, 1600, '50% 100%').extract, { left: 0, top: 170, width: 1200, height: 630 });
  assert.deepEqual(cropBox(1000, 2000).resize, { width: 1200, height: 2400 });
  const long = titleLines('Possum, feral cat and snake relocation across the northern suburbs and the hills, with every animal kept safe and released nearby');
  assert.ok(long.lines.length === 3 && long.lines[2].endsWith('…') && long.size === 48);
  assert.deepEqual(titleLines('Gas fitting'), { size: 72, lines: ['Gas fitting'] });
  assert.match(cardSvg('Tom & Jerry <Pest>', themeColours(''), 'A & B'), /Tom &amp; Jerry &lt;Pest&gt;/);
  const colours = themeColours("[data-site] {\n  --font-heading: var(--font-head), 'Archivo', Arial, sans-serif;\n  --surface-page: #fff;\n  --action-primary: #0b6b63;\n  --accent: var(--x);\n}");
  assert.deepEqual([colours.background, colours.brand, colours.accent, colours.font], ['#fff', '#0b6b63', '#f5a524', "'Archivo', Arial, sans-serif"]);

  const pub = join(root, 'share-public');
  mkdirSync(join(pub, 'images'), { recursive: true });
  await sharp({ create: { width: 1600, height: 1067, channels: 3, background: '#335577' } }).webp().toFile(join(pub, 'images/big.webp'));
  await sharp({ create: { width: 400, height: 300, channels: 3, background: '#775533' } }).webp().toFile(join(pub, 'images/small.webp'));
  cpSync(fileURLToPath(new URL('../public/images/logo.png', import.meta.url)), join(pub, 'images/logo.png'));
  const out = join(root, 'share-out');
  const jobs = [
    { out: '/og/index.jpg', title: 'Home', photo: '/images/big.webp', focus: '50% 50%' },
    { out: '/og/services/small.jpg', title: 'A small photo', photo: '/images/small.webp' },
    { out: '/og/privacy.jpg', title: 'Privacy policy' },
  ];
  const made = await makeShareImages({ jobs, outDir: out, publicDir: pub, colours: themeColours(''), logo: '/images/logo.png', name: 'Harbour Plumbing' });
  assert.deepEqual(made, { photo: 1, card: 2 });
  for (const job of jobs) {
    const info = await sharp(join(out, job.out)).metadata();
    assert.deepEqual([info.format, info.width, info.height], ['jpeg', 1200, 630], job.out);
  }
  const { dominant } = await sharp(join(out, '/og/index.jpg')).stats();
  assert.deepEqual([dominant.r < 80, dominant.b > 100], [true, true], 'the photo, not a card');
});
