import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { load } from 'cheerio';
import { createJiti } from 'jiti';
import { renderToStaticMarkup } from 'react-dom/server';

const src = fileURLToPath(new URL('../src', import.meta.url));
// The contract reads src/content/ under the working folder, so each test writes its site there.
const root = mkdtempSync(join(tmpdir(), 'page-action-'));
process.chdir(root);
const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
const { defineSite } = await jiti.import(`${src}/lib/site-content.ts`);
const { contentRoutes } = await jiti.import(`${src}/components/site/SitePages.tsx`);
const { BUTTON } = await jiti.import(`${src}/components/site/buttons.ts`);
const example = await jiti.import(`${src}/content/business.ts`);

// A salon that takes bookings online, with one number: Book online filled, Call outlined.
const business = { ...example.business, reviews: undefined, phones: undefined, bookingUrl: 'https://book.example.com/salon', bookingAction: undefined };
const settings = { nav: [], footer: { blurb: '', columns: [] }, services: { kicker: '' }, panel: { title: 'Talk to us' }, enquiry: { title: 'Ask us', text: 'Ask anything.' } };
const STORE = 'https://shop.example.com/store?ref=site';

function site(pages) {
  rmSync(join(root, 'src'), { recursive: true, force: true });
  mkdirSync(join(root, 'src/content/pages'), { recursive: true });
  for (const [path, extra] of Object.entries({ '/': { image: '/images/home.webp', imageAlt: 'The salon', kicker: 'Skin care' }, ...pages })) {
    const name = path === '/' ? 'home' : path.split('/').filter(Boolean).pop();
    const front = { title: name, path, metaTitle: name, metaDescription: `${name}.`, h1: name, lead: `${name}.`, sections: path === '/' ? undefined : ['what'], ...extra };
    const yaml = Object.entries(front).filter(([, value]) => value !== undefined).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n');
    writeFileSync(join(root, 'src/content/pages', `${name}.md`), `---\n${yaml}\n---\n${path === '/' ? '' : '<h2 id="what">What we stock</h2>\n\nWords.\n'}`);
  }
  return defineSite({ business, settings, related: { topics: {} } });
}

async function buttons(made, path) {
  const page = await contentRoutes(made).Page({ params: Promise.resolve({ path: path.split('/').filter(Boolean) }) });
  const $ = load(renderToStaticMarkup(page));
  const kind = (el) => Object.entries(BUTTON).find(([, classes]) => classes === $(el).attr('class'))?.[0] ?? 'not a button';
  const row = (selector) => $(selector).find('a').filter((_, el) => kind(el) !== 'not a button').map((_, el) => `${$(el).text().replace(/\s+/g, ' ').trim()} ${kind(el)}${/^https?:/.test($(el).attr('href')) && $(el).attr('target') === '_blank' ? ' (new tab)' : ''}`).get();
  return { hero: row('[data-area="hero"]'), panel: row('aside'), enquiry: row('[data-area="enquiry"]'), bar: row('[data-area="bar"]'), store: $(`a[href="${STORE}"]`).length };
}

test("a page's own action leads every button row on it, and takes booking's place in the phone's bar", async () => {
  const made = site({ '/shop/': { action: { label: 'Shop online', href: STORE } }, '/about/': {} });
  assert.deepEqual(await buttons(made, '/shop/'), {
    hero: ['Shop online primary (new tab)', 'Book online secondary (new tab)', 'Call 0491 570 156 secondary'],
    panel: ['Shop online onDarkPrimary (new tab)', 'Book online onDark (new tab)', 'Call 0491 570 156 onDark'],
    enquiry: ['Shop online onDarkPrimary (new tab)', 'Book online onDark (new tab)'],
    bar: ['Call secondary', 'Shop online primary (new tab)'],
    store: 4,
  });
  assert.deepEqual(await buttons(made, '/about/'), {
    hero: ['Book online primary (new tab)', 'Call 0491 570 156 secondary'],
    panel: ['Book online onDarkPrimary (new tab)', 'Call 0491 570 156 onDark'],
    enquiry: ['Book online onDarkPrimary (new tab)'],
    bar: ['Call secondary', 'Book online primary (new tab)'],
    store: 0,
  });
});

test('an action to a page of the site stays in the tab, and the bar may take shorter words', async () => {
  const made = site({ '/gift-cards/': { action: { label: 'Buy a gift card online', barLabel: 'Gift cards', href: '/shop/#cards' } }, '/shop/': {} });
  const { hero, bar } = await buttons(made, '/gift-cards/');
  assert.deepEqual(hero, ['Buy a gift card online primary', 'Book online secondary (new tab)', 'Call 0491 570 156 secondary']);
  assert.deepEqual(bar, ['Call secondary', 'Gift cards primary']);
});

test('the contract fails an action to no page of the site, one with its buttons turned off, and one too long for the bar', () => {
  assert.throws(() => site({ '/shop/': { action: { label: 'Shop online', href: '/store/' } } }).entries(), { message: /\/shop\/: links \/store\/, no page of the site/ });
  assert.throws(() => site({ '/shop/': { action: { label: 'Shop online', href: STORE }, buttons: false } }).entries(), /a page with an action shows its buttons/);
  assert.throws(() => site({ '/shop/': { action: { label: 'Shop our skincare online', href: STORE } } }).entries(), /the phone's bottom bar fits 16 characters: give a shorter barLabel/);
});

test("a page's formDefaults fill the contact block's form as they fill the enquiry band's", async () => {
  const form = example.business.enquiryForm;
  const contact = { type: 'contact', id: 'ask', after: 'hero', title: 'Ask us', text: 'Send it.', formLabel: 'A message', details: { id: 'details', title: 'Details', lines: [{ label: 'Call', key: 'phone' }] } };
  const made = site({ '/contact/': { blocks: [contact], formDefaults: { job: 'Gas fitting' } } });
  const page = await contentRoutes(made).Page({ params: Promise.resolve({ path: ['contact'] }) });
  const $ = load(renderToStaticMarkup(page));
  const chosen = $('select[name="job"]').map((_, el) => $(el).find('option[selected]').text()).get();
  assert.ok(form.fields.some((field) => field.name === 'job'), 'the example form has a job field');
  assert.deepEqual(chosen, ['Gas fitting', 'Gas fitting']);
});
