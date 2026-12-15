import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createJiti } from 'jiti';

import { checkPage, suburbRuns } from './check-page.mjs';

const src = fileURLToPath(new URL('../src', import.meta.url));
const schemas = await createJiti(import.meta.url, { alias: { '@': src } }).import(`${src}/lib/site-content.ts`);
const plan = {
  pages: [{ path: '/', kind: 'home' }, { path: '/drains/', kind: 'service' }, { path: '/about/', kind: 'page' }],
  redirects: [{ from: '/old-drains/', to: '/drains/#prices' }],
};
const have = new Set(['/images/drain.webp', '/resources/Price List.pdf']);
const check = (file, raw) => checkPage({ file, raw, schemas, plan, fileExists: (name) => have.has(name) });

// A service page's main body has 200 words at least: 100 under each heading here.
const TEXT = 'Text '.repeat(100).trim();
const service = (changes = {}, body = `<h2 id="what">What we clear</h2>\n\n- Drains, toilets and sinks.\n\n${TEXT} See [about us](/about/) and the [price list](/resources/Price%20List.pdf).\n\n<h2 id="prices">Prices</h2>\n\n${TEXT}\n`) => {
  const front = {
    title: 'Blocked drains', menuLabel: 'blocked drains', path: '/drains/', order: 1,
    metaTitle: 'Blocked drains in Perth | Example', metaDescription: 'Blocked drains cleared.', h1: 'Blocked drains in Perth',
    lead: 'We clear drains.', summary: 'Drains cleared.', image: '/images/drain.webp', imageAlt: 'A drain being cleared',
    sections: ['what', 'prices'], photos: [{ file: '/images/drain.webp', alt: 'A cleared drain', section: 'what' }], ...changes,
  };
  return `---\n${Object.entries(front).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')}\n---\n${body}`;
};

test('a page that keeps to the contract and the plan passes', () => {
  assert.deepEqual(check('/x/src/content/services/drains.md', service()), []);
});

test("every section has a heading, and a service page's first section, its headline, holds a list or a price", () => {
  const body = (first) => `<h2 id="what">What we clear</h2>\n\n${first} ${TEXT}\n\n<h2 id="prices">Prices</h2>\n\n${TEXT}\n`;
  const headline = "body: the first section is the page's headline: its price and what it covers, or what's included as a list and how the price works";
  assert.deepEqual(check('/x/src/content/services/drains.md', service({}, body('A drain is cleared from $180.'))), []);
  assert.deepEqual(check('/x/src/content/services/drains.md', service({}, body('We clear drains.'))), [headline]);
  const untitled = 'body: words before the first heading, a section without one: give every section an h2';
  assert.deepEqual(check('/x/src/content/services/drains.md', service({}, `Opening words.\n\n${body('- A list.\n\n')}`)), [untitled]);
  const about = `---\ntitle: About\npath: /about/\nmetaTitle: About\nmetaDescription: About us.\nh1: About us\nlead: Who we are.\nsections: [us]\n---\nOpening words.\n\n<h2 id="us">Us</h2>\n\nWords.\n`;
  assert.deepEqual(check('/x/src/content/pages/about.md', about), [untitled]);
});

test('a block may sit straight under the hero, and a person or a logo names a file that is there', () => {
  const blocks = [
    { type: 'contact', after: 'hero', title: 'Ask', text: 'Send it.', formLabel: 'A message', details: { id: 'details', title: 'Details', lines: [{ label: 'Call', key: 'phone' }] } },
    { type: 'people', after: 'what', people: [{ name: 'Sam', image: '/images/drain.webp', imageAlt: 'Sam at work' }, { name: 'Alex', image: '/images/alex.webp', imageAlt: 'Alex' }] },
    { type: 'badges', items: [{ file: '/images/badge.png', alt: 'A member' }] },
  ];
  assert.deepEqual(check('/x/src/content/services/drains.md', service({ blocks })), ['/images/alex.webp: no such file in public/ or the capture', '/images/badge.png: no such file in public/ or the capture']);
});

test("a listing page shows its products straight under the hero, and its text under them", () => {
  const listing = { ...plan, pages: plan.pages.map((page) => (page.path === '/drains/' ? { ...page, checks: ['listing-intro-above-grid'] } : page)) };
  const at = (blocks) => checkPage({ file: '/x/src/content/services/drains.md', raw: service({ blocks }), schemas, plan: listing, fileExists: (name) => have.has(name) });
  const grid = { type: 'custom', name: 'ProductList' };
  const facts = { type: 'key-facts', after: 'hero', items: ['Fast', 'Warranty', 'Local'].map((title) => ({ title, text: 'A 12-month warranty on every job.' })) };
  const first = "blocks: a listing page shows its products straight under the hero: give the custom block that lists them `after: hero`, first, and put the page's text under it";
  assert.deepEqual(at([{ ...grid, after: 'hero' }, facts]), []);
  assert.deepEqual(at([grid]), [first]);
  assert.deepEqual(at([facts, { ...grid, after: 'hero' }]), [first]);
  assert.deepEqual(at([facts]), [], 'a listing page with no custom block has no list to put first');
  assert.deepEqual(check('/x/src/content/services/drains.md', service({ blocks: [grid] })), [], 'another page places its blocks as it reads');
});

test('a person on a card has a name, maybe a role, a photo and one short line; a person with no photo needs no alt', () => {
  const people = (list) => check('/x/src/content/services/drains.md', service({ blocks: [{ type: 'people', people: list }] }));
  assert.deepEqual(people([{ name: 'Sam', role: 'Owner', image: '/images/drain.webp', imageAlt: 'Sam at work', line: 'On the tools since 2004.' }, { name: 'Jo', role: 'Office', line: 'Books the jobs.' }, { name: 'Kim' }]), []);
  assert.deepEqual(people([{ name: 'Jo', line: 'x'.repeat(121) }]), ['frontmatter "blocks.0.people.0.line": one short line: 120 characters at most, or a bio']);
  assert.deepEqual(people([{ name: 'Jo', line: 'Books the jobs.', bio: 'Jo has run the office since 2010.' }]), ['frontmatter "blocks.0.people.0": a person has a line or a bio, not both']);
  assert.deepEqual(people([{ name: 'Sam', image: '/images/drain.webp' }]), ['frontmatter "blocks.0.people.0": a person with a photo has an imageAlt']);
});

test('a badges block may stand beside a photo, which has an alt and is there', () => {
  const badges = (more) => check('/x/src/content/services/drains.md', service({ blocks: [{ type: 'badges', title: 'Licensed', items: [{ file: '/images/drain.webp', alt: 'A member' }], ...more }] }));
  assert.deepEqual(badges({ image: '/images/drain.webp', imageAlt: 'A drain being cleared', shape: '4/5', focus: 'upper' }), []);
  assert.deepEqual(badges({ image: '/images/drain.webp' }), ['frontmatter "blocks.0": a badges block with a photo has an imageAlt']);
  assert.deepEqual(badges({ image: '/images/van.webp', imageAlt: 'The van' }), ['/images/van.webp: no such file in public/ or the capture']);
});

test('each kind of slip is named', () => {
  assert.deepEqual(check('/x/src/content/services/drains.md', service({ colour: 'blue', order: 'first' })), [
    'frontmatter "order": Invalid input: expected number, received string',
    'frontmatter: Unrecognized key: "colour": colour',
  ]);
  assert.deepEqual(check('/x/src/content/services/drains.md', service({ sections: ['prices', 'what'] })), ['sections: the body has what, prices; the frontmatter lists prices, what']);
  assert.deepEqual(check('/x/src/content/services/drains.md', service({ sections: ['what'] })), ["sections: the body's h2 #prices is not listed", 'sections: the body has what; the frontmatter lists what'].slice(0, 1));
  assert.deepEqual(check('/x/src/content/services/drains.md', service({}, '## What we clear\n\nSee [old](/old-drains/) and [gone](/nowhere/).\n\n<h2 id="what">x</h2>\n<h2 id="prices">y</h2>\n')), [
    'body: the heading "What we clear" has no id: write it as <h2 id="...">',
    'link /old-drains/: the plan redirects that address: link to /drains/#prices',
    'link /nowhere/: not a page of the plan',
    "body: the first section is the page's headline: its price and what it covers, or what's included as a list and how the price works",
    "body: 4 words under the headings; a service page's main body has 200 at least (aim under 600): add plain answers a customer would ask, in general terms",
  ]);
  assert.deepEqual(
    check('/x/src/content/services/drains.md', service({ image: '/images/missing.webp', imageAlt: '', metaTitle: 'x'.repeat(61), photos: [{ file: '/images/drain.webp', alt: 'A drain', section: 'nope' }], blocks: [{ type: 'custom', name: 'Prices', after: 'nope' }] })),
    [
      'photos: /images/drain.webp names no body section "nope"',
      'blocks: no body section "nope" to put the custom block after',
      '/images/missing.webp: no alt text',
      '/images/missing.webp: no such file in public/ or the capture',
      'metaTitle: 61 characters; write to 60',
    ],
  );
  assert.deepEqual(check('/x/src/content/pages/drains.md', service()).slice(-1), ['a page of kind "service" belongs in src/content/services/']);
  assert.deepEqual(check('/x/src/content/services/other.md', service({ path: '/other/' })), ['path /other/: not a page of the plan']);
});

test("a page's own main button is the plan's, to a built page or a link the capture holds", () => {
  const store = 'https://shop.example.com/store?ref=site';
  const withShop = { ...plan, pages: [...plan.pages, { path: '/shop/', kind: 'page', action: { label: 'Shop online', href: store } }, { path: '/later/', kind: 'page', stub: true }] };
  const shop = (changes = {}) => {
    const front = { title: 'Shop', path: '/shop/', metaTitle: 'Shop | Example', metaDescription: 'Our shop.', h1: 'Shop', lead: 'What we sell.', action: { label: 'Shop online', href: store }, ...changes };
    return `---\n${Object.entries(front).filter(([, value]) => value !== undefined).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')}\n---\n`;
  };
  const checkShop = (raw, { pages = withShop, links = new Set(['shop.example.com/store']) } = {}) => checkPage({ file: '/x/src/content/pages/shop.md', raw, schemas, plan: pages, fileExists: () => true, links });
  assert.deepEqual(checkShop(shop()), []);
  assert.deepEqual(checkShop(shop({ action: undefined })), ['action: the plan gives the page its own main button ("Shop online", to https://shop.example.com/store?ref=site): set it as the plan has it']);
  assert.deepEqual(checkShop(shop(), { pages: { ...withShop, pages: withShop.pages.map(({ action, ...page }) => page) } }), ['action: the plan gives the page none']);
  assert.deepEqual(checkShop(shop(), { links: new Set() }), [`action: ${store} is not in the capture: use the business's own link, as the capture has it`]);
  const toStub = { ...withShop, pages: withShop.pages.map((page) => (page.action ? { ...page, action: { label: 'Later', href: '/later/' } } : page)) };
  assert.deepEqual(checkShop(shop({ action: { label: 'Later', href: '/later/' } }), { pages: toStub }), ['action: /later/ is a stub']);
  assert.deepEqual(checkShop(shop({ buttons: false })), ['frontmatter "buttons": a page with an action shows its buttons: drop buttons: false']);
});

test('a file that is not a page, such as data.ts, is skipped rather than failed', () => {
  const script = fileURLToPath(new URL('./check-page.mjs', import.meta.url));
  const out = execFileSync('node', [script, 'src/content/data.ts'], { encoding: 'utf8' });
  assert.match(out, /^skip src\/content\/data\.ts: not a page file/);
});

test('an article lives in articles/, keeps its own dates and author, and plans no blocks but a bare faqs', () => {
  const articlePlan = { pages: [...plan.pages, { path: '/tips/a-post/', kind: 'article' }], redirects: [] };
  const article = (changes = {}, file = '/x/src/content/articles/a-post.md') => {
    const front = {
      title: 'A post', path: '/tips/a-post/', metaTitle: 'A post | Example', metaDescription: 'A post.', h1: 'A post', lead: 'What the post says.',
      published: '2025-03-14', author: { name: 'Sam Example', role: 'Owner', image: '/images/drain.webp' }, sections: ['what'], ...changes,
    };
    const raw = `---\n${Object.entries(front).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')}\n---\n<h2 id="what">What</h2>\n\nText.\n`;
    return checkPage({ file, raw, schemas, plan: articlePlan, fileExists: (name) => have.has(name) });
  };
  assert.deepEqual(article(), []);
  assert.deepEqual(article({ updated: '2025-09-02', tag: 'Drains', takeaways: ['One point.'], blocks: [{ type: 'faqs' }], faqs: [{ q: 'Why?', a: 'Because.' }] }), []);
  assert.deepEqual(article({}, '/x/src/content/pages/a-post.md'), ['a page of kind "article" belongs in src/content/articles/']);
  assert.deepEqual(article({ published: '14/03/2025' }), ['frontmatter "published": a date, YYYY-MM-DD']);
  assert.deepEqual(article({ updated: '2025-01-01' }), ['frontmatter "updated": updated is before published']);
  assert.deepEqual(article({ published: '2999-01-01' }), ['frontmatter "published": a date after today: an article is dated as its original post is']);
  assert.deepEqual(article({ kicker: 'Tips' }), ['frontmatter: Unrecognized key: "kicker": kicker']);
  assert.match(article({ blocks: [{ type: 'cards', cards: ['/about/'] }] }).join('\n'), /an article plans no blocks but a bare faqs/);
  assert.deepEqual(article({ author: { name: 'Sam Example', image: '/images/sam.webp' } }), ['/images/sam.webp: no such file in public/ or the capture']);
});

test('no page lists more than ten of the suburbs the business claims, except the original\'s own areas page', () => {
  const names = ['Homeport', 'Northbay', 'Eastvale', 'Westhaven', 'Sampleton', 'Demo Heights', 'Testville', 'Mockford', 'Placeholder Park', 'Illustration Bay', 'Farfield', 'Outer Reach'];
  const areaPlan = { ...plan, pages: [...plan.pages, { path: '/areas/', kind: 'page' }], serviceArea: { base: 'Homeport', claimed: names.slice(1).map((name) => ({ name, source: 'x' })), areasPage: '/areas/' } };
  const sentence = `Based in Homeport, we work right across the metro area, including ${names.slice(1, 10).join(', ')}.`;
  const listed = `We cover ${names.join(', ')}.`;
  const page = (path, body, more = {}) => `---\n${Object.entries({ title: 'Areas', path, metaTitle: 'Areas | Example', metaDescription: 'Where we work.', h1: 'Where we work', lead: 'Where we work.', sections: ['where'], ...more }).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')}\n---\n<h2 id="where">Where we work</h2>\n\n${body}\n`;
  const check = (file, raw) => checkPage({ file, raw, schemas, plan: areaPlan, fileExists: () => true });
  assert.deepEqual(check('/x/src/content/pages/about.md', page('/about/', sentence)), []);
  assert.deepEqual(check('/x/src/content/pages/about.md', page('/about/', listed)), ['12 suburbs in one place (Homeport, Northbay, Eastvale, Westhaven, ...): 10 at most, and those only in the home page\'s map sentence. A list of places a page tries to rank for is keyword stuffing to Google']);
  assert.match(check('/x/src/content/pages/about.md', page('/about/', 'Text.', { blocks: [{ type: 'map', title: 'Where we work', text: listed }] })).join(), /^12 suburbs in one place/);
  assert.deepEqual(check('/x/src/content/pages/about.md', page('/about/', 'Text.', { blocks: [{ type: 'service-area', areas: names.slice(0, 3) }] })), ['blocks: a service-area block lists suburbs on the original\'s own areas page only (plan.json serviceArea.areasPage): name the areas in the home page\'s map sentence instead']);
  assert.deepEqual(check('/x/src/content/pages/areas.md', page('/areas/', listed, { blocks: [{ type: 'service-area', areas: names }] })), []);
  // A list in Markdown is one place; names are whole words, so Northbayside is not Northbay.
  assert.equal(suburbRuns({}, names.map((name) => `- ${name}`).join('\n'), names).length, 1);
  assert.deepEqual(suburbRuns({}, `${names.slice(0, 10).join(', ')} and Northbayside`, names), []);
});

test('a key-facts strip holds exactly three facts, each a short title and one line, with an icon of the set', () => {
  const facts = (items, more = {}) => check('/x/src/content/services/drains.md', service({ blocks: [{ type: 'key-facts', after: 'hero', items, ...more }] }));
  const fact = (title, more = {}) => ({ icon: 'clock', title, text: 'Most drains cleared the same visit.', ...more });
  assert.deepEqual(facts([fact('Cleared fast'), fact('Camera first', { icon: undefined }), fact('Licensed')]), []);
  assert.deepEqual(facts([fact('Cleared fast'), fact('Licensed')]), ['frontmatter "blocks.0.items": exactly three key facts']);
  assert.deepEqual(facts([fact('x'.repeat(41)), fact('Camera first'), fact('Licensed')]), ['frontmatter "blocks.0.items.0.title": a short title: 40 characters at most']);
  assert.match(facts([fact('Cleared fast', { icon: 'rocket' }), fact('Camera first'), fact('Licensed')])[0], /^frontmatter "blocks\.0\.items\.0\.icon": /);
});

test('a price, time, fee, warranty or suburb in an FAQ answer is on the page too, as the answers are folded', () => {
  const areaPlan = { ...plan, serviceArea: { base: 'Homeport', claimed: [{ name: 'Eastvale', source: 'x' }] } };
  const page = (answer, body = `<h2 id="what">What we clear</h2>\n\n- Drains, toilets and sinks.\n\n${TEXT}\n\n<h2 id="prices">Prices</h2>\n\n${TEXT}\n`, more = {}) =>
    checkPage({ file: '/x/src/content/services/drains.md', raw: service({ faqs: [{ q: 'How much?', a: answer }], ...more }, body), schemas, plan: areaPlan, fileExists: (name) => have.has(name) });
  assert.deepEqual(page('Call out is $99, and most jobs take one to two hours, with a 12-month warranty, in Eastvale too.'), [
    'faqs: "How much?" says $99, 2 hours, 12 months, warranty, Eastvale, which the page shows nowhere else: say it on the page too, as a folded answer hides it',
  ]);
  const shown = `<h2 id="what">What we clear</h2>\n\nCall-out $99; most jobs take 1–2 hours, in Eastvale.\n\n<h2 id="prices">Prices</h2>\n\n${TEXT} ${TEXT}\n`;
  assert.deepEqual(page('Call out is $99, and most jobs take one to two hours, with a 12-month warranty, in Eastvale too.', shown, { blocks: [{ type: 'key-facts', after: 'hero', items: ['Fast', 'Warranty', 'Local'].map((title) => ({ title, text: 'A 12-month warranty on every job.' })) }] }), []);
  assert.deepEqual(page('Usually, yes: ask us.'), []);
});

test("a service page's main body has 200 words at least, its headings and questions not counted; no upper limit", () => {
  const body = (words) => `<h2 id="what">What we clear and how</h2>\n\n${'Text '.repeat(words).trim()}\n\n<h2 id="prices">Prices</h2>\n`;
  const short = (problems) => problems.filter((line) => /^body: \d+ words/.test(line));
  assert.deepEqual(short(check('/x/src/content/services/drains.md', service({}, body(200)))), []);
  assert.deepEqual(short(check('/x/src/content/services/drains.md', service({}, body(2000)))), [], 'none on the upper end');
  const faqs = [{ q: 'How long?', a: 'Text '.repeat(300) }];
  assert.match(short(check('/x/src/content/services/drains.md', service({ faqs }, body(199))))[0], /^body: 199 words under the headings/);
  // Another page has no floor.
  const about = `---\ntitle: About\npath: /about/\nmetaTitle: About\nmetaDescription: About.\nh1: About\nlead: About.\nsections: [what]\n---\n<h2 id="what">What</h2>\n\nText.\n`;
  assert.deepEqual(short(check('/x/src/content/pages/about.md', about)), []);
});

test('the map sentence names each place once', () => {
  const areaPlan = { ...plan, serviceArea: { base: 'Homeport', claimed: ['Eastvale', 'Westhaven', 'Farfield'].map((name) => ({ name, source: 'x' })) } };
  const map = (text) => checkPage({ file: '/x/src/content/services/drains.md', raw: service({ blocks: [{ type: 'map', title: 'Where we work', text }] }), schemas, plan: areaPlan, fileExists: (name) => have.has(name) });
  assert.deepEqual(map('Based in Homeport, we clear drains from Eastvale to Farfield, including Westhaven.'), []);
  assert.deepEqual(map('Based in Homeport, we clear drains from Eastvale to Farfield, including Westhaven, Farfield and Eastvale.'), [
    'blocks: the map sentence names Eastvale, Farfield twice: name each place once, leaving out of "including" any the base or the region\'s words name',
  ]);
});

test("the template's example service pages pass, as writers read them as models", () => {
  const template = fileURLToPath(new URL('..', import.meta.url));
  const pages = ['blocked-drains', 'gas-fitting', 'hot-water-systems'].map((name) => `src/content/services/${name}.md`);
  const printed = execFileSync('node', ['scripts/check-page.mjs', ...pages], { cwd: template, encoding: 'utf8' });
  assert.equal(printed.trim().split('\n').filter((line) => line.startsWith('ok ')).length, 3, printed);
});

test('a service page shows one picture in its body besides the hero', () => {
  assert.deepEqual(check('/x/src/content/services/drains.md', service({ photos: [] })), ["photos: a service page shows one picture in its body besides the hero, of its section's subject: the plan's photo, or its art"]);
});
