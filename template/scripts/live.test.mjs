import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createJiti } from 'jiti';

import { problemsOf } from './live-check.mjs';

const src = fileURLToPath(new URL('../src', import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
const live = await jiti.import(`${src}/lib/live.ts`);
const { site: example } = await jiti.import(`${src}/content/data.ts`);

const REAL = 'https://www.harbourplumbing.com.au/';
const FORMS = { to: 'office@harbourplumbing.com.au', from: 'enquiries@send.harbourplumbing.com.au' };

function siteWith(business = {}, { add = [], settings } = {}) {
  const b = { ...example.business, ...business };
  const canonical = (p) => new URL(p, b.url).href;
  return {
    ...example,
    business: b,
    settings: settings ?? example.settings,
    helpers: { ...example.helpers, canonical },
    entries: () => [...example.entries(), ...add],
  };
}

const page = (id, path, blocks = []) => ({ id, kind: 'page', html: '', data: { title: id, path, metaDescription: `${id} page`, blocks } });
const stub = page('stub-gallery', '/gallery/');
const cart = page('cart', '/cart/', [{ type: 'cart' }]);

test('a preview: noindex on every page, robots.txt blocks everything and names no sitemap', () => {
  assert.deepEqual(live.liveMetadata(example.business), { robots: { index: false, follow: false } });
  assert.deepEqual(live.liveMetadata({ ...example.business, live: { mode: 'preview', searchConsole: 'abc' } }), { robots: { index: false, follow: false } });
  assert.deepEqual(live.robotsFor(example), { rules: { userAgent: '*', disallow: '/' } });
  assert.deepEqual(live.liveProblems(siteWith({ url: '' }, { add: [stub] })), [], 'a preview is never refused');
});

test('live: no noindex, the Search Console tag where set, robots.txt allows crawling and names the sitemap', () => {
  const site = siteWith({ url: REAL, live: { mode: 'live', searchConsole: 'abc123', forms: FORMS } });
  assert.deepEqual(live.liveMetadata(site.business), { verification: { google: 'abc123' } });
  assert.deepEqual(live.liveMetadata({ ...site.business, live: { mode: 'live' } }), {});
  assert.deepEqual(live.robotsFor(site), {
    rules: [
      { userAgent: '*', allow: '/' },
      { userAgent: live.AI_USER_AGENTS, allow: '/', disallow: '/api/' },
    ],
    sitemap: `${REAL}sitemap.xml`,
  });
  assert.deepEqual(live.liveProblems(site), []);
});

test('the sitemap lists every page at its real address, home first, and leaves out stubs and private pages', () => {
  const site = siteWith({ url: REAL }, { add: [stub, cart] });
  const urls = live.sitemapFor(site).map((entry) => entry.url);
  assert.equal(urls[0], REAL);
  assert.ok(urls.includes(`${REAL}services/gas-fitting/`));
  assert.equal(urls.length, example.entries().length);
  assert.ok(!urls.some((url) => /gallery|cart/.test(url)));
});

test('llms.txt: the name, the description, how to reach the business, services then pages, all at the real address', () => {
  const text = live.llmsFor(siteWith({ url: REAL }, { add: [stub, cart] }));
  assert.match(text, /^# Example Plumbing & Gas\n\n> /);
  assert.match(text, /- Phone \(Office\): \(08\) 5550 1234/);
  assert.match(text, /- Email: hello@example\.com/);
  assert.ok(text.indexOf('## Services') < text.indexOf('## Pages'));
  assert.match(text, /- \[Gas fitting\]\(https:\/\/www\.harbourplumbing\.com\.au\/services\/gas-fitting\/\): /);
  assert.doesNotMatch(text, /gallery|\/cart\//);
});

test('the manifest names the business and uses the favicon', () => {
  const manifest = live.manifestFor(example, '/favicon.png');
  assert.equal(manifest.name, 'Example Plumbing & Gas');
  assert.equal(manifest.start_url, '/');
  assert.deepEqual(manifest.icons, [{ src: '/favicon.png', sizes: 'any', type: 'image/png' }]);
  assert.equal(live.manifestFor(example).icons, undefined);
});

test('a real address: not an example, a local name, an IP or something that is not a web address', () => {
  for (const url of [REAL, 'https://harbour.plumbing/', 'http://shop.example-plumbing.com/']) assert.ok(live.isRealAddress(url), url);
  for (const url of [undefined, '', 'harbourplumbing.com.au', 'https://www.example.com/', 'https://example.org', 'https://site.invalid/', 'http://localhost:4400/', 'http://127.0.0.1/', 'ftp://harbour.com.au/', 'https://intranet/']) {
    assert.ok(!live.isRealAddress(url), String(url));
  }
});

test('live mode is refused with no real address, an enquiry form with nowhere to send, a sign-up with no post, or stubs', () => {
  const problems = live.liveProblems(siteWith({ live: { mode: 'live' } }, { add: [stub] }));
  assert.equal(problems.length, 3);
  assert.match(problems[0], /real address in `url` \(now "https:\/\/www\.example\.com\/"\)/);
  assert.match(problems[1], /needs `live\.forms`, where the enquiry form sends/);
  assert.match(problems[2], /1 page not built yet \(\/gallery\/\)/);

  const signup = { ...example.settings, footer: { ...example.settings.footer, signup: { title: 'News' } } };
  const noForm = { url: REAL, enquiryForm: undefined, live: { mode: 'live' } };
  assert.match(live.liveProblems(siteWith(noForm, { settings: signup })).join('\n'), /needs `footer\.signup\.send`/);
  const posted = { ...signup, footer: { ...signup.footer, signup: { title: 'News', send: { action: 'https://list.example.net/subscribe', emailName: 'EMAIL' } } } };
  assert.deepEqual(live.liveProblems(siteWith(noForm, { settings: posted })), [], 'a sign-up box needs no live.forms');
  assert.deepEqual(live.liveProblems(siteWith(noForm)), [], 'a site with no form needs no live.forms');
  assert.throws(() => live.assertLive(siteWith({ live: { mode: 'live' } })), /cannot go live/);
});

test("live-check: a live site with more old addresses than Cloudflare's redirects file holds is refused", () => {
  const site = siteWith({ url: REAL, live: { mode: 'live', forms: FORMS } });
  const many = Array.from({ length: 2001 }, (_, i) => ({ from: `/old-${i}/`, to: '/' }));
  assert.deepEqual(problemsOf(site, live, many.slice(0, 2000)), []);
  assert.match(problemsOf(site, live, many).join('\n'), /1 old address over Cloudflare's 2000 redirects/);
  assert.deepEqual(problemsOf(example, live, many), [], 'a preview is not refused for it');
});
