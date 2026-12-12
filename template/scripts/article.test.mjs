import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { load } from 'cheerio';
import { createJiti } from 'jiti';
import { renderToStaticMarkup } from 'react-dom/server';

import { postDates } from './capture/read.mjs';
import { repeatedPhotos } from './check-photos.mjs';

const project = fileURLToPath(new URL('..', import.meta.url));
const src = join(project, 'src');
// The contract reads src/content/ under the working folder, so the site is written there.
const root = mkdtempSync(join(tmpdir(), 'article-'));
process.chdir(root);
after(() => rmSync(root, { recursive: true, force: true }));
const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
// blocks.tsx first, as site-links.test.mjs does: next/image then comes through as its module.
await jiti.import(`${src}/components/site/blocks.tsx`);
const { defineSite } = await jiti.import(`${src}/lib/site-content.ts`);
const { contentRoutes } = await jiti.import(`${src}/components/site/SitePages.tsx`);
const example = await jiti.import(`${src}/content/business.ts`);

const business = { ...example.business, reviews: undefined, locations: undefined };
const settings = { nav: [], footer: { blurb: '', columns: [] }, services: { kicker: '' }, panel: { title: 'Talk to us' }, enquiry: { title: 'Ask us', text: 'Ask anything.' } };

const yaml = (front) => Object.entries(front).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n');
function write(kind, name, front, body = '') {
  mkdirSync(join(root, 'src/content', kind), { recursive: true });
  writeFileSync(join(root, 'src/content', kind, `${name}.md`), `---\n${yaml(front)}\n---\n${body}`);
}
const page = (name, path, front = {}) => write('pages', name, { title: name, path, metaTitle: name, metaDescription: `${name}.`, h1: name, lead: `${name}.`, ...front });
const post = (name, front = {}) =>
  write(
    'articles',
    name,
    { title: `Post ${name}`, path: `/tips/${name}/`, metaTitle: name, metaDescription: `${name}.`, h1: `All about ${name}`, lead: `What ${name} says.`, ...front },
    '<h2 id="first">The first part</h2>\n\nWords.\n\n## A heading with no id\n\nMore words.\n\n> A quote.\n',
  );

function site() {
  rmSync(join(root, 'src'), { recursive: true, force: true });
  page('home', '/');
  page('tips', '/tips/', { title: 'Plumbing tips', blocks: [{ type: 'articles' }] });
  post('older', { published: '2024-05-01', author: { name: 'Sam Example', role: 'Owner and licensed plumber', image: '/images/owner.png', url: 'https://www.example.com/sam' } });
  post('newer', { published: '2025-03-14', updated: '2025-09-02', tag: 'Hot water', takeaways: ['The first point.'] });
  post('undated');
  return defineSite({ business, settings, related: { topics: {} } });
}

async function render(made, path) {
  return load(renderToStaticMarkup(await contentRoutes(made).Page({ params: Promise.resolve({ path: path.split('/').filter(Boolean) }) })));
}
const markup = ($) => $('script[type="application/ld+json"]').map((_, el) => JSON.parse($(el).text())).get().flat();

test("an article's byline and its BlogPosting author are one person, working for the business, with the post's own dates", async () => {
  const $ = await render(site(), '/tips/older/');
  const posting = markup($).find((node) => node['@type'] === 'BlogPosting');
  const byline = $('p:contains("Written by")').first().next().find('p').first().text();
  assert.equal(byline, 'Sam Example');
  assert.equal($('aside[aria-label="About the author"]').text().includes('Sam Example'), true);
  assert.deepEqual(posting.author, {
    '@type': 'Person',
    '@id': 'https://www.example.com/#author-sam-example',
    name: byline,
    jobTitle: 'Owner and licensed plumber',
    url: 'https://www.example.com/sam',
    image: 'https://www.example.com/images/owner.png',
    worksFor: { '@id': 'https://www.example.com/#business' },
  });
  assert.equal(posting.headline, 'All about older');
  assert.equal(posting.datePublished, '2024-05-01');
  assert.equal(posting.dateModified, '2024-05-01');
  assert.equal($('time').first().attr('datetime'), '2024-05-01');
  assert.equal($('time').first().text(), '1 May 2024');
  const webPage = markup($).find((node) => node['@type'] === 'WebPage');
  assert.deepEqual([webPage.mainEntity, posting.mainEntityOfPage, webPage.dateModified], [{ '@id': posting['@id'] }, { '@id': webPage['@id'] }, '2024-05-01']);
  const meta = await contentRoutes(site()).generateMetadata({ params: Promise.resolve({ path: ['tips', 'older'] }) });
  assert.deepEqual([meta.openGraph.type, meta.openGraph.publishedTime, meta.openGraph.authors], ['article', '2024-05-01', ['Sam Example']]);
  // The face by the byline and in the box is one photo shown twice on purpose.
  assert.equal($('img[data-author]').length, 2);
});

test('the trail runs Home, the list, the article, as links and as a BreadcrumbList; the article links back to the list', async () => {
  const $ = await render(site(), '/tips/older/');
  const trail = $('nav[aria-label="Breadcrumb"] li').map((_, el) => $(el).text().replace('/', '').trim()).get();
  assert.deepEqual(trail, ['Home', 'Plumbing tips', 'Post older']);
  assert.equal($('nav[aria-label="Breadcrumb"] [aria-current="page"]').text(), 'Post older');
  const crumbs = markup($).find((node) => node['@type'] === 'BreadcrumbList');
  assert.deepEqual(crumbs.itemListElement.map((item) => [item.name, item.item]), [
    ['Home', 'https://www.example.com/'],
    ['Plumbing tips', 'https://www.example.com/tips/'],
    ['Post older', 'https://www.example.com/tips/older/'],
  ]);
  assert.equal($('a:contains("← Plumbing tips")').attr('href'), '/tips/');
});

test('the contents list is built from the h2s, an id made for one with none; the update shows as such', async () => {
  const $ = await render(site(), '/tips/newer/');
  assert.deepEqual($('#guide-contents-list a').map((_, el) => [[$(el).attr('href'), $(el).text()]]).get(), [
    ['#first', 'The first part'],
    ['#a-heading-with-no-id', 'A heading with no id'],
  ]);
  assert.equal($('h2#a-heading-with-no-id').length, 1);
  assert.match($('time').first().parent().text(), /^Updated 2 September 2025$/);
  assert.equal($('p:contains("The short answer")').next().text(), 'The first point.');
  assert.equal($('span:contains("Hot water")').first().text(), 'Hot water');
  assert.equal($('.prose-guide blockquote').length, 1);
  const posting = markup($).find((node) => node['@type'] === 'BlogPosting');
  assert.deepEqual([posting.datePublished, posting.dateModified], ['2025-03-14', '2025-09-02']);
});

test('a post that names no author is the business’s; one with no date has none, never the build’s', async () => {
  const $ = await render(site(), '/tips/undated/');
  const posting = markup($).find((node) => node['@type'] === 'BlogPosting');
  assert.deepEqual(posting.author, { '@type': 'Organization', '@id': 'https://www.example.com/#business', name: business.name, url: 'https://www.example.com/' });
  assert.equal($('p:contains("Written by")').first().next().find('p').first().text(), business.name);
  assert.equal('datePublished' in posting || 'dateModified' in posting, false);
  assert.equal('dateModified' in markup($).find((node) => node['@type'] === 'WebPage'), false);
  assert.equal($('time').length, 0);
  assert.match($('main, body').text(), /1 min read/);
});

test('the articles block lists every article newest first, an undated one last', async () => {
  const $ = await render(site(), '/tips/');
  assert.deepEqual($('ol li h2').map((_, el) => $(el).text()).get(), ['Post newer', 'Post older', 'Post undated']);
  assert.deepEqual($('ol li a:has(h2)').map((_, el) => $(el).attr('href')).get(), ['/tips/newer/', '/tips/older/', '/tips/undated/']);
});

test('one page lists the articles', () => {
  site();
  page('more', '/more/', { blocks: [{ type: 'articles' }] });
  assert.throws(() => defineSite({ business, settings, related: { topics: {} } }).entries(), /both list the articles: one page does/);
});

test("the capture reads a post's own dates from its markup, and none where it states none", () => {
  const dates = (html) => postDates(load(html));
  assert.deepEqual(dates('<head><meta property="article:published_time" content="2025-03-14T08:00:00+08:00"><meta property="article:modified_time" content="2025-09-02T10:00:00+08:00"></head>'), { published: '2025-03-14', updated: '2025-09-02' });
  assert.deepEqual(dates('<script type="application/ld+json">{"@graph":[{"@type":"BlogPosting","datePublished":"2024-05-01","dateModified":"2024-05-01"}]}</script>'), { published: '2024-05-01', updated: null });
  assert.deepEqual(dates('<article><time datetime="2023-11-20">20 Nov</time></article>'), { published: '2023-11-20', updated: null });
  assert.deepEqual(dates('<main><time datetime="2023-11-20">An event</time></main><script type="application/ld+json">not json</script>'), { published: null, updated: null });
});

test("check:photos lets an article author's face show by the byline and in the box, and still fails any other repeat", () => {
  const html = (attr) => `<main><img src="/images/sam.webp" ${attr}><p>Sam</p><img src="/images/sam.webp" ${attr}></main>`;
  assert.deepEqual(repeatedPhotos(html('data-author=""')).twice, []);
  assert.equal(repeatedPhotos(html('')).twice.length, 1);
});
