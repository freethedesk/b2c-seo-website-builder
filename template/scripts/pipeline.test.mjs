import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

import { assemble } from './assemble.mjs';
import { checkClaims, mergeParts } from './check-claims.mjs';

function project(files) {
  const root = mkdtempSync(join(tmpdir(), 'pipeline-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return root;
}

test('assemble redirects every address of a group the plan leaves out', () => {
  const root = project({
    'plan.json': {
      redirects: [{ from: '/quote/a/', to: '/quotes/', why: 'Listed by hand.' }],
      groups: [{ id: 'quote', decision: 'none', redirectTo: '/quotes/' }, { id: 'post', decision: 'all' }],
    },
    'capture/site-map.json': {
      pages: [
        { url: 'https://example.com/quote/a/', group: 'quote' },
        { url: 'https://example.com/quote/b/', group: 'quote' },
        { url: 'https://example.com/?quote=c', group: 'quote' },
        { url: 'https://example.com/post/d/', group: 'post' },
        { url: 'https://example.com/about/', group: null },
      ],
    },
  });
  assert.equal(assemble(root).redirects, 3);
  assert.deepEqual(
    JSON.parse(readFileSync(join(root, 'src/content/redirects.json'), 'utf8')).redirects.map((entry) => `${entry.from} -> ${entry.to}`),
    ['/quote/a/ -> /quotes/', '/quote/b/ -> /quotes/', '/?quote=c -> /quotes/'],
  );
});

test('assemble leaves a group address the plan builds alone, and sends one a page moved from to that page', () => {
  const root = project({
    'plan.json': {
      pages: [
        { path: '/shop/guitars/', from: ['https://example.com/shop/guitars/'] },
        { path: '/products/strat/', from: ['https://example.com/shop/guitars/products/strat'] },
      ],
      groups: [{ id: 'shop', decision: 'none', redirectTo: '/shop/' }],
    },
    'capture/site-map.json': {
      pages: [
        { url: 'https://example.com/shop/guitars', group: 'shop' },
        { url: 'https://example.com/shop/guitars/products/strat', group: 'shop' },
        { url: 'https://example.com/shop/drums', group: 'shop' },
      ],
    },
  });
  assert.equal(assemble(root).redirects, 2);
  assert.deepEqual(
    JSON.parse(readFileSync(join(root, 'src/content/redirects.json'), 'utf8')).redirects.map((entry) => `${entry.from} -> ${entry.to}`),
    ['/shop/guitars/products/strat -> /products/strat/', '/shop/drums -> /shop/'],
  );
});

test('a full plan after a preview leaves no stub behind, and redirects the stubs it merged or left out', () => {
  const stub = (name) => `---\ntitle: "${name}"\npath: "/x/"\nh1: "${name}"\nlead: "This page isn't built yet."\n---\n`;
  const root = project({
    // What the preview left: two stubs of its own pages, and two of a group's saved pages.
    'src/content/pages/stub-gas-fitting.md': stub('Gas fitting'),
    'src/content/pages/stub-contact.md': stub('Contact'),
    'src/content/pages/stub-blog-a.md': stub('A post'),
    'src/content/pages/stub-blog-b.md': stub('B post'),
    'src/content/pages/home.md': '---\ntitle: "Home"\npath: "/"\n---\nBody.\n',
    'src/content/pages/contact.md': '---\ntitle: "Contact"\npath: "/contact/"\n---\nBody.\n',
    'plan.json': {
      pages: [
        { path: '/', kind: 'home', from: ['https://example.com/'], carried: true },
        { path: '/hot-water/', kind: 'service', from: ['https://example.com/hot-water/', 'https://example.com/gas-fitting/'], carried: true },
        { path: '/contact/', kind: 'page', from: ['https://example.com/contact/'] },
      ],
      redirects: [{ from: '/gas-fitting/', to: '/hot-water/#gas', why: 'Merged: the site says too little for a page of its own.' }],
      groups: [{ id: 'blog', decision: 'none', redirectTo: '/' }],
    },
    'capture/site-map.json': {
      pages: [
        { url: 'https://example.com/', group: null },
        { url: 'https://example.com/hot-water/', group: null },
        { url: 'https://example.com/gas-fitting/', group: null },
        { url: 'https://example.com/contact/', group: null },
        { url: 'https://example.com/blog/a/', group: 'blog' },
        { url: 'https://example.com/blog/b/', group: 'blog' },
      ],
    },
  });
  const done = assemble(root);
  assert.equal(done.stubs, 0);
  assert.deepEqual(readdirSync(join(root, 'src/content/pages')).sort(), ['contact.md', 'home.md']);
  assert.deepEqual(
    JSON.parse(readFileSync(join(root, 'src/content/redirects.json'), 'utf8')).redirects.map((entry) => `${entry.from} -> ${entry.to}`),
    ['/gas-fitting/ -> /hot-water/#gas', '/blog/a/ -> /', '/blog/b/ -> /'],
  );
});

test('assemble writes the redirects and copies what the site names from the capture', () => {
  const root = project({
    'plan.json': { redirects: [{ from: '/old/', to: '/new/#part', why: 'Merged.' }], brand: { logo: 'brand/logo.png' } },
    'src/content/pages/home.md': '---\nimage: /images/team.webp\n---\nSee [the guide](/resources/Guide%20One.pdf). ![x](/images/lost.webp)\n',
    'src/content/business.ts': "export const logo = { src: '/images/logo.png' };\n",
    'capture/images/team.webp': 'team',
    'capture/images/logo.png': 'logo',
    'capture/images/unused.webp': 'unused',
    'capture/resources/Guide One.pdf': 'guide',
    'public/images/logo.png': 'the site’s own logo',
  });
  const done = assemble(root);
  assert.equal(done.redirects, 1);
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'src/content/redirects.json'), 'utf8')).redirects, [{ from: '/old/', to: '/new/#part', why: 'Merged.' }]);
  assert.deepEqual(done.copied.sort(), ['images/team.webp', 'resources/Guide One.pdf']);
  assert.equal(readFileSync(join(root, 'public/images/logo.png'), 'utf8'), 'the site’s own logo', "the plan's logo from outside the capture is left alone");
  assert.ok(!existsSync(join(root, 'public/images/unused.webp')), 'only what the site names is copied');
  assert.deepEqual(done.missing, ['/images/lost.webp (named in src/content/pages/home.md)']);
});

test('the claims check finds a quote in the page it cites, shared lines included, and fails one that is not there', () => {
  const root = project({
    'capture/index.json': { pages: { 'https://example.test/': 'pages/home.txt' } },
    'capture/pages/home.txt': '[p] Walk-ins are welcome.\n',
    'capture/pages/home.json': {
      title: 'Home',
      pieces: [{ text: 'Walk-ins are welcome on weekdays .' }, { text: 'Open  “six days” a week – always' }, { alt: 'The clinic’s front desk' }],
    },
    'claims.json': {
      claims: [
        { id: 'walk-ins', claim: 'Walk-ins welcome', source: 'https://example.test/', quote: 'walk-ins are welcome on weekdays.', verdict: 'conflict' },
        { id: 'days', claim: 'Open six days', source: 'https://example.test/', quote: 'Open "six days" a week - always', verdict: 'inferred' },
        { id: 'desk', claim: 'A front desk', source: 'https://example.test/', quote: "The clinic's front desk", verdict: 'likely' },
        { id: 'made-up', claim: 'Open Sundays', source: 'https://example.test/', quote: 'Open every Sunday', verdict: 'inferred' },
        { id: 'plain', claim: 'Walk-ins welcome', source: 'https://example.test/', quote: 'Walk-ins are welcome on weekdays.', verdict: 'supported' },
        { id: 'elsewhere', claim: 'x', source: 'https://example.test/about/', quote: 'x' },
        { id: 'profile', claim: 'Rated 4.9', source: 'gbp:rating', quote: '4.9', verdict: 'inferred' },
        { id: 'made-up', claim: 'x' },
      ],
      confirm: [{ what: 'The hours', why: 'Two pages disagree.' }, { what: 'No reason' }],
    },
    'fact-check.json': {
      findings: [
        { verdict: 'overstated', page: '/', site: 'Walk-ins any day', source: 'https://example.test/', quote: 'Walk-ins are welcome on weekdays.', fix: 'Walk-ins welcome on weekdays' },
        { verdict: 'overstated', page: '/about/', site: 'Open late', source: 'https://example.test/', quote: 'Open until midnight', fix: 'cut' },
        { verdict: 'unsupported', page: '/', site: 'Free parking', fix: 'cut' },
      ],
    },
  });
  const { problems, claims, confirm, open } = checkClaims(root);
  assert.equal(claims, 8);
  assert.equal(confirm, 2);
  assert.deepEqual(open, { conflict: 1, inferred: 3 });
  assert.deepEqual(problems, [
    'desk: verdict is one of conflict, inferred',
    'made-up: quote not found in https://example.test/: "Open every Sunday"',
    'plain: a claim its source plainly backs needs no entry',
    'elsewhere: verdict is one of conflict, inferred',
    'elsewhere: https://example.test/about/ is not a captured page (use an address from capture/index.json, or a name of capture/<name>.txt)',
    'profile: cites the Google profile, but none was captured (capture/gbp.txt)',
    'made-up: an entry needs id, claim, source and quote',
    'finding 2 (/about/): quote not found in https://example.test/: "Open until midnight"',
    'a "confirm" entry needs what and why',
  ]);
  assert.deepEqual(checkClaims(project({})).problems, ['no claims.json: the fact check writes the claims ledger']);
});

test('a privacy page written for the site, the original having none, is in the owner\'s list to check', () => {
  const plan = (privacy, stub = false) => ({ pages: [{ path: '/', kind: 'home' }, { path: '/privacy/', kind: 'page', privacy, ...(stub ? { stub } : {}) }] });
  const files = (extra) => ({ 'capture/index.json': { pages: {} }, 'claims.json': { claims: [], confirm: [] }, ...extra });
  assert.deepEqual(checkClaims(project(files({ 'plan.json': plan('written') }))).problems, ['the privacy page /privacy/ was written for the site: a "confirm" entry naming /privacy/ asks the owner to check it']);
  const asked = { claims: [], confirm: [{ what: 'The privacy policy at /privacy/', why: 'Written from the business\'s facts: the original had none.' }] };
  assert.deepEqual(checkClaims(project(files({ 'plan.json': plan('written'), 'claims.json': asked }))).problems, []);
  // The original's own policy, kept, and a preview's stub ask nothing; nor does one part of a site checked in parts.
  assert.deepEqual(checkClaims(project(files({ 'plan.json': plan('kept') }))).problems, []);
  assert.deepEqual(checkClaims(project(files({ 'plan.json': plan('written', true) }))).problems, []);
  assert.deepEqual(checkClaims(project(files({ 'plan.json': plan('written'), 'claims-1.json': { claims: [], confirm: [] } })), { part: 1 }).problems, []);
});

test("a quote may come from a page's form, a form its scripts draw, or a slideshow's captions in its saved HTML", () => {
  const entry = (id, quote) => ({ id, claim: id, source: 'https://example.test/work/', quote, verdict: 'inferred' });
  const root = project({
    'capture/index.json': { pages: { 'https://example.test/work/': 'pages/work.txt' } },
    'capture/pages/work.txt': '[p] Our work.\n',
    'capture/pages/work.json': { url: 'https://example.test/work/', title: 'Our work', pieces: [{ text: 'Our work.' }], form: ['select : name=job placeholder= value=', 'option: Kitchens and Bathrooms'] },
    'capture/drawn.json': { pages: { 'https://example.test/work/': { forms: [{ fields: [{ label: 'Job type', type: 'select', options: ['Shop Fit-outs'] }], submit: 'Get a quote' }] } } },
    'capture/html/work.html': '<script>wSlideshow.render({images:[{"url":"1.jpg","caption":"Smith Street, Northside"},{"caption":"It\\u2019s a <b>deck<\\/b>"}]});</script><a href="2.jpg" data-caption="Main Road &amp; more"></a>',
    'claims.json': {
      claims: [
        entry('both', 'Kitchens and Bathrooms'),
        entry('drawn', 'Shop Fit-outs'),
        entry('caption', 'Smith Street, Northside'),
        entry('escaped', "It's a deck"),
        entry('attribute', 'Main Road & more'),
        entry('nowhere', 'Roof painting'),
      ],
      confirm: [{ what: 'The jobs', why: 'Shown only in the form and the slideshow.' }],
    },
  });
  assert.deepEqual(checkClaims(root).problems, ['nowhere: quote not found in https://example.test/work/: "Roof painting"']);
});

test('a claim may cite what the business said outside a site: its answers or a profile, saved as capture/<name>.txt', () => {
  const root = project({
    'capture/index.json': { pages: {} },
    'capture/answers.txt': 'Q: How long have you been trading?\nA: Since 2009, just me and my van.\n',
    'capture/gbp.txt': 'Hours: Monday to Friday 7am–5pm\n',
    'claims.json': {
      claims: [
        { id: 'since', claim: 'Trading since 2009', source: 'answers', quote: 'Since 2009, just me', verdict: 'inferred' },
        { id: 'hours', claim: 'Open weekdays', source: 'gbp:hours', quote: 'Monday to Friday 7am-5pm', verdict: 'inferred' },
        { id: 'team', claim: 'A team of five', source: 'answers:team', quote: 'a team of five', verdict: 'inferred' },
        { id: 'facebook', claim: 'x', source: 'facebook', quote: 'x', verdict: 'inferred' },
      ],
      confirm: [{ what: 'The years', why: 'Said in passing.' }],
    },
  });
  assert.deepEqual(checkClaims(root).problems, [
    'team: quote not found in answers:team: "a team of five"',
    'facebook: cites facebook, but there is no capture/facebook.txt',
  ]);
});

test('a fact check in parts is merged into the ledger, keeping the entries already there', () => {
  const entry = (id, claim, quote, pages) => ({ id, claim, source: 'https://example.test/', quote, pages, verdict: 'inferred' });
  const root = project({
    'capture/index.json': { pages: { 'https://example.test/': 'pages/home.txt' } },
    'capture/pages/home.txt': '[p] Walk-ins are welcome on weekdays. Open six days. Parking out the back.\n',
    // An earlier check's ledger (an older preview's), and its findings, long since applied.
    'claims.json': { claims: [entry('walk-ins', 'Walk-ins welcome', 'Walk-ins are welcome on weekdays.', ['/'])], confirm: [{ what: 'Walk-ins', why: 'Weekdays only?' }] },
    'fact-check.json': { checked: '2026-12-07', pages: 9, claims: 80, findings: [{ verdict: 'unsupported', page: '/', site: 'Free parking', fix: 'cut' }] },
    'claims-1.json': { claims: [entry('walk-ins', 'Walk-ins welcome', 'Walk-ins are welcome on weekdays.', ['/b/']), entry('days', 'Open six days', 'Open six days.', ['/b/'])], confirm: [{ what: 'Walk-ins', why: 'Weekdays only?' }, { what: 'Six days', why: 'Which six?' }] },
    'fact-check-1.json': { checked: '2026-12-09', pages: 25, claims: 140, findings: [{ verdict: 'overstated', page: '/b/', site: 'Open seven days', source: 'https://example.test/', quote: 'Open six days.', fix: 'Open six days' }] },
    'claims-2.json': { claims: [entry('days', 'Open six days a week', 'Open six days.', ['/c/'])], confirm: [] },
    'fact-check-2.json': { checked: '2026-12-09', pages: 11, claims: 60, findings: [{ verdict: 'unsupported', page: '/c/', site: 'Undercover parking', source: 'https://example.test/', quote: 'Parking out the back.', fix: 'Parking out the back' }] },
  });
  assert.deepEqual(mergeParts(root), { parts: 2, added: 2, findings: 2 });
  const ledger = JSON.parse(readFileSync(join(root, 'claims.json'), 'utf8'));
  assert.deepEqual(ledger.claims.map((claim) => [claim.id, claim.pages]), [['walk-ins', ['/', '/b/']], ['days', ['/b/']], ['days-2', ['/c/']]]);
  assert.deepEqual(ledger.confirm.map((confirm) => confirm.what), ['Walk-ins', 'Six days']);
  const check = JSON.parse(readFileSync(join(root, 'fact-check.json'), 'utf8'));
  assert.deepEqual([check.checked, check.pages, check.claims, check.findings.map((finding) => finding.page)], ['2026-12-09', 36, 200, ['/b/', '/c/']]);
  assert.deepEqual(readdirSync(root).filter((name) => /-\d+\.json$/.test(name)), [], 'the part files are gone');
  assert.deepEqual(checkClaims(root).problems, []);
  assert.equal(mergeParts(root), null, 'nothing left to merge');
  writeFileSync(join(root, 'claims-3.json'), JSON.stringify({ claims: [entry('x', 'X', 'Not on the page.', ['/d/'])], confirm: [{ what: 'X', why: 'Y' }] }));
  assert.deepEqual(checkClaims(root, { part: 3 }).problems, ['x: quote not found in https://example.test/: "Not on the page."']);
});

test('a photo shown twice on a page is found, but not a phone copy beside a desktop copy', async () => {
  const { repeatedPhotos } = await import('./check-photos.mjs');
  const page = (main) => `<header><img src="/images/logo.png"></header><main>${main}</main><footer><img src="/images/logo.png"></footer>`;
  assert.deepEqual(repeatedPhotos(page('<img src="/images/logo.png"><img src="/images/logo.png"><img src="/images/team.webp">')).twice, [], 'the logo standing in on two cards is not a repeat');
  assert.deepEqual(repeatedPhotos(page('<ul data-badges=""><li><img src="/images/badge.webp"></li></ul><ul data-badges=""><li><img src="/images/badge.webp"></li></ul>')).twice, [], "a badge in the hero's row and a badges block's is not a repeat");
  assert.deepEqual(repeatedPhotos(page('<img class="w-full lg:hidden" src="/images/hero.webp"><div class="relative hidden lg:block"><img src="/images/hero.webp"></div><img src="/images/team.webp">')), { twice: [], same: [], alike: [], products: [] });
  assert.deepEqual(repeatedPhotos(page('<img src="/images/hero.webp"><a><img src="/images/hero.webp"></a><img src="/images/team-300.webp"><img src="/images/team.webp"><img src="/images/pool-150x150.webp"><img src="/images/pool-sq-300.webp">')), {
    twice: ['/images/hero.webp'],
    same: [],
    alike: [['/images/team-300.webp', '/images/team.webp'], ['/images/pool-150x150.webp', '/images/pool-sq-300.webp']],
    products: [],
  });
});

test('one photo saved under two names is found by how it looks, and a flat swatch is never compared', async () => {
  const { default: sharp } = await import('sharp');
  const { repeatedPhotos, look } = await import('./check-photos.mjs');
  const root = mkdtempSync(join(tmpdir(), 'photos-'));
  // A picture is a pattern of light and dark; `paint` decides each pixel's grey.
  const picture = async (name, width, height, paint) => {
    const raw = Buffer.alloc(width * height * 3);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) raw.fill(paint(x / width, y / height), (y * width + x) * 3, (y * width + x) * 3 + 3);
    await sharp(raw, { raw: { width, height, channels: 3 } }).webp({ quality: 80 }).toFile(join(root, name));
    return [`/images/${name}`, await look(join(root, name))];
  };
  const drive = (x, y) => 128 + 100 * Math.sin(x * 9) * Math.cos(y * 7);
  const fence = (x, y) => (Math.floor(x * 6) % 2 ? 40 : 210) - 30 * y;
  const looks = new Map([
    await picture('drive.webp', 600, 400, drive),
    await picture('drive-1.webp', 300, 200, drive),
    await picture('fence.webp', 600, 400, fence),
    await picture('cream.webp', 200, 200, () => 230),
    await picture('stone.webp', 200, 200, () => 228),
  ]);
  const page = (main) => `<main>${main}</main>`;
  const img = (name) => `<img src="/images/${name}">`;
  assert.deepEqual(repeatedPhotos(page(img('drive.webp') + img('drive-1.webp') + img('fence.webp')), looks).same, [['/images/drive.webp', '/images/drive-1.webp']]);
  assert.deepEqual(repeatedPhotos(page(img('cream.webp') + img('stone.webp') + img('fence.webp')), looks), { twice: [], same: [], alike: [], products: [] });
  assert.deepEqual(repeatedPhotos(page(`<img class="lg:hidden" src="/images/drive.webp"><div class="hidden lg:block">${img('drive-1.webp')}</div>`), looks).same, []);
  // Two products shot the same way: an upright shape on white, alike but for a detail.
  const guitar = (x) => (x > 0.45 && x < 0.55 ? 60 : 245);
  const other = (x, y) => (x > 0.46 && x < 0.54 && y > 0.5 && y < 0.57 ? 230 : guitar(x));
  const shop = new Map([await picture('guitar-red.webp', 600, 400, guitar), await picture('guitar-blue.webp', 600, 400, other), await picture('guitar-red-360x.webp', 360, 240, guitar)]);
  const found = repeatedPhotos(page(img('guitar-red.webp') + img('guitar-blue.webp')), shop);
  assert.deepEqual([found.same, found.alike], [[], [['/images/guitar-red.webp', '/images/guitar-blue.webp']]], 'two products shot alike are listed to look at');
  assert.deepEqual(repeatedPhotos(page(img('guitar-red.webp') + img('guitar-red-360x.webp')), shop).same, [['/images/guitar-red.webp', '/images/guitar-red-360x.webp']], 'one product picture at two sizes is still a repeat');

  // In a shop's product grid, two jars of one range that look the same are to look at, not a failure.
  const jar = (x, y) => (x > 0.35 && x < 0.65 && y > 0.2 ? 90 : 250);
  const jars = new Map([await picture('serum-1.webp', 300, 300, jar), await picture('serum-3.webp', 300, 300, jar), await picture('hero.webp', 600, 400, fence), await picture('hero-2.webp', 300, 200, fence)]);
  const card = (name, sells) => `<li><img src="/images/${name}"><h3>${name}</h3><p>$40.00</p>${sells}</li>`;
  const grid = repeatedPhotos(page(`<ul>${card('serum-1.webp', '<button>Add to cart</button>')}${card('serum-3.webp', '<p>Out of stock</p>')}${card('hero.webp', '<button>Add to cart</button>')}</ul>`), jars);
  assert.deepEqual([grid.same, grid.products], [[], [['/images/serum-1.webp', '/images/serum-3.webp']]], 'an out-of-stock card is still in its grid');
  const marked = repeatedPhotos(page(`<div data-area="products"><div><img src="/images/serum-1.webp"></div><div><img src="/images/serum-3.webp"></div></div>`), jars);
  assert.deepEqual([marked.same, marked.products], [[], [['/images/serum-1.webp', '/images/serum-3.webp']]], 'a grid marked data-area="products"');
  const services = repeatedPhotos(page(`<ul>${card('serum-1.webp', '<a href="/book/">Book now</a>')}${card('serum-3.webp', '<a href="/book/">Book now</a>')}</ul>`), jars);
  assert.deepEqual([services.same, services.products], [[['/images/serum-1.webp', '/images/serum-3.webp']], []], 'cards that sell nothing are not a product grid');
  const outside = repeatedPhotos(page(`<img src="/images/hero.webp"><ul>${card('hero-2.webp', '<button>Add to cart</button>')}${card('serum-1.webp', '<button>Add to cart</button>')}</ul>`), jars);
  assert.deepEqual([outside.same, outside.products], [[['/images/hero.webp', '/images/hero-2.webp']], []], 'a photo outside the grid still fails');
  const again = repeatedPhotos(page(`<ul>${card('serum-1.webp', '<button>Add to cart</button>')}${card('serum-1.webp', '<button>Add to cart</button>')}</ul>`), jars);
  assert.deepEqual(again.twice, ['/images/serum-1.webp'], 'one file shown twice in a grid still fails');
});

test('alts are compared across pages: one alt on different photos, and one photo with different alts', async () => {
  const { altsAcrossPages } = await import('./check-photos.mjs');
  const page = (main) => `<header><img src="/images/logo.png" alt="Example Plumbing"></header><main>${main}</main><footer><img src="/images/logo-white.png" alt="Example Plumbing"></footer>`;
  const found = altsAcrossPages([
    { path: '/', html: page('<img src="/images/van.webp" alt="Our van outside a job"><img src="/images/team-300.webp" alt="The team"><img src="/images/tap.webp" alt="">') },
    { path: '/about/', html: page('<img src="/images/truck.webp" alt="Our  van outside a job"><img src="/images/team.webp" alt="The team"><img src="/images/team.webp" alt="The team">') },
    { path: '/services/', html: page('<img src="/images/van.webp" alt="A white van in a driveway"><img src="https://cdn.example.com/files/Hot_Water_Unit.jpg" alt="A hot water unit"><img src="/images/hot-water-unit-2.webp" alt="A hot water unit">') },
  ]);
  assert.deepEqual(found.shared, [{ alt: 'Our van outside a job', photos: [{ src: '/images/van.webp', pages: ['/'] }, { src: '/images/truck.webp', pages: ['/about/'] }] }], 'one photo at two sizes, or a copy of a picture on another site, is one photo; the logo and empty alts are left out');
  assert.deepEqual(found.split, [{ src: '/images/van.webp', alts: [{ alt: 'Our van outside a job', pages: ['/'] }, { alt: 'A white van in a driveway', pages: ['/services/'] }] }]);
});
