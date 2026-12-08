// The later stages' tools: bringing the plan and the capture into the site, the claims ledger and the report.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

import { assemble } from './assemble.mjs';
import { checkClaims } from './check-claims.mjs';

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

test('assemble writes the redirects and copies what the site names from the capture', () => {
  const root = project({
    'plan.json': { redirects: [{ from: '/old/', to: '/new/#part', why: 'Merged.' }] },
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
  assert.equal(readFileSync(join(root, 'public/images/logo.png'), 'utf8'), 'the site’s own logo', 'a file already in public/ is left alone');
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
    'elsewhere: https://example.test/about/ is not a captured page (use an address from capture/index.json)',
    'profile: cites the Google profile, but none was captured (capture/gbp.txt)',
    'made-up: an entry needs id, claim, source and quote',
    'finding 2 (/about/): quote not found in https://example.test/: "Open until midnight"',
    'a "confirm" entry needs what and why',
  ]);
  assert.deepEqual(checkClaims(project({})).problems, ['no claims.json: the fact check writes the claims ledger']);
});

test('a photo shown twice on a page is found, but not a phone copy beside a desktop copy', async () => {
  const { repeatedPhotos } = await import('./check-photos.mjs');
  const page = (main) => `<header><img src="/images/logo.png"></header><main>${main}</main><footer><img src="/images/logo.png"></footer>`;
  assert.deepEqual(repeatedPhotos(page('<img src="/images/logo.png"><img src="/images/logo.png"><img src="/images/team.webp">')).twice, [], 'the logo standing in on two cards is not a repeat');
  assert.deepEqual(repeatedPhotos(page('<img class="w-full lg:hidden" src="/images/hero.webp"><div class="relative hidden lg:block"><img src="/images/hero.webp"></div><img src="/images/team.webp">')), { twice: [], same: [], alike: [] });
  assert.deepEqual(repeatedPhotos(page('<img src="/images/hero.webp"><a><img src="/images/hero.webp"></a><img src="/images/team-300.webp"><img src="/images/team.webp"><img src="/images/pool-150x150.webp"><img src="/images/pool-sq-300.webp">')), {
    twice: ['/images/hero.webp'],
    same: [],
    alike: [['/images/team-300.webp', '/images/team.webp'], ['/images/pool-150x150.webp', '/images/pool-sq-300.webp']],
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
  assert.deepEqual(repeatedPhotos(page(img('cream.webp') + img('stone.webp') + img('fence.webp')), looks), { twice: [], same: [], alike: [] });
  assert.deepEqual(repeatedPhotos(page(`<img class="lg:hidden" src="/images/drive.webp"><div class="hidden lg:block">${img('drive-1.webp')}</div>`), looks).same, []);
  // Two products shot the same way: an upright shape on white, alike but for a detail.
  const guitar = (x) => (x > 0.45 && x < 0.55 ? 60 : 245);
  const other = (x, y) => (x > 0.46 && x < 0.54 && y > 0.5 && y < 0.57 ? 230 : guitar(x));
  const shop = new Map([await picture('guitar-red.webp', 600, 400, guitar), await picture('guitar-blue.webp', 600, 400, other), await picture('guitar-red-360x.webp', 360, 240, guitar)]);
  const found = repeatedPhotos(page(img('guitar-red.webp') + img('guitar-blue.webp')), shop);
  assert.deepEqual([found.same, found.alike], [[], [['/images/guitar-red.webp', '/images/guitar-blue.webp']]], 'two products shot alike are listed to look at');
  assert.deepEqual(repeatedPhotos(page(img('guitar-red.webp') + img('guitar-red-360x.webp')), shop).same, [['/images/guitar-red.webp', '/images/guitar-red-360x.webp']], 'one product picture at two sizes is still a repeat');
});
