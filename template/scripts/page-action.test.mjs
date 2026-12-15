import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { load } from 'cheerio';
import { createJiti } from 'jiti';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = fileURLToPath(new URL('../src', import.meta.url));
// The contract reads src/content/ under the working folder, so each test writes its site there.
const root = mkdtempSync(join(tmpdir(), 'page-action-'));
process.chdir(root);
const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
const { defineSite } = await jiti.import(`${src}/lib/site-content.ts`);
const { contentRoutes, homeRoute } = await jiti.import(`${src}/components/site/SitePages.tsx`);
const { BUTTON } = await jiti.import(`${src}/components/site/buttons.ts`);
const example = await jiti.import(`${src}/content/business.ts`);

// A salon that takes bookings online, with one number: Book online filled, Call outlined.
const business = { ...example.business, reviews: undefined, phones: undefined, bookingUrl: 'https://book.example.com/salon', bookingAction: undefined };
const settings = { nav: [], footer: { blurb: '', columns: [] }, services: { kicker: '' }, panel: { title: 'Talk to us' }, enquiry: { title: 'Ask us', text: 'Ask anything.' } };
const STORE = 'https://shop.example.com/store?ref=site';

function site(pages, more = {}) {
  rmSync(join(root, 'src'), { recursive: true, force: true });
  mkdirSync(join(root, 'src/content/pages'), { recursive: true });
  for (const [path, extra] of Object.entries({ '/': { image: '/images/home.webp', imageAlt: 'The salon', kicker: 'Skin care' }, ...pages })) {
    const name = path === '/' ? 'home' : path.split('/').filter(Boolean).pop();
    const front = { title: name, path, metaTitle: name, metaDescription: `${name}.`, h1: name, lead: `${name}.`, sections: path === '/' ? undefined : ['what'], ...extra };
    const yaml = Object.entries(front).filter(([, value]) => value !== undefined).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n');
    writeFileSync(join(root, 'src/content/pages', `${name}.md`), `---\n${yaml}\n---\n${path === '/' ? '' : '<h2 id="what">What we stock</h2>\n\nWords.\n'}`);
  }
  return defineSite({ business, settings: { ...settings, ...more }, related: { topics: {} } });
}

async function buttons(made, path) {
  const page = await contentRoutes(made).Page({ params: Promise.resolve({ path: path.split('/').filter(Boolean) }) });
  const $ = load(renderToStaticMarkup(page));
  const kind = (el) => Object.entries(BUTTON).find(([, classes]) => classes === $(el).attr('class'))?.[0] ?? 'not a button';
  const row = (selector) => $(selector).find('a').filter((_, el) => kind(el) !== 'not a button').map((_, el) => `${$(el).text().replace(/\s+/g, ' ').trim()} ${kind(el)}${/^https?:/.test($(el).attr('href')) && $(el).attr('target') === '_blank' ? ' (new tab)' : ''}`).get();
  return { hero: row('[data-area="hero"]'), panel: row('aside'), enquiry: row('[data-area="enquiry"]'), floating: floating($), store: $(`a[href="${STORE}"]`).length };
}

/** The phone's floating buttons: each one's words, and `(new tab)` where it opens one. */
function floating($) {
  return $('[data-area="floating-action"]').map((_, el) => `${$(el).text().trim()}${$(el).attr('target') === '_blank' ? ' (new tab)' : ''}`).get();
}

test("a page's own action leads every button row on it, and takes booking's place in the phone's floating button", async () => {
  const made = site({ '/shop/': { action: { label: 'Shop online', href: STORE } }, '/about/': {} });
  assert.deepEqual(await buttons(made, '/shop/'), {
    hero: ['Shop online primary (new tab)', 'Book online secondary (new tab)', 'Call 0491 570 156 secondary'],
    panel: ['Shop online onDarkPrimary (new tab)', 'Book online onDark (new tab)', 'Call 0491 570 156 onDark'],
    enquiry: ['Shop online onDarkPrimary (new tab)', 'Book online onDark (new tab)'],
    floating: ['Shop online (new tab)'],
    store: 4,
  });
  assert.deepEqual(await buttons(made, '/about/'), {
    hero: ['Book online primary (new tab)', 'Call 0491 570 156 secondary'],
    panel: ['Book online onDarkPrimary (new tab)', 'Call 0491 570 156 onDark'],
    enquiry: ['Book online onDarkPrimary (new tab)'],
    floating: ['Book online (new tab)'],
    store: 0,
  });
});

test('an action to a page of the site stays in the tab, its words whole on the floating button', async () => {
  const made = site({ '/gift-cards/': { action: { label: 'Buy a gift card online', href: '/shop/#cards' } }, '/shop/': {} });
  const { hero, floating } = await buttons(made, '/gift-cards/');
  assert.deepEqual(hero, ['Buy a gift card online primary', 'Book online secondary (new tab)', 'Call 0491 570 156 secondary']);
  assert.deepEqual(floating, ['Buy a gift card online']);
});

test('the contract fails an action to no page of the site, and one with its buttons turned off', () => {
  assert.throws(() => site({ '/shop/': { action: { label: 'Shop online', href: '/store/' } } }).entries(), { message: /\/shop\/: links \/store\/, no page of the site/ });
  assert.throws(() => site({ '/shop/': { action: { label: 'Shop online', href: STORE }, buttons: false } }).entries(), /a page with an action shows its buttons/);
});

test("the phone's one floating button is the site's main action, Call staying in the header, even where Call leads", async () => {
  const { FLOATING_HIDES } = await jiti.import(`${src}/components/site/FloatingAction.tsx`);
  const page = async (made, path) => load(renderToStaticMarkup(await contentRoutes(made).Page({ params: Promise.resolve({ path: path.split('/').filter(Boolean) }) })));
  const quote = { ...business, bookingUrl: '/contact/#enquiry', bookingAction: { label: 'Get a free quote', icon: 'quote', callFirst: true } };
  const made = defineSite({ business: quote, settings, related: { topics: {} } });
  site({ '/contact/': {} });
  let $ = await page(made, '/contact/');
  const button = $('[data-area="floating-action"]');
  assert.deepEqual(floating($), ['Get a free quote'], 'one button, and no Call beside it');
  assert.equal(button.attr('href'), '#enquiry', "the page's own enquiry band");
  assert.equal(button.find('svg use').attr('href').split('#')[1], 'quote');
  assert.equal($('a[href^="tel:"]').filter((_, el) => $(el).closest('[data-area="floating-action"]').length > 0).length, 0);
  // Hidden until its script has looked; the page's hero and enquiry band are what it watches.
  assert.equal(button.attr('data-hidden'), '');
  assert.match(button.attr('class'), /max-lg:data-hidden:not-aria-expanded:invisible/);
  assert.match(button.attr('class'), /min-h-\[var\(--tap-min\)\]/);
  assert.match(button.attr('class'), /motion-reduce:transition-none/);
  assert.match(button.attr('class'), /lg:hidden/);
  assert.ok($(FLOATING_HIDES).filter('[data-area="hero"]').length && $(FLOATING_HIDES).filter('[data-area="enquiry"]').length, 'the hero and the enquiry band are marked');
  // No booking link: the header's "Contact us".
  $ = await page(defineSite({ business: { ...business, bookingUrl: undefined }, settings, related: { topics: {} } }), '/contact/');
  assert.deepEqual(floating($), ['Contact us']);
  assert.equal($('[data-area="floating-action"]').attr('href'), '#enquiry');
});

test("on a page that draws its own enquiry form, the booking button jumps to it; elsewhere, and to an outside system, it goes where it went", async () => {
  const quote = { ...business, bookingUrl: '/contact/#enquiry', bookingAction: { label: 'Get a quote', icon: 'quote' } };
  const contact = { type: 'contact', id: 'ask', after: 'hero', title: 'Ask us', text: 'Send it.', formLabel: 'A message', details: { id: 'details', title: 'Details', lines: [{ label: 'Call', key: 'phone' }] } };
  site({ '/contact/': { blocks: [contact], enquiry: false }, '/about/': {}, '/team/': { enquiry: false }, '/hire/': { enquiry: { id: 'hire-form' } } });
  mkdirSync(join(root, 'src/content/services'), { recursive: true });
  writeFileSync(join(root, 'src/content/services/facials.md'), '---\ntitle: Facials\nmenuLabel: facials\norder: 1\nsummary: Facials.\npath: /facials/\nmetaTitle: Facials\nmetaDescription: Facials.\nh1: Facials\nlead: Facials.\nsections: [what]\n---\n<h2 id="what">What</h2>\n\nWords.\n');
  const hrefs = async (made, path) => {
    const $ = load(renderToStaticMarkup(await contentRoutes(made).Page({ params: Promise.resolve({ path: path.split('/').filter(Boolean) }) })));
    const to = (selector) => $(selector).find('a').filter((_, el) => $(el).text().includes('Get a quote') || $(el).text().includes('Book online')).map((_, el) => $(el).attr('href')).get();
    const floatingHref = $('[data-area="floating-action"]').attr('href');
    return { hero: to('[data-area="hero"]'), panel: to('aside'), floating: floatingHref, form: floatingHref.startsWith('#') ? $(floatingHref).find('form').length : 0 };
  };
  const made = defineSite({ business: quote, settings, related: { topics: {} } });
  // A service page: its hero, its panel and the floating button jump to the band at its foot, whose form is there.
  assert.deepEqual(await hrefs(made, '/facials/'), { hero: ['#enquiry'], panel: ['#enquiry'], floating: '#enquiry', form: 1 });
  assert.deepEqual(await hrefs(made, '/about/'), { hero: ['#enquiry'], panel: ['#enquiry'], floating: '#enquiry', form: 1 });
  // The band's own id; a contact block's id.
  assert.equal((await hrefs(made, '/hire/')).floating, '#hire-form');
  assert.deepEqual((await hrefs(made, '/contact/')).floating, '#ask');
  // No form on the page: the site-wide link.
  assert.deepEqual(await hrefs(made, '/team/'), { hero: ['/contact/#enquiry'], panel: ['/contact/#enquiry'], floating: '/contact/#enquiry', form: 0 });
  // An outside booking system stays as it is, on a page with a form too.
  const outside = defineSite({ business, settings, related: { topics: {} } });
  assert.deepEqual(await hrefs(outside, '/facials/'), { hero: ['https://book.example.com/salon'], panel: ['https://book.example.com/salon'], floating: 'https://book.example.com/salon', form: 0 });
  // The header is the site's, the same on every page: the site-wide link.
  const { BusinessHeader } = await jiti.import(`${src}/components/site/BusinessHeader.tsx`);
  const header = load(renderToStaticMarkup(createElement(BusinessHeader, { business: quote, nav: [] })));
  assert.ok(header('a').filter((_, el) => header(el).text().includes('Get a quote')).map((_, el) => header(el).attr('href')).get().every((href) => href === '/contact/#enquiry'));
});

test("a site with a chat floats the chat button alone: no main action beside it, the floating button's look and hiding", async () => {
  const { ChatButton } = await jiti.import(`${src}/components/site/ChatButton.tsx`);
  const chat = { provider: 'Chat button', label: 'Chat' };
  site({ '/contact/': {} });
  const made = defineSite({ business: { ...business, chat }, settings, related: { topics: {} } });
  const $ = load(renderToStaticMarkup(await contentRoutes(made).Page({ params: Promise.resolve({ path: ['contact'] }) })));
  assert.deepEqual(floating($), [], 'no FloatingAction on a chat site');
  const button = load(renderToStaticMarkup(createElement(ChatButton, { business: { ...business, chat } })))('[data-area="chat"] button');
  assert.equal(button.text(), 'Chat');
  assert.equal(button.attr('aria-expanded'), 'false');
  // Hidden until hideOver has looked, as FloatingAction is; never hidden while open, nor on a desktop.
  assert.equal(button.attr('data-hidden'), '');
  assert.match(button.attr('class'), /max-lg:data-hidden:not-aria-expanded:invisible/);
  assert.doesNotMatch(button.attr('class'), /lg:hidden/);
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

test("the home hero shows one badge alone on a card: the one heroBadge names, else the footer's first, its caption the alt", async () => {
  // The home page draws its photo and the badge at their true sizes, so the files are there.
  mkdirSync(join(root, 'public/images'), { recursive: true });
  for (const file of ['hero.png', 'badge-member.png', 'badge-award.png']) cpSync(fileURLToPath(new URL(`../public/images/${file}`, import.meta.url)), join(root, 'public/images', file));
  const member = { file: '/images/badge-member.png', alt: 'Trade group member', href: 'https://www.example.com/group' };
  const award = { file: '/images/badge-award.png', alt: 'Safety award' };
  const home = (extra = {}) => ({ '/': { image: '/images/hero.png', imageAlt: 'The salon', kicker: 'Skin care', ...extra } });
  // Each card: where it sits (its classes), its badge's alt, and any words shown (none).
  const hero = async (made) => {
    const $ = load(renderToStaticMarkup(homeRoute(made).Page()));
    return $('[data-area="hero"] [data-badges]')
      .map((_, ul) => {
        const card = $(ul).parent().parent();
        return { at: card.attr('class').split(' ').filter((c) => /^(absolute|bottom-|-?left-|-?right-|translate-)/.test(c)).join(' '), badge: $(ul).find('img').attr('alt'), caption: card.find('p').text() };
      })
      .get();
  };
  const both = { footer: { ...settings.footer, badges: { items: [member] } }, enquiry: { ...settings.enquiry, badges: { label: 'Member of', items: [member, award] } } };
  // One card on the phone's strip, one over the desktop photo's bottom edge; both at the left by default.
  assert.deepEqual(await hero(site(home(), both)), [
    { at: 'absolute bottom-xs left-xs', badge: 'Trade group member', caption: '' },
    { at: 'absolute bottom-0 translate-y-1/2 -left-xl', badge: 'Trade group member', caption: '' },
  ]);
  const named = await hero(site(home({ heroBadge: { file: award.file, caption: 'Safety award 2024' } }), both));
  assert.deepEqual(named.map((card) => [card.badge, card.caption]), [['Safety award 2024', ''], ['Safety award 2024', '']]);
  // A photo whose subject is left of centre keeps the card on the right.
  assert.deepEqual((await hero(site(home({ imageFocus: '30% 50%' }), both))).map((card) => card.at), ['absolute bottom-xs right-xs', 'absolute bottom-0 translate-y-1/2 -right-m']);
  assert.deepEqual(await hero(site(home({ heroBadge: false }), both)), [], 'heroBadge: false leaves it out');
  assert.deepEqual(await hero(site(home())), [], 'no badges, no card');
  await assert.rejects(async () => hero(site(home({ heroBadge: { file: '/images/badge-none.png' } }), both)), /heroBadge names \/images\/badge-none.png, none of the site's badges/);
});

test("a service page wears the home hero under its breadcrumbs, with home's badge and no word but the number on Call", async () => {
  const member = { file: '/images/badge-member.png', alt: 'Trade group member' };
  const made = site({ '/': { image: '/images/hero.png', imageAlt: 'The salon', kicker: 'Skin care' } }, { footer: { ...settings.footer, badges: { items: [member] } }, services: { kicker: 'Treatments', crumb: { name: 'Treatments', path: '/treatments/' } } });
  mkdirSync(join(root, 'src/content/services'), { recursive: true });
  writeFileSync(join(root, 'src/content/services/facials.md'), '---\ntitle: Facials\nmenuLabel: facials\norder: 1\nsummary: Facials.\npath: /treatments/facials/\nmetaTitle: Facials\nmetaDescription: Facials.\nh1: Facials & peels\nlead: Facials.\nimage: /images/hero.png\nimageAlt: A facial\nsections: [what]\n---\n<h2 id="what">What</h2>\n\nWords.\n');
  const $ = load(renderToStaticMarkup(await contentRoutes(made).Page({ params: Promise.resolve({ path: ['treatments', 'facials'] }) })));
  const hero = $('[data-area="hero"]');
  assert.equal(hero.prev().find('a[href="/treatments/"]').length, 1, 'the breadcrumbs sit right above it');
  assert.ok(hero.hasClass('hero-bg'), 'the home hero');
  assert.equal(hero.find('h1').text(), 'Facials & peels');
  assert.deepEqual(hero.find('[data-badges] img').map((_, img) => $(img).attr('alt')).get(), ['Trade group member', 'Trade group member']);
  const call = hero.find('a[href^="tel:"]');
  assert.equal(call.find('.sr-only').text().trim(), 'Call');
  assert.equal(call.clone().find('.sr-only').remove().end().text().trim(), business.phone.replace(/ /g, ' '));
});

test('a video block sets its words beside a video that loads nothing from YouTube until tapped, and needs the frame allowed', async () => {
  const video = { type: 'video', id: 'watch', after: 'what', title: 'A customer on her new kitchen', youtube: 'AbCdEfGh_12', videoTitle: 'Our customer Mia', paragraphs: ['Mia tells how her kitchen went.'], quote: 'They left it spotless.', cite: 'Mia, Northbank', link: { label: 'Get a quote', href: '/' } };
  const made = site({ '/kitchens/': { blocks: [video] } }, { loads: { frames: ['https://www.youtube-nocookie.com'], images: ['https://i.ytimg.com'] } });
  const page = await contentRoutes(made).Page({ params: Promise.resolve({ path: ['kitchens'] }) });
  const $ = load(renderToStaticMarkup(page));
  const band = $('section#watch');
  assert.equal(band.find('h2').text(), 'A customer on her new kitchen');
  assert.equal(band.find('blockquote').text(), '“They left it spotless.”');
  assert.equal(band.find('button[aria-label="Play video: Our customer Mia"]').length, 1);
  assert.equal(band.find('iframe').length, 0, 'no frame before a tap');
  assert.equal(band.find('button svg path[fill="#f00"]').length, 1, "YouTube's own play button");
  assert.ok(band.find('.md\\:order-first').length, 'the first picture of the page on the left on a desktop');
  assert.equal(band.find('a[href="https://www.youtube.com/watch?v=AbCdEfGh_12"]').text(), 'Watch on YouTube');
  assert.equal(band.find('img[src="https://i.ytimg.com/vi/AbCdEfGh_12/hqdefault.jpg"]').length, 1, "the video's own still, where the block has no photo");
  assert.throws(() => site({ '/kitchens/': { blocks: [video] } }, { loads: { frames: ['https://www.youtube-nocookie.com'] } }).entries(), /add it to data\.ts loads\.images, or give the block an image/);
  assert.throws(() => site({ '/kitchens/': { blocks: [video] } }).entries(), /a video block plays from https:\/\/www\.youtube-nocookie\.com: add it to data\.ts loads\.frames/);
});

test('a service page opens with its pictured sections across the page, then the rest beside the call panel', async () => {
  const made = site({}, { services: { kicker: 'Treatments' } });
  mkdirSync(join(root, 'src/content/services'), { recursive: true });
  const page = (photos) =>
    writeFileSync(
      join(root, 'src/content/services/facials.md'),
      `---\ntitle: Facials\nmenuLabel: facials\norder: 1\nsummary: Facials.\npath: /facials/\nmetaTitle: Facials\nmetaDescription: Facials.\nh1: Facials\nlead: Facials.\nsections: [what, how, cost]\nphotos:\n${photos.map((s) => `  - file: /images/hero.png\n    alt: A facial\n    section: ${s}\n`).join('')}---\nOpening words.\n\n<h2 id="what">What</h2>\n\nWords.\n\n<h2 id="how">How</h2>\n\nWords.\n\n<h2 id="cost">Cost</h2>\n\nWords.\n`,
    );
  page(['what', 'how']);
  const $ = load(renderToStaticMarkup(await contentRoutes(made).Page({ params: Promise.resolve({ path: ['facials'] }) })));
  const splits = $('section').filter((_, s) => $(s).find('h2').length === 1 && $(s).find('img[alt="A facial"]').length === 1);
  assert.deepEqual(splits.map((_, s) => $(s).find('h2').attr('id')).get(), ['what', 'how']);
  assert.deepEqual(splits.map((_, sp) => ($(sp).find('.md\\:order-first').length ? 'left' : 'right')).get(), ['left', 'right'], 'the first picture on the left, the next on the right');
  const panelled = $('aside').closest('section');
  assert.deepEqual(panelled.find('h2[id]').map((_, h) => $(h).attr('id')).get(), ['cost'], 'the words-only section beside the panel');
  const late = site({}, { services: { kicker: 'Treatments' } });
  mkdirSync(join(root, 'src/content/services'), { recursive: true });
  page(['what', 'cost']);
  assert.throws(() => late.entries(), /section 'cost' has a picture but follows a section without one/);
});

test("the enquiry band shows every badge of the business: its own, then the footer's, each once", async () => {
  const seal = { file: '/images/badge-award.png', alt: '45 years of service' };
  const strip = { file: '/images/badge-member.png', alt: 'Our suppliers' };
  const made = site({ '/kitchens/': {} }, { footer: { ...settings.footer, badges: { items: [strip, seal] } }, enquiry: { ...settings.enquiry, badges: { label: 'Since 1980', items: [seal] } } });
  const $ = load(renderToStaticMarkup(await contentRoutes(made).Page({ params: Promise.resolve({ path: ['kitchens'] }) })));
  const band = $('[data-area="enquiry"]');
  assert.deepEqual(band.find('[data-badges] img').map((_, img) => $(img).attr('alt')).get(), ['45 years of service', 'Our suppliers']);
  assert.equal(band.text().includes('Since 1980'), false, "no label, as the enquiry band's own are not all");
});

test('the pictures of the bands beside words alternate down the page, the first on the left, whatever lies between', async () => {
  const pictures = ['hero.png', 'team.png', 'van.png', 'owner.png', 'badge-member.png'];
  const sides = ($, ids) => ids.map((id) => ($(`#${id}`).closest('section').find('.md\\:order-first').length ? 'left' : 'right'));
  const loads = { loads: { frames: ['https://www.youtube-nocookie.com'], images: ['https://i.ytimg.com'] } };
  const video = { type: 'video', id: 'watch', title: 'A job', youtube: 'AbCdEfGh_12', videoTitle: 'A job', paragraphs: ['Words.'] };
  const about = { type: 'split', id: 'about', title: 'About us', paragraphs: ['Words.'], image: '/images/team.png', imageAlt: 'The team' };

  // A fixed page: a split, the reviews (no picture: no turn), a video, a badges band with a photo, one person with a bio.
  const blocks = [
    about,
    { type: 'reviews', id: 'reviews' },
    video,
    { type: 'badges', id: 'proof', title: 'Members', items: [{ file: '/images/badge-member.png', alt: 'Member' }], image: '/images/van.png', imageAlt: 'The van' },
    { type: 'people', id: 'owner', title: 'The owner', people: [{ name: 'Sam', image: '/images/owner.png', imageAlt: 'Sam', bio: 'Sam runs the business.' }] },
  ];
  const made = site({ '/about/': { blocks } }, loads);
  mkdirSync(join(root, 'public/images'), { recursive: true });
  for (const file of pictures) cpSync(fileURLToPath(new URL(`../public/images/${file}`, import.meta.url)), join(root, 'public/images', file));
  let $ = load(renderToStaticMarkup(await contentRoutes(made).Page({ params: Promise.resolve({ path: ['about'] }) })));
  const owner = $('#owner img').closest('li').find('img');
  assert.deepEqual([...sides($, ['about', 'watch', 'proof']), owner.hasClass('md:order-last') ? 'right' : 'left'], ['left', 'right', 'left', 'right']);

  // A service page: its pictured section, then the video, then a split: left, right, left.
  const service = site({}, { ...loads, services: { kicker: 'Treatments' } });
  mkdirSync(join(root, 'src/content/services'), { recursive: true });
  writeFileSync(
    join(root, 'src/content/services/facials.md'),
    `---\ntitle: Facials\nmenuLabel: facials\norder: 1\nsummary: Facials.\npath: /facials/\nmetaTitle: Facials\nmetaDescription: Facials.\nh1: Facials\nlead: Facials.\nsections: [what, cost]\nphotos:\n  - file: /images/hero.png\n    alt: A facial\n    section: what\nblocks: ${JSON.stringify([{ ...video, after: 'what' }, about])}\n---\n<h2 id="what">What</h2>\n\nWords.\n\n<h2 id="cost">Cost</h2>\n\nWords.\n`,
  );
  $ = load(renderToStaticMarkup(await contentRoutes(service).Page({ params: Promise.resolve({ path: ['facials'] }) })));
  assert.deepEqual(sides($, ['what', 'watch', 'about']), ['left', 'right', 'left']);
});

test("a service page's order is fixed: hero, key facts, headline, reviews, video, pictured sections, then the column", async () => {
  const loads = { loads: { frames: ['https://www.youtube-nocookie.com'], images: ['https://i.ytimg.com'] } };
  const made = site({}, { ...loads, services: { kicker: 'Treatments' } });
  mkdirSync(join(root, 'src/content/services'), { recursive: true });
  mkdirSync(join(root, 'public/images'), { recursive: true });
  for (const file of ['hero.png', 'van.png']) cpSync(fileURLToPath(new URL(`../public/images/${file}`, import.meta.url)), join(root, 'public/images', file));
  // The writer lists the video first and the reviews last, after the wrong sections: the template moves them.
  const blocks = [
    { type: 'video', id: 'watch', after: 'more', title: 'A job', youtube: 'AbCdEfGh_12', videoTitle: 'A job', paragraphs: ['Words.'] },
    { type: 'key-facts', after: 'hero', items: [1, 2, 3].map((n) => ({ title: `Fact ${n}`, text: 'A line.' })) },
    { type: 'reviews', id: 'reviews' },
  ];
  const photo = (file, section, caption) => `  - file: /images/${file}\n    alt: A photo\n    section: ${section}\n${caption ? `    caption: ${caption}\n` : ''}`;
  writeFileSync(
    join(root, 'src/content/services/facials.md'),
    `---\ntitle: Facials\nmenuLabel: facials\norder: 1\nsummary: Facials.\npath: /facials/\nmetaTitle: Facials\nmetaDescription: Facials.\nh1: Facials\nlead: Facials.\nsections: [included, more, cost]\nphotos:\n${photo('hero.png', 'included', 'Before')}${photo('van.png', 'included', 'After')}${photo('van.png', 'more')}blocks: ${JSON.stringify(blocks)}\n---\n<h2 id="included">What does a facial include?</h2>\n\n- A cleanse.\n\n<h2 id="more">More</h2>\n\nWords.\n\n<h2 id="cost">Cost</h2>\n\nWords.\n`,
  );
  const $ = load(renderToStaticMarkup(await contentRoutes(made).Page({ params: Promise.resolve({ path: ['facials'] }) })));
  // The fixture's business has no reviews, so the reviews band is its empty anchor.
  const order = $('section, div#reviews')
    .map((_, s) => {
      const el = $(s);
      if (el.attr('id') === 'reviews') return 'reviews';
      if (el.attr('data-area') === 'hero') return 'hero';
      if (el.text().includes('Fact 1')) return 'key facts';
      if (el.attr('aria-label') === 'Google reviews') return 'reviews';
      if (el.find('#watch').length || el.attr('id') === 'watch') return 'video';
      if (el.find('aside').length) return `column ${el.find('h2[id]').map((_, h) => $(h).attr('id')).get().join(' ')}`;
      const h = el.find('h2[id]').attr('id');
      return h ? `split ${h}` : null;
    })
    .get()
    .filter((v, i, all) => v && all.indexOf(v) === i);
  assert.deepEqual(order.slice(0, 7), ['hero', 'key facts', 'split included', 'reviews', 'video', 'split more', 'column cost']);
  const pair = $('h2#included').closest('section').find('figure figcaption').map((_, c) => $(c).text()).get();
  assert.deepEqual(pair, ['Before', 'After'], 'the captioned pair beside the headline');
});

test("home's video is drawn near the end, by itself, before the closing map; the rest keeps the plan's order", async () => {
  const { ordered } = await jiti.import(`${src}/components/site/SitePages.tsx`);
  const ids = (blocks) => blocks.map((b) => b.id);
  const blocks = ['reviews', 'video', 'cards', 'steps', 'badges', 'split', 'people', 'map'].map((type) => ({ type, id: type }));
  assert.deepEqual(ids(ordered(blocks, { service: false, home: true })), ['reviews', 'cards', 'steps', 'badges', 'split', 'people', 'video', 'map']);
  assert.deepEqual(ids(ordered(blocks.slice(0, 7), { service: false, home: true })), ['reviews', 'cards', 'steps', 'badges', 'split', 'people', 'video'], 'with no map, last');
  assert.deepEqual(ids(ordered(blocks, { service: false, home: false })), ids(blocks), 'another page keeps its order');
});

test('the floating button hides while the hero, the enquiry band or the contact block is on screen, and shows on a page with none', async () => {
  const { hideOver, FLOATING_HIDES } = await jiti.import(`${src}/components/site/FloatingAction.tsx`);
  const button = () => {
    const attrs = new Set(['data-hidden']);
    return { attrs, toggleAttribute: (name, on) => (on ? attrs.add(name) : attrs.delete(name)) };
  };
  const hero = { area: 'hero' };
  const form = { area: 'enquiry' };
  let watch;
  let asked;
  globalThis.document = { querySelectorAll: (selector) => ((asked = selector), [hero, form]) };
  globalThis.IntersectionObserver = class {
    constructor(callback) {
      watch = { callback, observed: [], disconnected: false };
    }
    observe(el) {
      watch.observed.push(el);
    }
    disconnect() {
      watch.disconnected = true;
    }
  };
  try {
    const el = button();
    const stop = hideOver(el);
    assert.equal(asked, FLOATING_HIDES);
    assert.deepEqual(watch.observed, [hero, form]);
    const seen = (...entries) => watch.callback(entries.map(([target, isIntersecting]) => ({ target, isIntersecting })));
    seen([hero, true], [form, false]);
    assert.ok(el.attrs.has('data-hidden'), 'the hero on screen: hidden');
    seen([hero, false]);
    assert.ok(!el.attrs.has('data-hidden'), 'between the hero and the form: shown');
    seen([form, true]);
    assert.ok(el.attrs.has('data-hidden'), 'the form on screen: hidden');
    stop();
    assert.ok(watch.disconnected);

    globalThis.document = { querySelectorAll: () => [] };
    const bare = button();
    assert.equal(hideOver(bare), undefined);
    assert.ok(!bare.attrs.has('data-hidden'), 'no hero and no form: shown at once');
  } finally {
    delete globalThis.document;
    delete globalThis.IntersectionObserver;
  }
});
