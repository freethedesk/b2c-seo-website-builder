import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { fixture, unclaimed } from './gbp-fixture.mjs';
import { byTrade, checks, cited, decode, mainService, openRows, OTHER_TRADE, REVIEWS_CARD, SHARED_CARDS, sharedCard, siteOnly, tradeCall } from './gbp-checks.mjs';

const catalogue = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../references/catalogue.json'), 'utf8'));
const run = (change = () => {}) => {
  const input = fixture();
  change(input);
  return checks({ ...input, catalogue });
};
const row = (rows, id, part = null) => rows.filter((entry) => entry.id === id && (part === null || entry.part === part));
const state = (rows, id, part = null) => row(rows, id, part).map((entry) => entry.state);

test('a clean profile passes, and every row names a check the catalogue marks for the audit', () => {
  const rows = run();
  const audited = new Set(catalogue.checks.filter((check) => check.audit === 'gbp').map((check) => check.id));
  for (const entry of rows) {
    assert.ok(audited.has(entry.id), `${entry.id} is not marked "audit": "gbp" in the catalogue`);
    assert.ok(entry.sources.length && entry.strength, `${entry.id} carries its sources and strength`);
  }
  assert.deepEqual([...audited].filter((id) => !rows.some((entry) => entry.id === id)), [], 'every audited check has a row');
  const bad = rows.filter((entry) => ['fail', 'warn'].includes(entry.state));
  assert.deepEqual(bad.map((entry) => `${entry.id}/${entry.part}`), [], 'nothing fails or warns');
  assert.equal(new Set(rows.map((entry) => `${entry.id}/${entry.part}`)).size, rows.length, 'one row a check or part');
  assert.deepEqual(state(rows, 'profile-opening-date'), ['unchecked']);
  assert.match(row(rows, 'profile-opening-date')[0].why, /shows no opening date/);
});

test('the snippets\' escapes are put back', () => {
  assert.deepEqual(decode({ a: ['x<63>y<61>1<38>z<64>w<37>'] }), { a: ['x?y=1&z@w%'] });
});

test('an unclaimed profile, duplicates and an old address fail, the old address as a duplicate; Pty Ltd warns for judgement', () => {
  const rows = run((input) => {
    unclaimed(input);
    input.profile.place.name = 'Harbourline Plumbing Pty Ltd';
    input.listings.listings.push({ name: 'Harbourline plumbing', relation: 'duplicate', count: 3, phone: '0412 345 679', ftid: '0xa:0xb' });
    input.listings.listings.push({ name: 'Harbourline Plumbing', relation: 'old-address', count: 9, address: '4 Old Rd, Spearwood', ftid: '0xc:0xd' });
  });
  assert.deepEqual(state(rows, 'profile-claimed'), ['fail']);
  assert.deepEqual(state(rows, 'profile-real', 'duplicates'), ['fail', 'fail']);
  assert.match(row(rows, 'profile-real', 'duplicates')[0].saw, /3 reviews/);
  assert.match(row(rows, 'profile-real', 'duplicates')[1].saw, /^A listing still live at an old address: .*4 Old Rd/);
  assert.deepEqual(row(rows, 'profile-real', 'moves'), []);
  const name = row(rows, 'profile-real', 'name')[0];
  assert.equal(name.state, 'warn');
  assert.match(name.judge, /signage/);
});

test('the name is one row: a legal term, a long name and a name the site doesn\'t go by each send it to the judge', () => {
  const name = (change) => row(run(change), 'profile-real', 'name');
  assert.deepEqual(name().map((entry) => [entry.state, entry.judge]), [['pass', undefined]]);
  const long = name((input) => (input.profile.place.name = 'Harbourline Plumbing Fremantle Hot Water'));
  assert.deepEqual(long.map((entry) => entry.state), ['warn']);
  assert.equal(long[0].saw, 'The profile\'s name is "Harbourline Plumbing Fremantle Hot Water": it runs to 40 characters.');
  assert.match(long[0].judge, /words it doesn't trade under \(a service or suburb added\)/);
  const other = name((input) => (input.site.summary.names = ['Quay Street Plumbing']));
  assert.match(other[0].saw, /the site goes by "Quay Street Plumbing"/);
  assert.match(other[0].judge, /the same name written another way passes/);
  assert.deepEqual(name((input) => (input.site = null)).map((entry) => entry.state), ['pass'], 'no site read: judged on the name alone');
  assert.deepEqual(row(run(), 'details-match-everywhere', 'name'), []);
  assert.deepEqual(row(run(), 'profile-real', 'name-length'), []);
});

test('the address shown is never flagged: a PO Box, a home in Street View, no sign or none shown', () => {
  const cases = [
    (input) => (input.profile.place.address = 'PO Box 12, Fremantle WA 6959'),
    (input) => (input.profile.street_view = { looked: true, sign: false, note: 'a house' }),
    (input) => (input.profile.street_view = { looked: false }),
    (input) => { input.profile.place.address = null; input.profile.kind = 'service-area'; },
  ];
  for (const change of cases) {
    const rows = run(change);
    assert.deepEqual(row(rows, 'profile-real', 'address'), [], 'no address row to fix');
    assert.ok(!rows.some((entry) => ['fail', 'warn'].includes(entry.state) && /\bhid(e|ing)\b|remove the address/i.test(`${entry.saw} ${entry.judge ?? ''}`)), 'nothing says to hide it');
  }
});

test('the claim link alone fails nothing: what only a manager adds passes it; no sign either way is unchecked', () => {
  const kept = run((input) => (input.profile.panel.own_this_business = true));
  assert.deepEqual(state(kept, 'profile-claimed'), ['pass']);
  assert.match(row(kept, 'profile-claimed')[0].saw, /20 owner replies, the owner's description, 2 services; the "Own this business\?" link shows, but Google shows that/);
  assert.deepEqual(state(run((input) => { unclaimed(input); input.profile.place.booking = 'https://book.harbourline.example/'; }), 'profile-claimed'), ['pass'], 'a booking link alone');
  assert.deepEqual(state(run((input) => { unclaimed(input); input.profile.panel.rows = ['kc:/local:posts = Harbourline Plumbing on Google ...']; }), 'profile-claimed'), ['pass'], 'a post alone');
  const unknown = run((input) => { unclaimed(input); input.profile.place.flags.claim_link = false; });
  assert.deepEqual(state(unknown, 'profile-claimed'), ['unchecked']);
  assert.ok(row(unknown, 'profile-claimed')[0].why);
  assert.deepEqual(state(run((input) => { unclaimed(input); input.profile.place.flags.you_manage = true; }), 'profile-claimed'), ['pass']);
});

test("a second location or a practitioner's own listing waits for judgement, never fails on its own", () => {
  const rows = run((input) => input.listings.listings.push({ name: 'Dr A. Example at Harbourline Plumbing', relation: 'practitioner', count: 2, ftid: '0xe:0xf' }));
  const second = row(rows, 'profile-real', 'duplicates');
  assert.deepEqual(second.map((entry) => entry.state), ['warn']);
  assert.match(second[0].judge, /public-facing practitioner/);
});

test('details against the site: another phone fails; a hidden address passes', () => {
  const rows = run((input) => {
    input.profile.place.phone = '(08) 9123 4567';
    input.profile.place.address = null;
    input.profile.kind = 'service-area';
  });
  assert.deepEqual(state(rows, 'details-match-everywhere', 'phone'), ['fail']);
  assert.deepEqual(state(rows, 'details-match-everywhere', 'address'), ['pass']);
  assert.deepEqual(state(run((input) => (input.profile.place.phone = '1300 123 456')), 'details-match-everywhere', 'phone'), ['fail'], 'a national number is judged against the site, never for being national');
  assert.deepEqual(row(rows, 'profile-local-number'), []);
  assert.deepEqual(row(rows, 'details-match-everywhere', 'hours'), [], 'the hours are never set against the site\'s');
});

test('the address against the site: a unit the site gives and the profile lacks warns; the same unit, or none, passes', () => {
  const at = (profile, ...site) => (input) => {
    input.profile.place.address = profile;
    input.site.summary.addresses = site.map((address) => ({ address, pages: ['https://www.harbourline.example/contact/'] }));
  };
  const lacking = row(run(at('12 Wharf St, Fremantle WA 6160', 'Unit 5 / 12 Wharf Street', 'Fremantle WA 6160')), 'details-match-everywhere', 'address');
  assert.deepEqual(lacking.map((entry) => entry.state), ['warn']);
  assert.match(lacking[0].saw, /The site gives Unit 5 at this address \("Unit 5 \/ 12 Wharf Street"\); the profile's address, "12 Wharf St, Fremantle WA 6160", lacks it\./);
  assert.ok(!lacking[0].judge && !siteOnly(lacking[0]), 'a script check, fixed in the profile');
  assert.match(row(run(at('12 Wharf St, Fremantle WA 6160', 'Level 1, Suite 2, 12 Wharf Street')), 'details-match-everywhere', 'address')[0].saw, /gives Level 1 and Suite 2 at this address .* lacks them\./);
  for (const site of ['5/12 Wharf St', 'Shop 3, 12 Wharf St', 'U5 12 Wharf Street']) assert.deepEqual(state(run(at('12 Wharf St, Fremantle WA 6160', site)), 'details-match-everywhere', 'address'), ['warn'], site);
  for (const [profile, site] of [
    ['Unit 5, 12 Wharf St, Fremantle WA 6160', 'Unit 5 / 12 Wharf Street'],
    ['5/12 Wharf St, Fremantle WA 6160', 'Unit 5, 12 Wharf Street, Fremantle'],
    ['Suite 2/12 Wharf St, Fremantle WA 6160', 'Suite 2, 12 Wharf St'],
    ['12 Wharf St, Fremantle WA 6160', '12 Wharf Street, Fremantle WA 6160'],
    ['Unit 5, 12 Wharf St, Fremantle WA 6160', '12 Wharf Street'],
  ]) assert.deepEqual(state(run(at(profile, site)), 'details-match-everywhere', 'address'), ['pass'], `${profile} against ${site}`);
  const other = row(run(at('Unit 4, 12 Wharf St, Fremantle WA 6160', 'Unit 5 / 12 Wharf Street')), 'details-match-everywhere', 'address')[0];
  assert.deepEqual([other.state, Boolean(other.judge)], ['fail', true], 'another unit is left to judge');
  assert.deepEqual(state(run(at('12 Wharf St, Fremantle WA 6160', 'Unit 5 / 14 Wharf Street')), 'details-match-everywhere', 'address'), ['fail'], 'a unit at another number is another address');
});

test('a fix on the website alone is marked so: the site lacks the phone or street address', () => {
  const rows = run((input) => {
    input.site.summary.phones = [];
    input.site.summary.addresses = [];
  });
  const [phone] = row(rows, 'details-match-everywhere', 'phone');
  const [address] = row(rows, 'details-match-everywhere', 'address');
  assert.deepEqual([phone.state, phone.site_only, address.state, address.site_only], ['warn', true, 'warn', true]);
  assert.deepEqual(row(rows, 'reviews-ask-allowed'), [], 'the site\'s review asks are not checked');
  assert.ok(siteOnly({ id: 'reviews-ask-allowed', state: 'fail' }), 'an older audit\'s review-ask row stays a site note');
  assert.ok(!siteOnly(row(run((input) => (input.site.summary.phones = [{ phone: '0899990000', pages: [] }])), 'details-match-everywhere', 'phone')[0]), 'another number is left to judge where it belongs');
  const out = openRows({ rows }, {}, catalogue);
  const [cards, site] = out.split('# Settled, on the website alone');
  assert.match(site, /\ndetails-match-everywhere\/phone: warn: /);
  assert.doesNotMatch(cards.split('# Settled, each needing a fix')[1], /details-match-everywhere\/(phone|address)/);
});

test("every other listing's phone against the profile's and the site's: another number fails; the same, written another way, or none passes", () => {
  const listing = (phone) => (input) => input.listings.listings.push({ name: 'Harbourline plumbing', relation: 'duplicate', count: 1, phone, url: 'https://maps.example/dupe' });
  const wrong = row(run(listing('0412 345 679')), 'details-match-everywhere', 'phone');
  assert.deepEqual(wrong.map((entry) => entry.state), ['fail']);
  assert.match(wrong[0].saw, /"Harbourline plumbing" \(1 review\), gives 0412 345 679, not the profile's 0412 345 678/);
  assert.ok(wrong[0].where.includes('https://maps.example/dupe'));
  for (const phone of ['+61 412 345 678', '(04) 1234 5678', null]) assert.deepEqual(state(run(listing(phone)), 'details-match-everywhere', 'phone'), ['pass'], String(phone));
  const moved = run((input) => input.listings.listings.push({ name: 'Harbourline Plumbing', relation: 'old-address', count: 9, phone: '08 9000 0000', address: '4 Old Rd, Spearwood' }));
  assert.deepEqual(state(moved, 'details-match-everywhere', 'phone'), ['fail']);
  const practitioner = run((input) => input.listings.listings.push({ name: 'Dr A. Example', relation: 'practitioner', count: 2, phone: '08 9000 0000' }));
  assert.deepEqual(state(practitioner, 'details-match-everywhere', 'phone'), ['pass'], "a practitioner's own number is theirs");
});

test('the description warns when missing; its length, links, prices, calls to action and offers are not checked', () => {
  const linked = run((input) => (input.profile.place.description = 'Harbourline Plumbing fixes leaks across Fremantle from $99. See www.harbourline.example or https://harbourline.example/book.'));
  assert.deepEqual(state(linked, 'profile-description'), ['pass'], 'Google checks links and prices when the description is saved');
  const long = row(run((input) => (input.profile.place.description = 'x'.repeat(760))), 'profile-description');
  assert.deepEqual([long[0].state, Boolean(long[0].judge)], ['pass', true], 'Google refuses one over 750 when it is saved: judged like any');
  assert.deepEqual(state(run((input) => (input.profile.place.description = null)), 'profile-description'), ['warn']);
  const cta = run((input) => (input.profile.place.description = 'Harbourline Plumbing fixes leaks and hot water across Fremantle. Book now for a free quote, 10% off this month!'));
  assert.deepEqual(state(cta, 'profile-description'), ['pass'], 'Google checks those when the description is saved');
});

test('hours: temporarily closed and the holiday warning fail; "Open 24 hours" is not checked', () => {
  const rows = run((input) => Object.assign(input.profile.place.flags, { temporarily_closed: true, hours_might_differ: true, open_24_hours: true }));
  assert.deepEqual(state(rows, 'profile-hours', 'closed'), ['fail']);
  assert.deepEqual(state(rows, 'profile-hours', 'holiday'), ['fail']);
  assert.deepEqual(row(rows, 'profile-hours', '24-hours'), []);
  const listed = run((input) => (input.profile.hours_list = { looked: true, might_differ: true, days: ['Thursday (Christmas Eve)'] }));
  assert.deepEqual(state(listed, 'profile-hours', 'holiday'), ['fail'], 'the opened hours list shows it, the panel\'s text did not');
  assert.match(row(listed, 'profile-hours', 'holiday')[0].saw, /on its hours list/);
  assert.deepEqual(state(run((input) => (input.profile.hours_list = { looked: true, might_differ: false, days: [] })), 'profile-hours', 'holiday'), ['pass']);
  assert.deepEqual(state(run((input) => (input.profile.hours_list = { looked: false, might_differ: null, days: null })), 'profile-hours', 'holiday'), ['pass']);
  assert.deepEqual(state(run((input) => (input.profile.place.hours = [])), 'profile-hours', 'regular'), ['warn']);
  assert.deepEqual(state(run((input) => { input.profile.place.hours = []; input.profile.appointment_only = true; }), 'profile-hours', 'regular'), ['pass']);
});

test('links: a social page as the website, a shortener as the booking link and an untagged link', () => {
  const rows = run((input) => {
    input.profile.place.website = 'https://www.facebook.com/harbourlineplumbing';
    input.profile.place.booking = 'https://bit.ly/abc';
  });
  assert.deepEqual(state(rows, 'profile-links-own', 'website'), ['fail']);
  assert.deepEqual(state(rows, 'profile-links-own', 'booking'), ['fail']);
  assert.deepEqual(state(rows, 'profile-link-tagged'), ['warn']);
  const loads = row(run((input) => {
    input.profile.place.booking = 'https://www.harbourline.example/enquire/';
    input.links.booking = { ok: true, status: 200, servedAt: 'https://www.harbourline.example/enquire/' };
  }), 'profile-links-own', 'booking')[0];
  assert.deepEqual([loads.state, loads.judge], ['pass', undefined], 'a booking link that loads passes, with no judgement');
  assert.deepEqual(state(run((input) => (input.profile.place.booking = 'https://www.harbourline.example/contact/')), 'profile-links-own', 'booking'), ['fail'], 'a contact page');
  const broken = run((input) => (input.links.website = { ok: false, status: 404, error: 'status 404' }));
  assert.deepEqual(state(broken, 'profile-links-own', 'website'), ['fail']);
  assert.deepEqual(state(run((input) => (input.links = null)), 'profile-links-own', 'website'), ['unchecked']);
});

test('services: one row; unchecked when Chrome was signed out and none showed; prices in a name warn; no preset-name question', () => {
  assert.deepEqual(state(run((input) => (input.profile.place.services = [])), 'profile-services-attributes'), ['unchecked']);
  const priced = row(run((input) => (input.profile.place.services = [{ type: 'Plumber', services: ['Blocked drain $149'] }])), 'profile-services-attributes');
  assert.deepEqual(priced.map((entry) => [entry.part, entry.state]), [['main', 'warn']]);
  assert.match(priced[0].saw, /A price or phone number in a service's name: "Blocked drain \$149"\./);
  const plain = row(run(), 'profile-services-attributes');
  assert.deepEqual(plain.map((entry) => [entry.part, entry.state, entry.gap]), [['main', 'unchecked', undefined]], 'no services.json: the names are still judged');
  assert.match(plain[0].judge, /each name holding a price, phone number or slogan/);
  assert.doesNotMatch(plain[0].judge, /main service|preset/);
  assert.deepEqual(plain[0].cites, ['profile.place.services']);
});

test('services: the main services against the list, for the judge; unchecked signed out, a gap with no profile or services.json', () => {
  const scooters = (input) => {
    input.services = { services: [{ name: 'Scooter servicing and repairs', search: 'scooter repair' }, { name: 'Websites for dealers', search: 'web design', trade: 'other' }, { name: 'Motorcycle servicing', search: 'motorcycle service' }, { name: 'New scooters', search: 'scooter shop' }, { name: 'Helmets', search: 'motorcycle helmets' }] };
    Object.assign(input.profile.place, { signed_in: true, services: [{ type: 'Scooter dealer', services: ['New scooters', 'Used scooters'] }, { type: 'Tyre shop', services: ['Tyres'] }] });
  };
  const [main] = row(run(scooters), 'profile-services-attributes', 'main');
  assert.equal(main.state, 'unchecked');
  assert.match(main.judge, /naming each main service the list doesn't cover .*, and each name holding a price, phone number or slogan/);
  assert.doesNotMatch(main.judge, /preset/);
  assert.deepEqual(main.cites, ['services.services.*.name', 'profile.place.services']);
  assert.match(main.saw, /The main services \(services\.json's first 3\): "Scooter servicing and repairs", "Motorcycle servicing", "New scooters"\./, 'the top 3, another trade skipped');
  assert.match(main.saw, /by category: Scooter dealer: New scooters, Used scooters; Tyre shop: Tyres\./, 'the list, grouped as Google groups it');
  assert.equal(sharedCard(main), SHARED_CARDS.find((card) => card.name === 'services'), 'the services card, its part services');
  assert.deepEqual(row(run(scooters), 'profile-services-attributes').map((entry) => entry.part), ['main'], 'one row: no services or attributes part');

  const signedOut = row(run((input) => (scooters(input), Object.assign(input.profile.place, { signed_in: false, services: [] }))), 'profile-services-attributes', 'main')[0];
  assert.deepEqual([signedOut.state, signedOut.why, signedOut.gap], ['unchecked', "Google shows a profile's services only to a signed-in visitor", undefined]);
  const empty = row(run((input) => (scooters(input), (input.profile.place.services = []))), 'profile-services-attributes', 'main')[0];
  assert.equal(empty.state, 'warn');
  assert.match(empty.saw, /none of the main services is on it: "Scooter servicing and repairs", "Motorcycle servicing", "New scooters"/);
  assert.deepEqual(state(run((input) => (scooters(input), (input.profile = null))), 'profile-services-attributes', 'main'), ['unchecked']);
  assert.equal(row(run((input) => (scooters(input), (input.profile = null))), 'profile-services-attributes', 'main')[0].gap, true);

  const settled = run(scooters).map((entry) => (entry.judge ? { ...entry, judge: undefined, state: entry.part === 'main' ? 'warn' : 'pass' } : entry));
  const out = openRows({ rows: settled }, {});
  assert.match(out, /\n# Settled, the services: one fix between them, id profile-services-attributes, part services, its saw each finding \(1\)\nprofile-services-attributes\/main: warn: /);
});

test('reviews: rating bands, the count against each service\'s rivals, and complaints with no reply', () => {
  assert.deepEqual(state(run((input) => (input.profile.place.rating = 3.9)), 'rating-threshold'), ['fail']);
  assert.deepEqual(state(run((input) => (input.profile.place.rating = 4.3)), 'rating-threshold'), ['warn']);
  const few = run((input) => (input.profile.place.count = 30));
  assert.deepEqual(state(few, 'review-count'), ['warn'], 'under half of the plumber rivals\' median of 80');
  assert.match(row(few, 'review-count')[0].saw, /"plumber" 80 \(top 3\); "hot water repairs" 30/);
  const open = run((input) => input.reviews.low.push({ i: 50, name: 'K. Example', stars: 1, age: 'a month ago', days: 30, text: 'Leak came back.', reply: null }));
  assert.deepEqual(state(open, 'negative-reviews-answered', 'unanswered'), ['fail']);
  assert.match(row(open, 'negative-reviews-answered', 'unanswered')[0].saw, /^1 complaint from the past year/);
  assert.ok(row(run(), 'negative-reviews-answered', 'replies')[0].judge, 'a reply to a recent complaint is judged');
  assert.equal(row(run((input) => (input.profile.clinic = true)), 'negative-reviews-answered', 'clinic-replies').length, 1);
});

test('reviews: copied replies are judged with the replies, Google\'s notice fails, and a stale profile warns', () => {
  const copied = { text: 'Thanks for your feedback, we value every customer.', count: 4, low: 2 };
  const rows = run((input) => {
    input.reviews.read.identical_replies = [copied];
    input.reviews.read.reward_mentions = [{ i: 3, stars: 5, age: 'a week ago', words: 'got a $20 voucher for this review' }];
    input.reviews.read.newest_days = 120;
    input.profile.place.flags.fake_reviews_notice = true;
  });
  const [replies] = row(rows, 'negative-reviews-answered', 'replies');
  assert.equal(replies.state, 'unchecked');
  assert.match(replies.saw, /^1 reply to recent complaints, in reviews\.json\. Replies word for word the same: "Thanks for your feedback.*" 4 times, 2 under a complaint\./);
  assert.match(replies.judge, /Fail too where a reply copied word for word answers a complaint/);
  assert.ok(replies.cites.includes('reviews.read.identical_replies'));
  assert.deepEqual(row(rows, 'negative-reviews-answered', 'identical'), []);
  assert.deepEqual(row(rows, 'reviews-clean').map((entry) => [entry.part, entry.state]), [['warning', 'fail']], 'no reward or repeated-name row');
  assert.deepEqual(state(rows, 'reviews-recent'), ['warn']);
  const praise = row(run((input) => (input.reviews.read.identical_replies = [{ ...copied, low: 0 }])), 'negative-reviews-answered', 'replies')[0];
  assert.doesNotMatch(praise.saw, /word for word/, 'copies only under praise are left out');
  const onlyCopies = row(run((input) => { input.reviews.low = []; input.reviews.read.identical_replies = [copied]; }), 'negative-reviews-answered', 'replies')[0];
  assert.deepEqual([onlyCopies.state, onlyCopies.cites], ['unchecked', ['reviews.read.identical_replies']], 'copies alone are judged');
  assert.deepEqual(state(run((input) => (input.reviews.low = [])), 'negative-reviews-answered', 'replies'), ['pass']);
});

test('the reviews rows the one card covers: --open lists them apart, one fix between them', () => {
  assert.deepEqual(REVIEWS_CARD, ['review-count', 'rating-threshold', 'reviews-recent']);
  const rows = run((input) => {
    input.profile.place.count = 30;
    input.reviews.read.newest_days = 120;
  });
  assert.deepEqual([...state(rows, 'review-count'), ...state(rows, 'reviews-recent')], ['warn', 'warn']);
  const out = openRows({ rows }, {}, catalogue);
  const reviews = out.split('# Settled, the reviews: one fix between them, id review-count')[1];
  assert.match(reviews, /^, its saw each finding \(2\)\nreview-count: warn: .*\nreviews-recent: warn: /);
  assert.doesNotMatch(out.split('# Settled, the reviews')[0], /^review-count: warn/m, 'not among the fixes of their own');
});

test('no filter check; photos are one row by Google\'s counts; an old radius fails the service area\'s one row', () => {
  const near = run((input) => input.rivals.services[0].rivals.push({ name: 'Next Door Plumbing', categories: ['Plumber'], count: 5, pin: [-32.0503, 115.7502] }));
  assert.deepEqual(row(near, 'no-listing-filter'), []);
  assert.deepEqual(state(run((input) => (input.photos.ai_or_filtered = ['the hero photo looks AI-made'])), 'profile-photos-own'), ['fail']);
  const few = row(run((input) => (input.photos.team = 1)), 'profile-photos-own');
  assert.deepEqual(few.map((entry) => [entry.part, entry.state]), [[null, 'warn']]);
  assert.equal(few[0].saw, 'Fewer than Google\'s 3 of each: 1 of the team.');
  const all = row(run((input) => Object.assign(input.photos, { ai_or_filtered: ['the hero photo looks AI-made'], owner_newest_days: 400, team: 1 })), 'profile-photos-own');
  assert.deepEqual(all.map((entry) => entry.state), ['fail'], 'one row, the worst of them');
  assert.equal(all[0].saw, 'AI-made or heavily filtered: the hero photo looks AI-made. The owner\'s newest photo is about 13 months old. Fewer than Google\'s 3 of each: 1 of the team.');
  const radius = row(run((input) => { input.profile.kind = 'service-area'; input.profile.panel.service_areas = ['Within 25 km of Fremantle']; }), 'service-area-set');
  assert.deepEqual(radius.map((entry) => [entry.part, entry.state]), [['suburbs', 'fail']]);
  assert.match(radius[0].saw, /an old radius, "Within 25 km of Fremantle", where Google takes up to 20 suburbs/);
});

test('the service area: every profile is warned to fill Google\'s 20; an outline with no list is unchecked, never warned', () => {
  const hidden = (input) => {
    input.profile.kind = 'service-area';
    input.profile.place.address = null;
    input.profile.panel.service_areas = null;
  };
  const drawn = run((input) => {
    hidden(input);
    input.profile.service_area = { looked: true, drawn: true, areas: null };
  });
  const blind = row(drawn, 'service-area-set');
  assert.deepEqual(blind.map((entry) => [entry.part, entry.state]), [['suburbs', 'unchecked']], 'an outline: the suburbs can\'t be counted');
  assert.match(blind[0].why, /draws the service area as an outline but doesn't list its suburbs publicly/);
  assert.equal(blind[0].gap, undefined, 'Google\'s doing, not a gap in the run');
  assert.deepEqual(checks({ ...fixture(), catalogue }).filter((entry) => entry.state === 'warn' && entry.id === 'service-area-set'), [], 'a clean profile has all 20');

  const listed = run((input) => {
    hidden(input);
    input.profile.panel.service_areas = ['Fremantle, Spearwood, Coogee'];
  });
  assert.deepEqual(state(listed, 'service-area-set'), ['warn']);
  assert.match(row(listed, 'service-area-set', 'suburbs')[0].saw, /about 3 areas of its 20: room for 17 more/);
  const onMaps = run((input) => {
    hidden(input);
    input.profile.service_area = { looked: true, drawn: true, areas: ['Fremantle', 'Spearwood'] };
  });
  assert.match(row(onMaps, 'service-area-set', 'suburbs')[0].saw, /room for 18 more/, 'a list Maps shows counts too');
  const full = run((input) => {
    hidden(input);
    input.profile.panel.service_areas = [Array.from({ length: 20 }, (_, n) => `Suburb ${n + 1}`).join(', ')];
  });
  assert.deepEqual(state(full, 'service-area-set'), ['pass'], 'all 20 set: nothing to suggest');

  const neither = run((input) => {
    hidden(input);
    input.profile.service_area = { looked: true, drawn: false, areas: null };
  });
  assert.deepEqual(state(neither, 'service-area-set'), ['unchecked'], 'a hidden address with no outline and no list: Google shows nothing to count');
  assert.match(row(neither, 'service-area-set')[0].why, /no service area for this profile publicly/);

  const shopNone = run((input) => (input.profile.panel.service_areas = null));
  assert.deepEqual(state(shopNone, 'service-area-set'), ['warn'], 'a shop front with no service area is warned too');
  assert.match(row(shopNone, 'service-area-set', 'suburbs')[0].saw, /no service area for this profile: none of its 20 are set/);
  const shopFew = run((input) => (input.profile.panel.service_areas = ['Fremantle, Spearwood, Coogee']));
  assert.deepEqual(state(shopFew, 'service-area-set'), ['warn'], 'and one with a few');
  const shopDrawn = run((input) => {
    input.profile.panel.service_areas = null;
    input.profile.service_area = { looked: true, drawn: true, areas: null };
  });
  assert.deepEqual(state(shopDrawn, 'service-area-set', 'suburbs'), ['unchecked'], 'a shop front\'s outline alone is unchecked too');
  assert.deepEqual(state(run((input) => { input.profile.panel = null; }), 'service-area-set'), ['unchecked'], 'the panel not read: a gap');
});

test('what the profile step did not write is unchecked, never passed', () => {
  const rows = checks({ site: fixture().site, catalogue });
  assert.ok(rows.length > 20);
  for (const entry of rows) assert.equal(entry.state, 'unchecked', `${entry.id}/${entry.part}`);
  assert.ok(rows.every((entry) => entry.state !== 'unchecked' || entry.why));
});

test('the category rows count Google\'s 10 slots: room left names how many, a full profile advises no addition', () => {
  const some = row(run(), 'profile-category');
  assert.deepEqual(some.map((entry) => entry.part), ['primary', 'secondaries'], 'the rules are the secondaries row\'s');
  assert.match(some[1].judge, /Advise removing one that names a feature, is there only as a keyword, or is the parent of one already chosen; a catch-all Google adds itself \("Service establishment"\) stays/);
  for (const entry of some) assert.match(entry.saw, /2 of Google's 10, room for 8 more/);
  assert.match(row(run(), 'profile-category', 'secondaries')[0].judge, /no more categories to add than the 8 free slots/);

  const nine = Array.from({ length: 9 }, (_, i) => `Made-up category ${i + 1}`);
  const oneLeft = row(run((input) => { input.profile.place.categories = nine; }), 'profile-category', 'secondaries')[0];
  assert.match(oneLeft.saw, /9 of Google's 10, room for 1 more/);
  assert.match(oneLeft.judge, /than the 1 free slot;/);

  const full = row(run((input) => { input.profile.place.categories = [...nine, 'Made-up category 10']; }), 'profile-category');
  for (const entry of full) assert.match(entry.saw, /all 10 Google allows: full/);
  for (const part of ['primary', 'secondaries']) {
    const judge = full.find((entry) => entry.part === part).judge;
    assert.match(judge, /full: advise no addition/);
    assert.match(judge, /adding it means dropping one first, without choosing which/);
  }
});

test('a rival search none of whose top rows shares a category with the profile is another trade: left out', () => {
  const factories = (input) => {
    input.rivals.services[1] = { service: 'business automation', rivals: [{ name: 'Gearline Industrial', ftid: '0xb:0xc', categories: ['Industrial equipment supplier'], count: 4, position: 1 }, { name: 'Conveyor Works', ftid: '0xd:0xe', categories: ['Automation company', 'Machine shop'], count: 2, position: 2 }] };
    input.rivals.newest.push({ name: 'Gearline Industrial', ftid: '0xb:0xc', in_90_days_of_10: 0 });
  };
  const input = fixture();
  factories(input);
  const { rivals, dropped } = byTrade(input.rivals, input.profile);
  assert.deepEqual(rivals.services.map((set) => set.service), ['plumber'], 'the factory firms leave; the plumbers stay');
  assert.deepEqual(dropped, [{ service: 'business automation', reason: OTHER_TRADE, categories: ['Industrial equipment supplier', 'Automation company', 'Machine shop'] }]);
  assert.deepEqual(rivals.newest.map((entry) => entry.name), ['Quayside Plumbing', 'Tidewater Plumbers'], 'their newest reviews leave too');
  assert.equal(input.rivals.services.length, 2, 'rivals.json itself is left as read');
  assert.deepEqual(byTrade(fixture().rivals, fixture().profile).dropped, [], 'one shared category keeps a search, the others\' aside');
  const rows = run(factories);
  assert.doesNotMatch(row(rows, 'review-count')[0].saw, /business automation/, 'no check compares with another trade');
  assert.doesNotMatch(row(rows, 'profile-category', 'primary')[0].saw, /business automation|Machine shop/);
});

test('a search is kept where the categories weren\'t read, and the profile step\'s own "dropped" carries through', () => {
  const input = fixture();
  input.rivals.services[1].rivals = [{ name: 'Gearline Industrial', categories: [], count: 4 }];
  assert.equal(byTrade(input.rivals, input.profile).rivals.services.length, 2, 'no rival\'s categories read: kept');
  assert.equal(byTrade(fixture().rivals, { place: { categories: [] } }).rivals.services.length, 2, 'no profile categories: kept');
  const own = fixture();
  own.rivals.dropped = [{ service: 'business automation', query: 'business automation', reason: 'its results were another trade', categories: ['Machine shop'] }, { query: 'workflow automation' }];
  assert.deepEqual(byTrade(own.rivals, own.profile).dropped, [{ service: 'business automation', reason: OTHER_TRADE, categories: ['Machine shop'] }, { service: 'workflow automation', reason: OTHER_TRADE }]);
  assert.equal(byTrade(null, own.profile).rivals, null);
});

test('a search where Maps opened one listing, no results list, is left out with the rivals step\'s reason', () => {
  const reason = 'no results list: Maps opened one listing, Quayside Taps';
  const input = fixture();
  input.rivals.dropped = [{ service: 'tap repair', query: 'tap repair', reason }];
  const { rivals, dropped } = byTrade(input.rivals, input.profile);
  assert.deepEqual(rivals.services.map((set) => set.service), fixture().rivals.services.map((set) => set.service), 'the searches kept are untouched');
  assert.deepEqual(dropped, [{ service: 'tap repair', reason }]);
  const listed = fixture();
  listed.rivals.services.push({ service: 'tap repair', query: 'tap repair', business_position: null, rivals: [] });
  listed.rivals.dropped = [{ service: 'tap repair', query: 'tap repair', reason }];
  const out = byTrade(listed.rivals, listed.profile);
  assert.ok(!out.rivals.services.some((set) => set.service === 'tap repair'), 'also written to services by mistake: still left out');
  assert.deepEqual(out.dropped, [{ service: 'tap repair', reason }], 'its reason kept, not called another trade');
});

test('another trade: a search is kept where at least 3 of its top 5 share a category with the profile', () => {
  const row = (name, position, ...categories) => ({ name, ftid: name, categories, position });
  const designer = { place: { categories: ['Website designer', 'Marketing consultant', 'Software company'] } };
  // A web designer's "business automation" search: 2 of 5 share "Software company", a secondary, with the profile.
  const automation = { service: 'business automation', rivals: [row('Gearline Industrial', 1, 'Automation company'), row('Example Software One', 2, 'Software company'), row('Conveyor Works', 3, 'Automation company'), row('Example Engineering', 4, 'Engineering consultant'), row('Example Software Two', 5, 'Software company')] };
  const design = { service: 'web design', rivals: [row('Saltpixel Web', 1, 'Website designer'), row('Example Web Studio', 2, 'Website designer', 'Graphic designer'), row('Example Marketing Co', 3, 'Marketing agency'), row('Example Software Two', 4, 'Software company'), row('Example Graphics Co', 5, 'Graphic designer')] };
  const { rivals, dropped, shared, counts } = byTrade({ services: [design, automation] }, designer);
  assert.deepEqual(dropped, [{ service: 'business automation', reason: OTHER_TRADE, categories: ['Automation company', 'Software company', 'Engineering consultant'] }], '2 of 5: another trade');
  assert.deepEqual(counts['business automation'], { matched: 2, read: 5 });
  assert.deepEqual(rivals.services.map((set) => set.service), ['web design'], '3 of 5: kept');
  assert.deepEqual(counts['web design'], { matched: 3, read: 5 });
  assert.deepEqual(shared['web design'], ['website designer', 'software company']);
  // Paid rows and rows past the top 5 don't count.
  const late = structuredClone(automation);
  late.rivals.push(row('Example Web Co', 6, 'Website designer'), { ...row('Adline Web', 0, 'Website designer'), paid: true });
  assert.equal(byTrade({ services: [late] }, designer).dropped.length, 1, 'a 6th row or a paid one matches nothing');
  // A plumber's "gas fitting" search whose rows are mostly plumbers or gas installers.
  const plumber = { place: { categories: ['Plumber', 'Gas installation service'] } };
  const gas = { service: 'gas fitting', rivals: [row('Quayside Plumbing', 1, 'Plumber'), row('Example Gas Co', 2, 'Gas installation service'), row('Example Gas Supplies', 3, 'Gas company'), row('Anchor Pipes', 4, 'Plumber', 'Gas installation service'), row('Example Appliance Store', 5, 'Appliance store')] };
  assert.deepEqual(byTrade({ services: [gas] }, plumber).dropped, [], "a plumber's gas fitting search: 3 of 5, kept");
});

test('another trade: catch-all categories never count as a match', () => {
  const row = (name, position, ...categories) => ({ name, ftid: name, categories, position });
  const profile = { place: { categories: ['Plumber', 'Service establishment', 'Corporate office'] } };
  const electrician = { service: 'electrician', rivals: [1, 2, 3, 4, 5].map((position) => row(`Example Electrical ${position}`, position, 'Electrician', position % 2 ? 'Service establishment' : 'Corporate office')) };
  assert.deepEqual(byTrade({ services: [electrician] }, profile).dropped.map((entry) => entry.service), ['electrician'], 'sharing only catch-alls with the profile: another trade');
  const blank = { service: 'handyman', rivals: [row('Example Handyman Co', 1, 'Service establishment')] };
  assert.deepEqual(byTrade({ services: [blank] }, profile).dropped, [], 'rows with only a catch-all count as unread: kept, no guess');
  const primaryCatchAll = { place: { categories: ['Service establishment', 'Plumber'] } };
  const plumbing = { service: 'plumber', rivals: [row('Quayside Plumbing', 1, 'Plumber', 'Corporate office')] };
  assert.deepEqual(byTrade({ services: [plumbing] }, primaryCatchAll).dropped, [], "a catch-all primary is passed over; the profile's real category keeps it");
});

test('another trade: fewer than 5 read, a majority of those read keeps a search', () => {
  const row = (name, position, ...categories) => ({ name, ftid: name, categories, position });
  const profile = { place: { categories: ['Plumber'] } };
  const search = (...matching) => ({ service: 'blocked drains', rivals: [...matching.map((match, index) => row(`Example Row ${index}`, index + 1, match ? 'Plumber' : 'Drainage service')), row('Unread Row', 9)] });
  assert.deepEqual(byTrade({ services: [search(true, true, false)] }, profile).dropped, [], '2 of 3 read: kept');
  assert.equal(byTrade({ services: [search(true, false, false)] }, profile).dropped.length, 1, '1 of 3 read: another trade');
  assert.deepEqual(byTrade({ services: [search(true, false)] }, profile).dropped.length, 1, '1 of 2 read: no majority, another trade');
  const none = { service: 'blocked drains', rivals: [row('Unread Row', 1), { name: 'Bare Row', position: 2 }] };
  assert.deepEqual(byTrade({ services: [none] }, profile).dropped, [], 'none read: kept');
});

// A home builder whose "home renovations" search brings up mostly renovation firms: 2 of 5 share "Home builder".
const builder = { place: { categories: ['Home builder'] } };
const tradeRow = (name, position, ...categories) => ({ name, ftid: name, categories, position });
const renovations = () => ({ service: 'Renovations', query: 'home renovations', rivals: [tradeRow('Example Renovate Co', 1, 'Remodeler'), tradeRow('Example Renovations', 2, 'Remodeler', 'Kitchen remodeler'), tradeRow('Example Homes and Renovations', 3, 'Home builder', 'Remodeler'), tradeRow('Example Bath Co', 4, 'Bathroom remodeler', 'Remodeler', 'Service establishment'), tradeRow('Example Builders', 5, 'Home builder')] });
const customHomes = () => ({ service: 'Custom homes', query: 'custom home builder', rivals: [1, 2, 3, 4, 5].map((position) => tradeRow(`Example Homes ${position}`, position, position < 4 ? 'Home builder' : 'Custom home builder')) });
const calls = (renovationsCall = {}, customCall = {}) => ({ services: [{ name: 'Custom homes', search: 'custom home builder', reasons: ['r'], page: null, ...customCall }, { name: 'Renovations', search: 'home renovations', reasons: ['r'], page: null, ...renovationsCall }] });
const OWN = { trade: 'own', trade_why: 'it lists renovations among its Google services; a homeowner renovating would hire these firms', matched: '2 of 5' };

test("a flagged search the profile step called its own is kept, and the category advice gets the categories its rivals hold that the profile lacks, with counts", () => {
  const { rivals, dropped, judged, searches } = byTrade({ services: [customHomes(), renovations()] }, builder, calls(OWN));
  assert.deepEqual(rivals.services.map((set) => set.service), ['Custom homes', 'Renovations'], 'kept, a search like any');
  assert.deepEqual(dropped, []);
  assert.deepEqual(searches.map((search) => [search.service, search.by]), [['Custom homes', 'count'], ['Renovations', 'call']]);
  assert.deepEqual(judged, [{ service: 'Renovations', search: 'home renovations', matched: '2 of 5', why: OWN.trade_why, missing: [{ category: 'Remodeler', held: 4 }, { category: 'Kitchen remodeler', held: 1 }, { category: 'Bathroom remodeler', held: 1 }] }], 'catch-alls never counted');
  const rows = run((input) => {
    input.profile.place.categories = ['Home builder'];
    input.rivals.services = [customHomes(), renovations()];
    input.services = calls(OWN);
  });
  const secondaries = row(rows, 'profile-category', 'secondaries')[0];
  assert.deepEqual(secondaries.judged[0].missing[0], { category: 'Remodeler', held: 4 });
  assert.match(secondaries.judge, /the counts are evidence, not the answer: advise the one category that best names that search's work and is true of the business, never a broad one only because most hold it/);
  assert.match(secondaries.judge, /Kept on the rivals step's call.*"home renovations" \(2 of 5 share one; it lists renovations.*Remodeler 4, Kitchen remodeler 1, Bathroom remodeler 1\)/);
  assert.match(row(rows, 'profile-category', 'primary')[0].saw, /"Renovations": Remodeler 4/, 'its rivals are compared like any');
  assert.equal(row(rows, 'profile-category', 'primary')[0].judged, undefined, 'the data is on the secondaries row alone');
});

test('a flagged search the profile step called another trade is left out, and only the chat names it', () => {
  const { rivals, dropped, judged, searches } = byTrade({ services: [customHomes(), renovations()] }, builder, calls({ trade: 'other', trade_why: 'kitchen and bathroom fitters', matched: '2 of 5' }));
  assert.deepEqual(rivals.services.map((set) => set.service), ['Custom homes']);
  assert.deepEqual(dropped.map((entry) => [entry.service, entry.reason]), [['Renovations', OTHER_TRADE]]);
  assert.deepEqual(judged, []);
  assert.deepEqual(searches[1], { service: 'Renovations', kept: false, by: 'call', call: 'other' });
  const rows = run((input) => {
    input.profile.place.categories = ['Home builder'];
    input.rivals.services = [customHomes(), renovations()];
    input.services = calls({ trade: 'other' });
  });
  assert.equal(row(rows, 'profile-category', 'secondaries')[0].judged, undefined);
  assert.doesNotMatch(row(rows, 'profile-category', 'primary')[0].saw, /Renovations|Remodeler/);
});

test("the profile step's call stands over the count, either way; a phrase it tried or dropped is another trade", () => {
  assert.deepEqual(byTrade({ services: [customHomes()] }, builder, calls({}, { trade: 'other' })).dropped.map((entry) => entry.service), ['Custom homes'], '3 of 5, called another trade: left out');
  const tried = { services: [{ name: 'Renovations', search: 'renovation builder', reasons: ['r'], trade: 'own', tried: ['home renovations'] }] };
  assert.deepEqual(byTrade({ services: [renovations()] }, builder, tried).searches[0], { service: 'Renovations', kept: false, by: 'call', call: 'other' }, 'a phrase in tried: another trade, though the service is its own');
  const left = byTrade({ services: [renovations()], dropped: [{ service: 'Renovations', query: 'home renovations', reason: OTHER_TRADE }] }, builder, calls(OWN));
  assert.equal(left.rivals.services.length, 1, 'kept on the call: the closer search stands');
  const noQuery = { service: 'home renovations', rivals: renovations().rivals };
  assert.equal(byTrade({ services: [noQuery] }, builder, calls(OWN)).judged.length, 1, 'a set with no query: matched on its phrase');
  assert.equal(tradeCall({ service: 'Renovations', query: 'kitchen renovations' }, calls(OWN)), null, 'another phrase of the same service: no call');
  assert.deepEqual(tradeCall({ service: 'Renovations', query: 'Home  Renovations' }, calls(OWN)), { trade: 'own', why: OWN.trade_why });
});

test('no call recorded: the count decides, as before; 3 of 5 needs no call', () => {
  for (const services of [null, calls(), { services: [] }]) {
    const { rivals, dropped, judged, searches } = byTrade({ services: [customHomes(), renovations()] }, builder, services);
    assert.deepEqual(rivals.services.map((set) => set.service), ['Custom homes'], 'the flagged search left out by the count');
    assert.deepEqual(dropped.map((entry) => entry.service), ['Renovations']);
    assert.deepEqual(judged, []);
    assert.deepEqual(searches.map((search) => search.by), ['count', 'flag']);
  }
  const { judged, searches } = byTrade({ services: [customHomes()] }, builder, calls());
  assert.deepEqual([judged, searches[0].by], [[], 'count'], '3 of 5 with no call: kept, nothing to advise');
});

test('--trade prints each search kept, why, and each flag to decide', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gbp-trade-'));
  mkdirSync(join(dir, 'data'));
  writeFileSync(join(dir, 'data/profile.json'), JSON.stringify(builder));
  writeFileSync(join(dir, 'data/rivals.json'), JSON.stringify({ services: [customHomes(), renovations()] }));
  const trade = () => new Promise((done, fail) => execFile('node', [join(dirname(fileURLToPath(import.meta.url)), 'gbp-checks.mjs'), '--dir', dir, '--trade'], (error, stdout) => (error ? fail(error) : done(stdout))));
  try {
    assert.match(await trade(), /kept "Custom homes": 3 of 5 rows share a category: home builder\nflag "Renovations": 2 of 5 rows share a category: decide; its rows are Remodeler, Kitchen remodeler, Home builder, Bathroom remodeler, Service establishment\n/);
    writeFileSync(join(dir, 'data/services.json'), JSON.stringify(calls(OWN)));
    assert.match(await trade(), /kept "Renovations" on the rivals step's call: 2 of 5 rows share a category; it lists renovations[^;]*; a homeowner[^;]*; its rivals hold, the profile lacks: Remodeler 4, Kitchen remodeler 1, Bathroom remodeler 1\n/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the primary row carries the main service, services.json's first, and its search's rivals' primaries: each one's first category", () => {
  const rivalsOf = (set) => ({ services: [set, renovations()] });
  const homes = customHomes();
  homes.rivals[0].categories = ['Home builder', 'Custom home builder', 'Service establishment'];
  homes.rivals.push({ ...tradeRow('Example Sponsored Homes', 0, 'Custom home builder'), paid: true });
  const rows = run((input) => {
    input.profile.place.categories = ['Home builder'];
    input.rivals = rivalsOf(homes);
    input.services = calls(OWN);
  });
  const primary = row(rows, 'profile-category', 'primary')[0];
  assert.equal(primary.main.service, 'Custom homes');
  assert.equal(primary.main.search, 'custom home builder');
  assert.equal(primary.main.searched, true);
  assert.deepEqual(primary.main.rivals.map((rival) => rival.primary), ['Home builder', 'Home builder', 'Home builder', 'Custom home builder', 'Custom home builder'], 'the top 5 unpaid, by position');
  assert.deepEqual(primary.main.rivals[0].categories, ['Home builder', 'Custom home builder', 'Service establishment'], 'all their categories too');
  assert.deepEqual(primary.main.primaries, [{ category: 'Home builder', held: 3 }, { category: 'Custom home builder', held: 2 }]);
  assert.match(primary.saw, /The main service: Custom homes \(services\.json's first\); the top 5 for "custom home builder" have as their primary: Home builder 3, Custom home builder 2\./);
  assert.match(primary.judge, /The main service \(the row's "main"\) picks the primary: the most specific Google category that truly describes it/);
  assert.match(primary.judge, /a check only: where most differ from your pick, the fix says so; they never decide/);
  assert.match(primary.judge, /the old primary kept as an additional category/);
  assert.doesNotMatch(primary.judge, /most of the rivals .* hold/);
  assert.equal(row(rows, 'profile-category', 'secondaries')[0].main, undefined, 'only the primary row carries it');

  const second = mainService({ services: [{ name: 'Renovations', search: 'home renovations' }] }, rivalsOf(customHomes()));
  assert.deepEqual([second.service, second.searched, second.primaries], ['Renovations', true, [{ category: 'Remodeler', held: 2 }, { category: 'Home builder', held: 2 }, { category: 'Bathroom remodeler', held: 1 }]], 'matched by the search phrase');
  assert.deepEqual(mainService(null, rivalsOf(homes)), null, 'no services.json: no main service');
  assert.deepEqual(mainService({ services: [{ name: 'Granny flats', search: 'granny flat builder' }] }, rivalsOf(homes)), { service: 'Granny flats', search: 'granny flat builder', searched: false, rivals: [], primaries: [] }, 'no search of its own kept');
  const none = row(run(), 'profile-category', 'primary')[0];
  assert.equal(none.main, undefined);
  assert.match(none.saw, /No services list was written/);
});

// --open: every row the checks can leave to judge, with the data its judge text rests on. Each variant turns on the
// rows the fixture alone doesn't reach; together they reach every check that can carry `judge`.
const OPEN_KEYS = ['profile-real/duplicates', 'profile-real/name', 'details-match-everywhere/address', 'profile-category/primary', 'profile-category/secondaries', 'profile-services-attributes/main', 'profile-description', 'profile-hours/closed', 'profile-links-own/website', 'socials-match/profile', 'negative-reviews-answered/replies', 'negative-reviews-answered/clinic-replies'];
const openVariants = () => {
  const base = (input) => {
    input.site.summary.hours_ld = ['Mo-Fr 07:00-17:00'];
    input.profile.notes = ['The sign at the door reads Harbourline Plumbing.'];
    input.services = { services: [{ name: 'Plumbing', search: 'plumber' }, { name: 'Hot water repairs', search: 'hot water repairs' }] };
    return input;
  };
  const a = base(fixture());
  a.listings.listings.push({ name: 'Harbourline Plumbing Rockingham', ftid: '0xb:0xc', relation: 'second-service', count: 5, address: '3 Quay Rd, Rockingham WA 6168', note: 'its own van and staff' }, { name: 'Sam Example, Harbourline Plumbing', ftid: '0xd:0xe', relation: 'practitioner', count: 2 });
  Object.assign(a.profile.place, { name: 'Harbourline Plumbing and Gas Fremantle Pty Ltd', address: '40 Pier Rd, Fremantle WA 6160', website: 'https://www.harbourline-plumbing.example/', booking: 'https://book.harbourline.example/fremantle' });
  a.profile.place.flags.temporarily_closed = true;
  a.links = { website: { ok: true, status: 200, servedAt: 'https://www.harbourline-plumbing.example/' }, booking: { ok: true, status: 200, servedAt: 'https://book.harbourline.example/fremantle' } };
  a.profile.panel.profiles.push({ label: 'Instagram', url: 'https://www.instagram.com/harbourline_old', utm: false });
  a.reviews.read.identical_replies = [{ text: 'Thanks so much for your kind words, we appreciate it!', count: 5 }];
  const b = base(fixture());
  b.profile.clinic = true;
  b.site.summary.names = ['Quay Street Plumbing'];
  return [a, b];
};

test('--open prints every row left to judge, with each field it cites, and writes nothing', async () => {
  const judgeLines = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'gbp-checks.mjs'), 'utf8').split('export function checks(')[1].split('\n').filter((line) => /\bjudge: /.test(line));
  assert.deepEqual(judgeLines.filter((line) => !/\bcites: /.test(line)), [], 'every check that can carry judge names the fields it cites');
  const script = join(dirname(fileURLToPath(import.meta.url)), 'gbp-checks.mjs');
  const seen = new Set();
  for (const input of openVariants()) {
    const dir = mkdtempSync(join(tmpdir(), 'gbp-open-'));
    try {
      mkdirSync(join(dir, 'data'));
      const files = { site: input.site, profile: input.profile, listings: input.listings, rivals: input.rivals, reviews: input.reviews, photos: input.photos, services: input.services };
      for (const [name, value] of Object.entries(files)) writeFileSync(join(dir, `data/${name}.json`), JSON.stringify(value));
      const rows = checks({ ...input, catalogue });
      const written = `${JSON.stringify({ checked_at: 'then', business: input.profile.place.name, rows }, null, 1)}\n`;
      writeFileSync(join(dir, 'data/checks.json'), written);
      const out = await new Promise((done, fail) => execFile('node', [script, '--dir', dir, '--open'], (error, stdout) => (error ? fail(error) : done(stdout))));
      assert.equal(readFileSync(join(dir, 'data/checks.json'), 'utf8'), written, 'checks.json is left as it was');
      assert.equal(out, `${openRows(JSON.parse(written), files, catalogue)}\n`);
      assert.match(out, new RegExp(`^${rows.filter((entry) => entry.judge).length} rows to judge, of ${rows.length}\\.`));
      const settled = rows.filter((entry) => !entry.judge && ['fail', 'warn'].includes(entry.state));
      for (const entry of settled) assert.ok(out.includes(`\n${entry.id}${entry.part ? `/${entry.part}` : ''}: ${entry.state}: ${entry.saw || entry.why}\n`), 'each settled fail or warning is a line, for its fix or site note');
      for (const id of new Set([...rows.filter((entry) => entry.judge), ...settled].map((entry) => entry.id))) assert.ok(out.includes(`\n${id}: ${catalogue.checks.find((check) => check.id === id).why} Sources: ${rows.find((entry) => entry.id === id).sources.join(' ')}`), `${id}'s why and sources`);
      for (const entry of rows.filter((item) => item.judge)) {
        const key = `${entry.id}${entry.part ? `/${entry.part}` : ''}`;
        seen.add(key);
        const block = out.split('\n## ').find((part) => part.startsWith(`${key}: ${entry.state}\njudge: ${entry.judge}\n`) && (entry.cites ?? []).every((path) => part.includes(`${path.replace('.', '.json ')}: ${JSON.stringify(cited(files, path))}`)));
        assert.ok(block, `${key} is printed with its judge text and every field it cites`);
        assert.ok(entry.cites?.length, `${key} cites the data it rests on`);
        for (const path of entry.cites) assert.notEqual(cited(files, path), undefined, `${key}: ${path} is a field the data has`);
        if (entry.main) assert.ok(block.includes(`main: ${JSON.stringify(entry.main)}`), `${key} prints its main`);
      }
      for (const entry of rows.filter((item) => !item.judge)) assert.ok(!out.includes(`## ${entry.id}${entry.part ? `/${entry.part}` : ''}: ${entry.state}\nsaw`), 'a settled row is left out');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  assert.deepEqual([...seen].sort(), [...OPEN_KEYS].sort(), 'the variants reach every check that can carry judge');
});

test('--open: a row the judge has decided drops out; a field the data lacks says so; cited reads lists with *', () => {
  const data = { services: { services: [{ name: 'Plumbing' }, { name: 'Gas fitting' }] }, profile: { place: { categories: ['Plumber'] } } };
  assert.deepEqual(cited(data, 'services.services.*.name'), ['Plumbing', 'Gas fitting']);
  assert.equal(cited(data, 'site.summary.names'), undefined);
  const out = openRows({ rows: [{ id: 'profile-category', part: 'secondaries', state: 'unchecked', saw: 'Plumber.', judge: 'Decide.', cites: ['profile.place.categories', 'site.summary.names'] }, { id: 'profile-description', part: null, state: 'pass', saw: 'Fine.' }] }, data);
  assert.equal(out, '1 row to judge, of 2. Fields cited as <file>.json <path>.\n\n## profile-category/secondaries: unchecked\njudge: Decide.\nsaw: Plumber.\nprofile.json place.categories: ["Plumber"]\nsite.json summary.names: (not in the data)\n\n# Settled, each needing a fix (0)\n\n# The checks: why, and sources\nprofile-category: (no why in the catalogue) Sources: none');
});
