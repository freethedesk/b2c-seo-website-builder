import assert from 'node:assert/strict';
import { test } from 'node:test';

import { hoursOf, ldBlocks, ldHours, normPhone, pagesToRead, readSite, readSitePage, reviewAsks, textOf } from './site-nap.mjs';

const HOME = `<!doctype html><html><head><title>Harbourline Plumbing | Fremantle Plumber</title>
<meta property="og:site_name" content="Harbourline Plumbing">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Plumber","name":"Harbourline Plumbing","telephone":"+61 412 345 678","address":{"streetAddress":"12 Wharf St"}}</script>
<style>.x{color:red}</style><script>var phone = '0400 000 000';</script></head>
<body><header><a href="tel:0412345678">Call 0412 345 678</a> <a href="mailto:hello@harbourline.example">Email</a></header>
<nav><a href="/services/">Services</a><a href="/contact-us/">Get in touch</a><a href="/about/">About</a><a href="https://elsewhere.example/contact">Partner</a><a href="/brochure.pdf">Brochure</a></nav>
<p>We service Fremantle, Spearwood and Coogee.</p>
<p>Mon - Fri 7am - 5pm</p>
<p>Happy with our work? Leave us a Google review! Not happy? Please call us first so we can make it right.</p>
<p>Leave a review and go in the draw to win a $100 voucher.</p>
<a href="https://g.page/r/AbC123/review">Review us</a>
<a href="https://www.facebook.com/harbourlineplumbing/">Facebook</a><a href="https://www.facebook.com/sharer/sharer.php?u=x">Share</a>
<iframe src="https://www.google.com/maps/embed?pb=!1m18!1s0x2a32983065003313%3A0x7559de009a06c83!2sHarbourline"></iframe>
<!-- old address: 4 Old Rd, Spearwood WA 6163 -->
<div class="hidden">Call 08 9123 4567</div>
<footer>12 Wharf St, Fremantle WA 6160 &copy; 2026 Harbourline Plumbing Pty Ltd. All rights reserved.</footer>
</body></html>`;

test('phones fold to their digits from 0', () => {
  assert.equal(normPhone('+61 412 345 678'), '0412345678');
  assert.equal(normPhone('(08) 9123 4567'), '0891234567');
  assert.equal(normPhone('61891234567'), '0891234567');
});

test('a page: its contact details, names, place ids, socials, hours, areas and what it hides', () => {
  const page = readSitePage('https://www.harbourline.example/', HOME);
  assert.deepEqual(page.tels, ['0412345678']);
  assert.deepEqual(page.emails, ['hello@harbourline.example']);
  assert.ok(page.phones.includes('0412 345 678'));
  assert.ok(!page.phones.includes('0400 000 000'), 'a script is not text');
  assert.ok(page.addresses.some((line) => /12 Wharf St, Fremantle WA 6160/.test(line)));
  assert.equal(page.ld[0].name, 'Harbourline Plumbing');
  assert.ok(page.names.includes('Harbourline Plumbing'));
  assert.ok(page.names.includes('Harbourline Plumbing Pty Ltd'), 'the copyright line');
  assert.ok(page.placeIds.includes('0x2a32983065003313:0x7559de009a06c83'));
  assert.deepEqual(page.socials, ['https://www.facebook.com/harbourlineplumbing'], 'share links are not the business\'s');
  assert.deepEqual(page.hours, ['Mon - Fri 7am - 5pm']);
  assert.ok(page.areas.some((line) => /Fremantle, Spearwood and Coogee/.test(line)));
  assert.ok(page.comments.some((line) => /4 Old Rd/.test(line)));
  assert.ok(page.hidden.some((line) => /08 9123 4567/.test(line)));
  assert.equal(textOf('<p>a &amp; b</p>'), 'a & b');
});

test('how it asks for reviews: a reward, a gate, and the review link', () => {
  const asks = readSitePage('https://www.harbourline.example/', HOME).asks;
  assert.ok(asks.reward.some((line) => /draw to win a \$100 voucher/.test(line)));
  assert.equal(asks.gate.length, 2);
  assert.match(asks.gate[1], /^Not happy\? Please call/);
  assert.deepEqual(asks.links, ['https://g.page/r/AbC123/review']);
  assert.deepEqual(reviewAsks('We would love your honest review on Google.'), { reward: [], gate: [], links: [] });
});

test('the pages read next: its own contact-like pages, contact first, never files or other sites', () => {
  assert.deepEqual(pagesToRead(HOME, 'https://www.harbourline.example/'), ['https://www.harbourline.example/contact-us/', 'https://www.harbourline.example/about/']);
});

test('a site read with a stand-in fetcher, and a page that fails', async () => {
  const pages = {
    'https://www.harbourline.example/': HOME,
    'https://www.harbourline.example/contact-us/': '<html><body><p>Call 0412 345 678</p><p>Unit 3, 12 Wharf St, Fremantle WA 6160</p></body></html>',
  };
  const fetcher = async (url) => (pages[url] ? { ok: true, status: 200, url, type: 'text/html; charset=utf-8', bytes: Buffer.from(pages[url]) } : { ok: false, status: 404, url, error: 'status 404' });
  const site = await readSite('www.harbourline.example', [], fetcher);
  assert.equal(site.pages.length, 2);
  assert.deepEqual(site.fetched.map((entry) => entry.error ?? 'ok'), ['ok', 'ok', 'status 404']);
  assert.deepEqual(site.summary.phones[0], { phone: '0412345678', pages: ['https://www.harbourline.example/', 'https://www.harbourline.example/contact-us/'] });
  assert.equal(site.summary.asks.gate.length, 1);
});

test('hours: a day and its times in separate cells, 24-hour times, and the JSON-LD hours apart', () => {
  const raw = `<ul><li><span>Monday</span><span>9:00 AM - 5:00 PM</span></li><li><span>Sat</span><span>Closed</span></li></ul>
<p>Tue to Thu: 08:00 - 16:30</p><p>We opened on Monday 3 March.</p>
<script type="application/ld+json">{"@type":"LocalBusiness","name":"Harbourline Plumbing","openingHours":["Fr 07:00-12:00"],
"openingHoursSpecification":[{"@type":"OpeningHoursSpecification","dayOfWeek":["https://schema.org/Monday","Tuesday"],"opens":"07:00:00","closes":"17:00:00"},
{"dayOfWeek":"Sunday","opens":"","closes":""}]}</script>`;
  assert.deepEqual(hoursOf(textOf(raw)), ['Tue to Thu: 08:00 - 16:30', 'Monday 9:00 AM - 5:00 PM', 'Sat Closed']);
  assert.deepEqual(ldHours(ldBlocks(raw)), ['Fr 07:00-12:00', 'Monday, Tuesday: 07:00-17:00', 'Sunday: closed']);
  assert.deepEqual(readSitePage('https://www.harbourline.example/', raw).hoursLd, ['Fr 07:00-12:00', 'Monday, Tuesday: 07:00-17:00', 'Sunday: closed']);
});
