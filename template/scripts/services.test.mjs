import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { CATCH_ALL, PINNED_MOST, SEARCHES, auditInputs, draftServices, gbpCategories, isCatchAll, navOf, related, searchesOf, siteFromPages, validate, websiteInputs } from './services.mjs';

test('two names for one service: one\'s words among the other\'s, plurals and -er, -ing aside, two words more at most', () => {
  assert.ok(related('Hot Water Repairs', 'hot water system repair'));
  assert.ok(related('Plumbing', 'Plumber'));
  assert.ok(related('SEO audits', 'Local SEO audit'));
  assert.ok(!related('Website designer', 'Mirrabooka website design packages and prices'), 'a long heading is not a short name');
  assert.ok(!related('Blocked drains', 'Gas fitting'));
  assert.ok(!related('Services', 'Our services'), 'filler alone matches nothing');
});

test('the draft: candidates from the site, the profile and the reviews, best first, each with its reasons', () => {
  const { services, notes } = draftServices({
    site: [
      { name: 'Blocked Drains', menu: 2, home: true, pages: 4, page: 'https://www.harbourline.example/blocked-drains/' },
      { name: 'Hot Water Repairs', menu: 1, home: true, pages: 4, page: 'https://www.harbourline.example/hot-water/' },
      { name: 'Roof plumbing', heading: true, pages: 1 },
    ],
    categories: ['Plumber', 'Service establishment', 'Water heater installation service'],
    presets: ['Hot water system repair', 'Drain cleaning'],
    topics: [{ topic: 'hot water', count: 9 }, { topic: 'price', count: 3 }],
    about: ['hot water; blocked drain', 'drains', 'bathroom renovation'],
  });
  assert.deepEqual(services.map((service) => service.name), ['Hot Water Repairs', 'Blocked Drains', 'Plumber', 'Water heater installation service', 'Drain cleaning', 'Roof plumbing'], '"Plumber" never joins the narrower "Roof plumbing"');
  const [hot, drains, plumber] = services;
  assert.equal(hot.search, 'hot water system repair', "a Google preset service's words, where one fits");
  assert.deepEqual(hot.reasons, ['a service on the Google profile', 'first in the menu', 'on the home page', 'a page of its own', 'named on 4 pages', 'a Google review topic, "hot water" (9 reviews)', 'named in 1 kept review']);
  assert.equal(hot.page, 'https://www.harbourline.example/hot-water/');
  assert.deepEqual(plumber.reasons, ["the profile's primary Google category"]);
  assert.equal(plumber.search, 'plumber');
  assert.deepEqual(drains.reasons, ['in the menu (2nd)', 'on the home page', 'a page of its own', 'named on 4 pages', 'named in 2 kept reviews']);
  assert.equal(drains.search, 'blocked drains', 'no Google wording fits: its own');
  assert.ok(!services.some((service) => isCatchAll(service.name)), 'a catch-all category is never a service');
  assert.match(notes.join('\n'), /Review topics no candidate matched: price \(3\)/);
  assert.match(notes.join('\n'), /What kept reviews were for that no candidate matched: bathroom renovation\./, 'a job the site may not name');
  for (const service of services) assert.deepEqual(Object.keys(service), ['name', 'search', 'reasons', 'page']);
});

test('a finished list: its shape, one entry a service, the audit\'s five searches and the website\'s pins and menu', () => {
  const service = (n, extra = {}) => ({ name: `Service ${n}`, search: `service ${n}`, reasons: ['in the menu'], page: `/s${n}/`, ...extra });
  const list = { services: [1, 2, 3, 4, 5, 6, 7].map((n) => service(n)) };
  assert.deepEqual(validate(list, { pages: true }), []);
  assert.equal(SEARCHES, 5);
  assert.equal(PINNED_MOST, 2);
  assert.deepEqual(searchesOf(list).map((entry) => entry.name), ['Service 1', 'Service 2', 'Service 3', 'Service 4', 'Service 5'], 'five, not three');
  assert.deepEqual(navOf(list).map((entry) => entry.page), ['/s1/', '/s2/', '/s3/', '/s4/', '/s5/']);
  list.services[1].trade = 'other';
  list.services[1].tried = ['service 2', 'service two near me'];
  assert.deepEqual(searchesOf(list).map((entry) => entry.name), ['Service 1', 'Service 3', 'Service 4', 'Service 5', 'Service 6'], "a search the audit found another trade: the next service in its place");
  assert.deepEqual(validate({ draft: true, services: [service(1)] }), ['it is still the draft: judge each candidate, then take "draft" out']);
  assert.deepEqual(validate({}), ['it has no "services" list']);
  assert.match(validate({ services: [] }).join(), /lists no service/);
  assert.deepEqual(validate({ services: [], notes: ['a holding company: no services of its own'] }), []);
  const wrong = validate({ services: [{ name: 'A', search: '', reasons: [] }, { name: 'a', search: 'x', reasons: ['r'], trade: 'maybe', tried: 'x' }, { name: 'B', search: 'X', reasons: ['r'], page: 4 }] }, { pages: true });
  assert.deepEqual(wrong, [
    'services[0] "A" has no "search": the phrase a customer would type',
    'services[0] "A" has no "reasons": why it ranks where it does',
    'services[0] "A" has no "page": every service the business offers has a page of its own',
    'services[1] "a" has no "page": every service the business offers has a page of its own',
    'services[1] "a": "trade" is "own" or "other" (the audit\'s Maps check of its search)',
    'services[1] "a": "tried" lists the search phrases found another trade',
    'services[1] "a" has the name of services[0]: one entry a service',
    'services[2] "B" has no "page": every service the business offers has a page of its own',
    'services[2] "B": "page" is a path or an address, or null',
    'services[2] "B" has the search of services[1]: give each its own',
  ]);
  assert.deepEqual(validate({ services: [{ name: 'A', search: 'a', reasons: ['r'], page: null }] }), [], 'the audit: a service the site has no page for');
  const call = { name: 'A', search: 'a', reasons: ['r'], page: null, trade: 'own', trade_why: 'its customers would hire these renovators', matched: '2 of 5' };
  assert.deepEqual(validate({ services: [call] }), [], "the audit's trade call, its reason and its count");
  assert.deepEqual(validate({ services: [{ ...call, trade_why: ' ', matched: 'two' }] }), [
    'services[0] "A": "trade_why" is the audit\'s reason for its trade call, in a line',
    'services[0] "A": "matched" is how many of its search\'s top rows share a category with the profile, as "2 of 5"',
  ]);
});

test("the audit's site: its home page's menu in order, short headings, the site's own links only", () => {
  const home = `<html><header><nav><a href="/">Home</a><a href="/hot-water/">Hot Water</a><a href="/drains/">Blocked&nbsp;Drains</a><a href="/about/">About us</a><a href="https://www.facebook.com/x">Facebook</a><a href="/contact/">Contact →</a></nav></header>
    <h2>Gas fitting</h2><h2>Why choose Harbourline Plumbing for every job, big or small?</h2><h3>Fully licensed.</h3></html>`;
  const contact = '<nav><a href="/hot-water/">Hot Water</a></nav><h2>Get in touch</h2>';
  const site = siteFromPages([{ url: 'https://www.harbourline.example/', html: home }, { url: 'https://www.harbourline.example/contact/', html: contact }], 'https://www.harbourline.example/');
  assert.deepEqual(site.map((entry) => [entry.name, entry.menu, entry.pages]), [['Hot Water', 1, 2], ['Blocked Drains', 2, 1], ['Gas fitting', false, 1], ['Get in touch', false, 1]]);
  assert.equal(site[0].page, 'https://www.harbourline.example/hot-water/');
  assert.ok(site[2].heading && site[2].home);
});

test("each flow's inputs: the website's capture, gbp.txt and reviews; the audit's data folder", () => {
  const dir = mkdtempSync(join(tmpdir(), 'services-'));
  try {
    mkdirSync(join(dir, 'capture/pages'), { recursive: true });
    writeFileSync(join(dir, 'capture/inventory.json'), JSON.stringify({ named_services: [{ name: 'Hot water', where: ['menu', 'heading'], mentioned_on: 9, page: 'https://www.harbourline.example/hot-water/' }, { name: 'Roofing', where: ['footer'], mentioned_on: 9, page: null }] }));
    writeFileSync(join(dir, 'capture/index.json'), JSON.stringify({ pages: { 'https://www.harbourline.example/': 'pages/home.txt' } }));
    writeFileSync(join(dir, 'capture/pages/home.txt'), '[h2] Hot water, fixed today');
    writeFileSync(join(dir, 'capture/gbp.txt'), '# Google Business Profile: Harbourline Plumbing\ncategory: Plumber\naddress: 12 Wharf St\n');
    writeFileSync(join(dir, 'reviews.json'), JSON.stringify({ topics: [{ topic: 'hot water', count: 4 }], fiveStar: [{ about: 'hot water unit' }, { text: 'great' }] }));
    const web = websiteInputs(dir);
    assert.deepEqual(web.site, [{ name: 'Hot water', menu: true, heading: true, home: true, pages: 9, page: 'https://www.harbourline.example/hot-water/' }, { name: 'Roofing', menu: false, heading: false, home: false, pages: 9, page: null }]);
    assert.deepEqual(web.categories, ['Plumber']);
    assert.deepEqual(web.topics, [{ topic: 'hot water', count: 4, kind: 'topic' }]);
    assert.deepEqual(web.about, ['hot water unit']);
    mkdirSync(join(dir, 'data/pages'), { recursive: true });
    writeFileSync(join(dir, 'data/site.json'), JSON.stringify({ servedAt: 'https://www.harbourline.example/', pages: [{ url: 'https://www.harbourline.example/' }] }));
    writeFileSync(join(dir, 'data/pages/home.html'), '<nav><a href="/drains/">Blocked drains</a></nav>');
    writeFileSync(join(dir, 'data/profile.json'), JSON.stringify({ place: { categories: ['Plumber'], services: [{ type: 'Plumber', services: ['Drain cleaning'] }] } }));
    writeFileSync(join(dir, 'data/reviews.json'), JSON.stringify({ read: { words_repeated: [['drain', 5], ['friendly', 1]] } }));
    const audit = auditInputs(dir);
    assert.deepEqual(audit.site.map((entry) => entry.name), ['Blocked drains']);
    assert.deepEqual(audit.presets, ['Drain cleaning']);
    assert.deepEqual(audit.topics, [{ topic: 'drain', count: 5, kind: 'word' }, { topic: 'friendly', count: 1, kind: 'word' }], 'no topics read: the words most repeated');
    writeFileSync(join(dir, 'data/reviews.json'), JSON.stringify({ read: { topics: [['blocked drain', 7]], words_repeated: [['drain', 5]] } }));
    assert.deepEqual(auditInputs(dir).topics, [{ topic: 'blocked drain', count: 7, kind: 'topic' }], "Google's topics, where read");
    const { services } = draftServices(auditInputs(dir));
    assert.deepEqual(services[0].reasons.slice(-1), ['a Google review topic, "blocked drain" (7 reviews)']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("gbp.txt's categories, and the catch-alls", () => {
  assert.deepEqual(gbpCategories('name: X\ncategories: Plumber, Gas installation service\n'), ['Plumber', 'Gas installation service']);
  assert.deepEqual(gbpCategories('category: (none shown)'), []);
  assert.deepEqual(gbpCategories(''), []);
  for (const name of ['Service establishment', 'Corporate office', 'service  establishment']) assert.ok(isCatchAll(name), name);
  assert.ok(!isCatchAll('Plumber'));
  assert.ok(CATCH_ALL.length >= 2);
});
