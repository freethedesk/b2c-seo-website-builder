import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createJiti } from 'jiti';

import { factsOf, guideFor, hostsOf, lookupEmail, nameWorker, workerName } from './launch-guide.mjs';

const src = fileURLToPath(new URL('../src', import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
const live = await jiti.import(`${src}/lib/live.ts`);
const { site: example } = await jiti.import(`${src}/content/data.ts`);

const REAL = 'https://www.harbourplumbing.com.au/';

function siteWith(business = {}, { signup } = {}) {
  const settings = signup ? { ...example.settings, footer: { ...example.settings.footer, signup } } : example.settings;
  return { ...example, business: { ...example.business, url: REAL, ...business }, settings };
}

const DATE = { date: '2026-12-10' };
const guide = (site, options = {}, dns = null) => guideFor(factsOf(site, live, options), dns, DATE);
const headings = (text) => [...text.matchAll(/^## (\d+)\. (.+)$/gm)].map((m) => `${m[1]}. ${m[2]}`);

test('the steps come in the roadmap order, each one the person does says what does not work until then', () => {
  const text = guide(siteWith());
  assert.deepEqual(headings(text), [
    '1. A private GitHub repository (you)',
    '2. The site on Cloudflare, at its free address, still a preview (you)',
    '3. Email records: the hard stop (you)',
    '4. Where the enquiry form sends: Resend (you)',
    '5. Keep bots off the form: Turnstile (you, recommended)',
    '6. Lock the accounts and the domain (you)',
    '7. Live mode',
    '8. Put the site on www.harbourplumbing.com.au (you)',
    '9. Check the live site',
    '10. Google Search Console (you)',
    '11. Keep the old site a few weeks (you)',
  ]);
  const sections = text.split(/^## /m).slice(1);
  for (const section of sections.filter((s) => /^\d+\. .*\(you\)/.test(s) && !/^(3|11)\./.test(s))) {
    assert.match(section, /\*\*Until this is done:\*\*/, section.split('\n')[0]);
  }
  assert.match(text, /\*\*Stop here until this step is done\.\*\*/);
  assert.match(text, /Do not cancel the old hosting until email has moved/);
  assert.match(text, /We'll walk you through it, or you can arrange for someone to do it for you\./);
  assert.match(text, /The business owns its domain and every account here/);
  assert.match(text, /added as a member/);
});

test("the guide is the site's own: its name, domain, Worker, inbox and pages", () => {
  const text = guide(siteWith(), { worker: 'site' });
  assert.match(text, /^# Going live: Example Plumbing & Gas$/m);
  assert.match(text, /Name the Worker `example-plumbing`/, "the template's placeholder name gives way to the slug");
  assert.match(text, /Build command: `npm run build`\. Deploy command: `npx wrangler deploy`/);
  assert.match(text, /name `RESEND_API_KEY`/);
  assert.match(text, /forms: \{ to: 'hello@example\.com', from: 'website@harbourplumbing\.com\.au' \}/);
  assert.match(text, /searchConsole: 'THE-CODE-FROM-SEARCH-CONSOLE'/);
  assert.match(text, /\*\*Custom Domain\*\*: `www\.harbourplumbing\.com\.au`/);
  assert.match(text, /the template \*\*Redirect from root to WWW\*\*/);
  assert.match(text, /https:\/\/www\.harbourplumbing\.com\.au\/sitemap\.xml lists 10 pages/);
  assert.match(text, /- https:\/\/www\.harbourplumbing\.com\.au\/services\/gas-fitting\//);
  assert.doesNotMatch(text, /\/privacy\/$/m, 'the privacy page is not one to ask Google for');
  assert.doesNotMatch(text, /undefined|null|NaN/);
});

test('steps that do not apply are left out: no form, no sign-up, analytics set or not', () => {
  const plain = guide(siteWith({ enquiryForm: undefined }));
  assert.doesNotMatch(plain, /Resend|RESEND_API_KEY|forms:|test enquiry|An enquiry arrives/);
  assert.doesNotMatch(plain, /Turnstile|TURNSTILE/);
  assert.match(plain, /^## 4\. Lock the accounts and the domain \(you\)$/m);
  assert.doesNotMatch(plain.split('## 4.')[1].split('## 5.')[0], /Resend/, 'no form: no Resend account to lock');
  assert.match(plain, /^## 5\. Live mode$/m, 'the steps after close up');
  assert.match(plain, /In the property from step 5, press/);
  assert.doesNotMatch(plain, /sign-up|Sign-up/);
  assert.match(plain, /\*\*You, optional:\*\* to measure calls/, 'no analytics: offered once, as optional');
  assert.doesNotMatch(plain, /Measuring works/);

  const full = guide(
    siteWith({ live: { analyticsId: 'G-ABC1234' }, bookingUrl: 'https://bookings.example.net/harbour' }),
    {},
  );
  assert.doesNotMatch(full, /You, optional/);
  assert.match(full, /analyticsId: 'G-ABC1234',/);
  assert.match(full, /Measuring works:.*call_click.*booking_click.*generate_lead/);
  assert.match(full, /mark `generate_lead` as key events/);
  assert.match(full, /the booking button opens `bookings\.example\.net`/);

  const signup = guide(siteWith({}, { signup: { title: 'Join our list', send: { action: 'https://lists.example.net/subscribe', emailName: 'EMAIL' } } }));
  assert.match(signup, /- Sign-up box: posts to `lists\.example\.net`/);
  assert.match(signup, /A sign-up reaches the list:.*"Join our list".*`lists\.example\.net`/);
});

test("old addresses: a few to try, and the ones Cloudflare's file can't hold, with a rule for a query string", () => {
  const redirects = [
    { from: '/old-gas/', to: '/services/gas-fitting/' },
    { from: '/?page_id=12', to: '/about/' },
    { from: '/about/', to: '/contact/' },
  ];
  const text = guide(siteWith(), { redirects });
  assert.match(text, /- Old addresses: 3 old addresses sent on to their new pages; 2 that Cloudflare's file can't hold are listed in step 9/);
  assert.match(text, /- https:\/\/www\.harbourplumbing\.com\.au\/old-gas\/ → \/services\/gas-fitting\//);
  assert.match(text, /`\/\?page_id=12` \(to \/about\/\): Cloudflare matches no query string/);
  assert.match(text, /`\/about\/` \(to \/contact\/\): still a page of the site/);
  assert.match(text, /`\(http\.request\.uri\.path eq "\/" and http\.request\.uri\.query eq "page_id=12"\)`/);
  assert.match(text, /\*\*Static\*\*, `https:\/\/www\.harbourplumbing\.com\.au\/about\/`, 301/);
  assert.doesNotMatch(guide(siteWith()), /Old addresses/, 'no old addresses: no line, no check');
});

/** A resolver answering from `zone` (name -> { ns, mx, txt, a }); any other name has no data. */
function resolverOf(zone, { down = false } = {}) {
  const ask = (kind) => async (name) => {
    if (down) throw Object.assign(new Error('timeout'), { code: 'ETIMEOUT' });
    const records = zone[name]?.[kind];
    if (!records) throw Object.assign(new Error('no data'), { code: 'ENODATA' });
    return records;
  };
  return { resolveNs: ask('ns'), resolveMx: ask('mx'), resolveTxt: ask('txt'), resolve4: ask('a') };
}

test('the email records are looked up and named in the hard stop, a mail server on the domain with them', async () => {
  const apex = 'harbourplumbing.com.au';
  const dns = await lookupEmail(apex, {
    date: new Date('2026-12-10T00:00:00Z'),
    resolver: resolverOf({
      [apex]: { ns: ['NS1.OLDHOST.NET', 'ns2.oldhost.net'], mx: [{ exchange: 'mail.harbourplumbing.com.au', priority: 0 }], txt: [['v=spf1 a mx ', 'include:spf.oldhost.net ~all'], ['google-site-verification=x']] },
      [`_dmarc.${apex}`]: { txt: [['v=DMARC1; p=none;']] },
      [`default._domainkey.${apex}`]: { txt: [['v=DKIM1; k=rsa; p=MIIB']] },
      [`mail.${apex}`]: { a: ['203.0.113.7'] },
    }),
  });
  assert.equal(dns.failed, false);
  assert.deepEqual(dns.ns, ['ns1.oldhost.net', 'ns2.oldhost.net']);
  assert.deepEqual(dns.spf, ['v=spf1 a mx include:spf.oldhost.net ~all']);
  assert.deepEqual(dns.dkim.map((d) => d.selector), ['default']);
  assert.deepEqual(dns.hosts, [{ name: `mail.${apex}`, address: '203.0.113.7' }]);

  const text = guide(siteWith(), {}, dns);
  assert.match(text, /\| MX \| harbourplumbing\.com\.au \| mail\.harbourplumbing\.com\.au \(priority 0\) \|/);
  assert.match(text, /\| A \| mail\.harbourplumbing\.com\.au \| 203\.0\.113\.7 \|/);
  assert.match(text, /\| TXT \(DKIM\) \| default\._domainkey\.harbourplumbing\.com\.au \|/);
  assert.match(text, /its `A` record \(`mail\.harbourplumbing\.com\.au`\) must be carried over too/);
  assert.match(text, /The SPF record's `a` stands for the website's own address/);
  assert.match(text, /dig \+short MX harbourplumbing\.com\.au/);

  const none = await lookupEmail(apex, { resolver: resolverOf({}, { down: true }) });
  assert.equal(none.failed, true);
  assert.match(guide(siteWith(), {}, none), /got no answer \(no network\?\)\. Look the records up as below\./);

  const cloudflare = await lookupEmail(apex, { resolver: resolverOf({ [apex]: { ns: ['ada.ns.cloudflare.com', 'bob.ns.cloudflare.com'] } }) });
  const onIt = guide(siteWith(), {}, cloudflare);
  assert.match(onIt, /DNS is already on Cloudflare/);
  assert.match(onIt, /No MX record was found/);
  assert.match(onIt, /No DKIM record was found under the common names tried/);
});

test('Turnstile: its widget, the secret on the Worker before the site key in business.ts, and the free address to test on', () => {
  const text = guide(siteWith());
  const step = text.split('## 5.')[1].split('## 6.')[0];
  assert.match(step, /\*\*Turnstile\*\* > \*\*Add widget\*\*/);
  assert.match(step, /`www\.harbourplumbing\.com\.au`, `harbourplumbing\.com\.au` and the free address's `example-plumbing\.<your-account>\.workers\.dev`/);
  assert.match(step, /name `TURNSTILE_SECRET_KEY`/);
  assert.match(step, /in step 7\. Add the secret first/);
  assert.doesNotMatch(text, /turnstileSiteKey: '[^<]/, 'no key yet: no made-up key in the live block');
  assert.match(text, /With Turnstile \(step 5\), add a line inside it/);
  assert.match(text, /free address is missing from the widget's hostnames \(step 5\)/);
  assert.match(text, /at most 5 enquiries a minute from one visitor/);

  const set = guide(siteWith({ live: { turnstileSiteKey: '0x4AAAAAAAexample' } }));
  assert.match(set, /turnstileSiteKey: '0x4AAAAAAAexample',/);
  assert.match(set, /already has its site key \(`0x4AAAAAAAexample`\)/);
});

test('the accounts step: two-step sign-in on each, the transfer lock, DNSSEC back on, and DMARC where there is none', async () => {
  const apex = 'harbourplumbing.com.au';
  const section = (text) => text.split('## 6.')[1].split('## 7.')[0];
  const unknown = section(guide(siteWith()));
  for (const account of ['registrar', 'GitHub', 'Cloudflare', 'Resend', 'Analytics, Search Console and the Business Profile']) assert.match(unknown, new RegExp(account));
  assert.match(unknown, /Whoever controls these controls the site, its domain and its email/);
  assert.match(unknown, /transfer lock/);
  assert.match(unknown, /`whois harbourplumbing\.com\.au \| grep -i status` shows `clientTransferProhibited`/);
  assert.match(unknown, /It was turned off at the registrar in step 3/);
  assert.match(unknown, /\*\*DNS\*\* > \*\*Settings\*\* > \*\*DNSSEC\*\* > \*\*Enable DNSSEC\*\*/);
  assert.match(unknown, /DS record/);
  assert.match(unknown, /dig \+short TXT _dmarc\.harbourplumbing\.com\.au/, 'not looked up: how to check');
  assert.match(unknown, /`v=DMARC1; p=none; rua=mailto:<an inbox at harbourplumbing\.com\.au>`/, "the business's email is on another domain");

  const zone = (dmarc) => resolverOf({ [apex]: { ns: ['ns1.oldhost.net'], mx: [{ exchange: 'mx.oldhost.net', priority: 10 }] }, ...(dmarc ? { [`_dmarc.${apex}`]: { txt: [['v=DMARC1; p=none;']] } } : {}) });
  const none = section(guide(siteWith({ email: `office@${apex}` }), {}, await lookupEmail(apex, { resolver: zone(false), date: new Date('2026-12-10T00:00:00Z') })));
  assert.match(none, /DMARC: harbourplumbing\.com\.au has none\*\* \(looked up 2026-12-10\)/);
  assert.match(none, /name `_dmarc`, content `v=DMARC1; p=none; rua=mailto:office@harbourplumbing\.com\.au`/);
  assert.match(none, /DMARC Management/);
  const has = section(guide(siteWith(), {}, await lookupEmail(apex, { resolver: zone(true) })));
  assert.match(has, /has a record already \(step 3 carried it over\)\. Nothing to add\./);
  assert.doesNotMatch(has, /p=none; rua/);
});

test('a new site keeps no old site, and a site not on its real address says so', () => {
  const fresh = guide(siteWith(), { oldSite: false });
  assert.doesNotMatch(fresh, /Keep the old site|old site stays|still see the old site/);
  assert.match(fresh, /has no email records yet/);
  assert.match(guide(siteWith({ url: 'https://www.example.com/' })), /not a real address yet/);
});

test("the Worker's name: the slug, Cloudflare's way, set in wrangler.jsonc only over the template's placeholder", () => {
  assert.equal(workerName('Harbour Plumbing & Gas'), 'harbour-plumbing-gas');
  assert.deepEqual(hostsOf('https://harbourplumbing.com.au/'), { host: 'harbourplumbing.com.au', apex: 'harbourplumbing.com.au', other: 'www.harbourplumbing.com.au' });
  const folder = mkdtempSync(join(tmpdir(), 'launch-guide-'));
  const file = join(folder, 'wrangler.jsonc');
  writeFileSync(file, '// the host\n{\n  "name": "site",\n  "main": "worker/index.ts"\n}\n');
  assert.equal(nameWorker(file, 'harbour-plumbing'), 'harbour-plumbing');
  assert.match(readFileSync(file, 'utf8'), /"name": "harbour-plumbing",\n  "main"/);
  writeFileSync(file, '{ "name": "chosen-by-hand" }');
  assert.equal(nameWorker(file, 'harbour-plumbing'), 'chosen-by-hand');
  assert.equal(readFileSync(file, 'utf8'), '{ "name": "chosen-by-hand" }');
  assert.equal(nameWorker(join(folder, 'none.jsonc'), 'x'), null);
});
