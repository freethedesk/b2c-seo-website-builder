import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

import { HSTS, LINE_LIMIT, TURNSTILE, allows, blockedIn, cspOf, isOrigin, policyOf, sourcesOf, writeHeaders } from './cloudflare-headers.mjs';

const work = mkdtempSync(join(tmpdir(), 'cf-headers-'));
after(() => rmSync(work, { recursive: true, force: true }));

const MAP = 'https://www.google.com/maps/embed?pb=!1m18!1m12';
const OLD_MAP = 'https://maps.google.com/maps?q=Perth%20WA&t=m&z=13&output=embed';
const SIGNUP = 'https://lists.harbourplumbing.com.au/subscribe';

function siteWith({ business = {}, settings = {}, blocks = [] } = {}) {
  return {
    business: { mapEmbed: MAP, ...business },
    settings: { footer: { signup: { send: { action: SIGNUP, emailName: 'email' } } }, ...settings },
    entries: () => [{ data: { blocks } }],
  };
}

test('a preview with a map: the site itself, the map frame and its redirect, no analytics, no post elsewhere', () => {
  const sources = sourcesOf(siteWith({ blocks: [{ type: 'service-area', map: OLD_MAP }] }));
  assert.deepEqual(sources.maps, [MAP, OLD_MAP]);
  assert.equal(sources.signup, undefined, 'a preview never posts the sign-up');
  const { directives, problems } = policyOf(sources);
  assert.deepEqual(problems, []);
  assert.deepEqual(directives['frame-src'], ['https://www.google.com', 'https://maps.google.com']);
  assert.deepEqual(directives['script-src'], ["'self'", "'unsafe-inline'"]);
  assert.deepEqual(directives['connect-src'], ["'self'"]);
  assert.deepEqual(directives['img-src'], ["'self'", 'data:']);
  assert.deepEqual(directives['form-action'], ["'self'"]);
  for (const [name, value] of [['object-src', "'none'"], ['base-uri', "'self'"], ['frame-ancestors', "'self'"], ['font-src', "'self'"]]) {
    assert.deepEqual(directives[name], [value], name);
  }
});

test('Google Analytics only with an analyticsId; the sign-up posts elsewhere only in live mode', () => {
  const { directives } = policyOf(sourcesOf(siteWith({ business: { live: { mode: 'live', analyticsId: 'G-ABC123' } } })));
  assert.ok(directives['script-src'].includes('https://*.googletagmanager.com'));
  assert.ok(directives['connect-src'].includes('https://*.google-analytics.com'));
  assert.ok(directives['connect-src'].includes('https://*.analytics.google.com'));
  assert.ok(directives['img-src'].includes('https://*.google-analytics.com'));
  assert.deepEqual(directives['form-action'], ["'self'", 'https://lists.harbourplumbing.com.au']);
  const none = policyOf(sourcesOf(siteWith({ business: { mapEmbed: undefined } }))).directives;
  assert.deepEqual(none['frame-src'], ["'none'"], 'no map, no frame');
  assert.ok(!cspOf(none).includes('google'));
});

test("a custom component's other sites come from data.ts loads, by origin; anything else is a problem", () => {
  const { directives, problems } = policyOf({ loads: { frames: ['https://www.youtube-nocookie.com'], scripts: ['https://widgets.bookwell.example', 'widgets.bookwell.example/x.js'] } });
  assert.deepEqual(directives['frame-src'], ['https://www.youtube-nocookie.com']);
  assert.ok(directives['script-src'].includes('https://widgets.bookwell.example'));
  assert.deepEqual(problems, ["data.ts loads.scripts: 'widgets.bookwell.example/x.js' is not an origin (https://host)"]);
  assert.ok(isOrigin('https://*.bookwell.example'));
  assert.ok(!isOrigin('http://bookwell.example'));
  assert.ok(!isOrigin("'unsafe-eval'"));
});

test('allows: an exact origin, or a wildcard on a subdomain over https', () => {
  assert.ok(allows(['https://www.google.com'], 'https://www.google.com/maps/embed?pb=1'));
  assert.ok(!allows(['https://www.google.com'], 'https://evil.example/maps'));
  assert.ok(allows(['https://*.googletagmanager.com'], 'https://www.googletagmanager.com/gtag/js'));
  assert.ok(!allows(['https://*.googletagmanager.com'], 'https://googletagmanager.com.evil.example/'));
  assert.ok(!allows(["'none'"], 'https://www.google.com/'));
});

test("a page's frame, script, image or form from a site the policy doesn't list is blocked; its own files are not", () => {
  const { directives } = policyOf({ maps: [MAP] });
  const html = [
    `<iframe src="${MAP.replace(/&/g, '&amp;')}"></iframe>`,
    '<iframe src="https://www.youtube-nocookie.com/embed/abc"></iframe>',
    '<script src="/_next/static/chunks/app.js" async=""></script>',
    '<script src="//cdn.evil.example/x.js"></script>',
    '<img src="/images/van.webp" srcset="/images/van-800.webp 800w, https://img.elsewhere.example/a.jpg 1200w">',
    '<form action="https://forms.elsewhere.example/post"></form>',
    '<link rel="canonical" href="https://www.harbourplumbing.com.au/">',
    '<link rel="stylesheet" href="https://fonts.elsewhere.example/a.css">',
    '<a href="https://www.facebook.com/harbourplumbing">Facebook</a>',
  ].join('\n');
  assert.deepEqual(
    blockedIn(html, directives).map(({ tag, directive }) => `${tag} ${directive}`),
    ['iframe frame-src', 'script script-src', 'img img-src', 'form form-action', 'link style-src'],
  );
});

test('writeHeaders: one rule for every path, each header once, and a problem for each blocked page', () => {
  const root = join(work, 'out');
  mkdirSync(join(root, 'contact'), { recursive: true });
  writeFileSync(join(root, 'index.html'), `<iframe src="${MAP}"></iframe>`);
  writeFileSync(join(root, 'contact', 'index.html'), '<iframe src="https://bookings.bookwell.example/clinic"></iframe>');
  const { problems } = writeHeaders(root, { maps: [MAP] });
  const text = readFileSync(join(root, '_headers'), 'utf8');
  const lines = text.trimEnd().split('\n');
  assert.ok(lines[0].startsWith('#'));
  assert.equal(lines[1], '/*');
  assert.ok(lines.slice(2).every((line) => line.startsWith('  ') && line.length <= LINE_LIMIT));
  const names = lines.slice(2).map((line) => line.trim().split(':')[0]);
  assert.deepEqual(names, ['Strict-Transport-Security', 'X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy', 'X-Frame-Options', 'Content-Security-Policy']);
  assert.ok(text.includes(`Strict-Transport-Security: ${HSTS}\n`));
  assert.ok(!HSTS.includes('includeSubDomains'), "a business's other subdomains may not all have https");
  assert.ok(text.includes('X-Frame-Options: SAMEORIGIN'));
  assert.ok(/Permissions-Policy: .*camera=\(\).*geolocation=\(\).*microphone=\(\)/.test(text));
  assert.deepEqual(problems, [
    'contact/index.html: <iframe> loads https://bookings.bookwell.example/clinic, which the Content-Security-Policy blocks (frame-src): add https://bookings.bookwell.example to data.ts loads.frames',
  ]);
  assert.deepEqual(writeHeaders(root, { maps: [MAP], loads: { frames: ['https://bookings.bookwell.example'] } }).problems, []);
});

test("Turnstile's script and frame only where the live form posts and has a site key", () => {
  const live = { mode: 'live', forms: { to: 'office@harbourplumbing.com.au', from: 'web@harbourplumbing.com.au' }, turnstileSiteKey: '0x4AAAAAAA' };
  const form = { enquiryForm: { fields: [] } };
  const on = policyOf(sourcesOf(siteWith({ business: { ...form, live } }))).directives;
  assert.ok(on['script-src'].includes(TURNSTILE));
  assert.ok(on['frame-src'].includes(TURNSTILE));
  for (const business of [{ ...form, live: { ...live, mode: 'preview' } }, { ...form, live: { ...live, turnstileSiteKey: ' ' } }, { live }]) {
    assert.ok(!cspOf(policyOf(sourcesOf(siteWith({ business }))).directives).includes(TURNSTILE), JSON.stringify(business));
  }
});
