import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { buildBrief, toParts, withoutReviews, wrap, writerBrief } from './brief.mjs';

const script = fileURLToPath(new URL('./brief.mjs', import.meta.url));
const site = 'https://www.example.com';

function project() {
  const root = mkdtempSync(join(tmpdir(), 'brief-'));
  const put = (file, text) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), typeof text === 'string' ? text : JSON.stringify(text, null, 1));
  };
  put('plan.json', {
    site: `${site}/`, region: 'au', regulatedHealth: false, preview: true, legal: ['every-business', 'trades'],
    pages: [
      { path: '/', kind: 'home', from: [`${site}/`, `${site}/about/`], purpose: 'what and where', checks: ['first-phone-screen'], blocks: ['custom'], photo: 'van.webp' },
      { path: '/hot-water/', kind: 'service', from: [`${site}/hot-water/`, `${site}/`], purpose: 'hot water', checks: ['page-per-service', 'first-phone-screen'] },
      { path: '/gas/', kind: 'service', from: [`${site}/gas/`, 'answers'], purpose: 'gas fitting', checks: ['page-per-service'] },
      { path: '/blocked-drains/', kind: 'service', from: [], name: 'Blocked drains', stub: true },
    ],
    redirects: [{ from: '/old-gas/', to: '/gas/#prices', why: 'folded in' }, { from: '/team/', to: '/#team', why: 'folded in' }],
    custom: [{ name: 'Timetable', why: 'its own table', pages: ['/'], id: 'times', title: 'Opening times' }],
    writerBatches: [['/', '/hot-water/'], ['/gas/']],
  });
  put('capture/site-map.json', { pages: ['/', '/about/', '/hot-water/', '/gas/'].map((path) => ({ url: `${site}${path}`, state: 'saved', file: `pages/${path === '/' ? 'home' : path.slice(1, -1)}.txt` })) });
  put('capture/pages/home.txt', '# Home\n[p] Plumbers in Perth since 1990.');
  put('capture/pages/about.txt', `# About\n[p] ${'We fix pipes. '.repeat(200)}`);
  put('capture/pages/hot-water.txt', '# Hot water\n[p] Rheem and Rinnai systems.');
  put('capture/pages/gas.txt', '# Gas\n[p] Licensed gasfitter 1234.');
  put('capture/answers.txt', 'Q: Do you do gas?\nA: Yes, all gas work.');
  put('capture/shared.txt', '[a] Call 08 9000 0000');
  put('photos.txt', [
    'van.webp | 1600x900 landscape | photo | hero | the van | on: /about/',
    'tank.webp | 1200x800 landscape | photo | body | a hot water tank | on: /hot-water/ | opens: /hot-water/',
    'meter.webp | 1200x800 landscape | photo | body | a gas meter | on: /gas/',
    'logo.webp | 400x100 landscape | logo | no | the logo | on: every page (4 of 4)',
    'owner.webp | 900x1200 portrait | photo | body | the owner at work',
  ].join('\n'));
  put('src/content/business.ts', [
    'export const business = {',
    "  name: 'Example Plumbing',",
    '  reviews: {',
    '    rating: 4.9,',
    '    fiveStar: [',
    "      { author: 'Ann', date: '2026-01-01', text: 'Fixed our tank in an hour.' },",
    "      { author: 'Bo', date: '2026-02-01', text: 'Great work.' },",
    '    ],',
    '  },',
    '};',
  ].join('\n'));
  put('src/content/data.ts', "export const settings = { services: { kicker: 'Licensed plumbers' } };");
  put('docs/components.md', '# Components\n\n## The content contract\n\nEvery frontmatter is strict.\n\n### Blocks\n\nA block has a type.\n\n## The pieces\n\nNot for writers.');
  put('references/catalogue.json', { checks: [{ id: 'first-phone-screen', should: 'The first phone screen says what and where.' }, { id: 'page-per-service', should: 'Each service has its own page.' }] });
  put('references/legal/au.md', '# Australia: rules\n\nChecked: 2026-12-09. Not legal advice.\n\n## Sections\n\n| File | Section | Covers |\n');
  put('references/legal/au/every-business.md', '## Every business\n\n### False claims\n- **Rule:** no misleading claims.');
  put('references/legal/au/trades.md', '## Trades\n\n### Licences\n- **Rule:** licence numbers as the business gives them.');
  put('references/legal/au/shows-prices.md', '## Shows prices\n\n### Prices\n- **Rule:** the total price.');
  return root;
}

test("a writer's brief holds what its batch needs, each source once, and nothing of the other batch's", () => {
  const root = project();
  const { pages, blocks } = writerBrief({ project: root, batch: 1 });
  const brief = blocks.join('\n\n');
  assert.deepEqual(pages, ['/', '/hot-water']);
  assert.match(brief, /==== Writer batch 1 of 2: \/, \/hot-water ====/);
  assert.match(brief, /Region: au\. Regulated health: no\. A preview: a stub is not built\./);
  assert.match(brief, /== \/hot-water\/ \(`order`: 1\) ==/, "a service's order counts the built service pages");
  assert.match(brief, /"purpose": "what and where"/);
  assert.match(brief, /"name":"Timetable"/);
  assert.match(brief, /\/team\/ -> \/#team/);
  assert.doesNotMatch(brief, /\/old-gas\//, "a redirect to another batch's page is not this batch's");
  assert.match(brief, /\/blocked-drains\/ service, a stub: "Blocked drains"/);
  assert.match(brief, /^\/ home, this batch$/m);
  assert.equal(brief.match(/^first-phone-screen: The first phone screen says what and where\.$/gm).length, 1);
  assert.equal(brief.match(/Plumbers in Perth since 1990/g).length, 1);
  assert.match(brief, /== https:\/\/www\.example\.com\/ \(for \/, \/hot-water\/\) ==/);
  assert.match(brief, /Rheem and Rinnai/);
  assert.doesNotMatch(brief, /Licensed gasfitter|all gas work/, "the other batch's sources stay out");
  for (const file of ['van.webp', 'tank.webp', 'logo.webp', 'owner.webp']) assert.match(brief, new RegExp(`^${file.replace('.', '\\.')} \\|`, 'm'), file);
  assert.doesNotMatch(brief, /meter\.webp/);
  assert.doesNotMatch(brief, /\[a\] Call 08 9000 0000/, 'shared.txt is left out: business.ts and data.ts hold its facts');
  assert.match(brief, /name: 'Example Plumbing'/);
  assert.match(brief, /fiveStar: \[\], \/\/ 2 reviews, left out of the brief/);
  assert.doesNotMatch(brief, /Fixed our tank/);
  assert.match(brief, /kicker: 'Licensed plumbers'/);
  assert.match(brief, /Checked: 2026-12-09\. Not legal advice\./);
  assert.match(brief, /## Every business[\s\S]*## Trades/);
  assert.doesNotMatch(brief, /## Shows prices|## Sections/);
  assert.match(brief, /==== The page format \(docs\/components\.md\) ====\n\n## The content contract[\s\S]*A block has a type\.$/);
  assert.doesNotMatch(brief, /Not for writers/);
});

test("a named source is read as a page, and a region with no reference says to invent no claims", () => {
  const root = project();
  const plan = JSON.parse(readFileSync(join(root, 'plan.json'), 'utf8'));
  writeFileSync(join(root, 'plan.json'), JSON.stringify({ ...plan, region: 'nz' }));
  const brief = writerBrief({ project: root, batch: 2 }).blocks.join('\n\n');
  assert.match(brief, /== answers \(for \/gas\/\) ==\n\nQ: Do you do gas\?/);
  assert.match(brief, /== \/gas\/ \(`order`: 2\) ==/);
  assert.match(brief, /\/old-gas\/ -> \/gas\/#prices/);
  assert.match(brief, /No reference for region "nz" yet: try not to invent claims\./);
  assert.throws(() => writerBrief({ project: root, batch: 3 }), /plan\.json has 2 writer batches: ask for 1 to 2/);
});

test("a service page's brief names the service as services.json ranks it, and what its customers search", () => {
  const root = project();
  writeFileSync(join(root, 'services.json'), JSON.stringify({ services: [{ name: 'Hot water systems', search: 'hot water repairs', reasons: ['first in the menu'], page: '/hot-water/' }, { name: 'Gas', search: 'gas fitter', reasons: ['in the menu'], page: '/gas/' }] }));
  const brief = writerBrief({ project: root, batch: 1 }).blocks.join('\n\n');
  assert.match(brief, /== \/hot-water\/ \(`order`: 1\) ==\n\nThe service \(services\.json, ranked 1 of 2\): its name "Hot water systems"; what its customers search, "hot water repairs", which the metaTitle and the question headings carry\./);
  assert.doesNotMatch(brief.split('== /hot-water/')[0], /services\.json, ranked/, 'the home page has none');
  writeFileSync(join(root, 'services.json'), '{ not json');
  assert.doesNotMatch(writerBrief({ project: root, batch: 1 }).blocks.join('\n'), /services\.json, ranked/, 'an unreadable list: none, and no failure');
});

test("an older project's region file, with no sections beside it, is given whole", () => {
  const root = project();
  rmSync(join(root, 'references/legal/au'), { recursive: true });
  const brief = writerBrief({ project: root, batch: 1 }).blocks.join('\n\n');
  assert.match(brief, /==== The region's rules ====\n\n# Australia: rules[\s\S]*## Sections/);
});

test('a long line is broken at a space, and the reviews come out of business.ts however many there are', () => {
  const line = 'word '.repeat(1000).trim();
  const wrapped = wrap(line, 100);
  assert.ok(wrapped.split('\n').every((part) => part.length <= 100));
  assert.equal(wrapped.split(/\s+/).length, 1000, 'no word lost');
  assert.equal(wrap('short\nlines', 100), 'short\nlines');
  assert.equal(withoutReviews("export const business = { name: 'A' };"), "export const business = { name: 'A' };");
});

test('the brief is packed into parts under the limit, in order, a block split only where it is too long', () => {
  const blocks = ['a'.repeat(30), 'b'.repeat(30), `${'c'.repeat(40)}\n${'d'.repeat(40)}\n${'e'.repeat(40)}`];
  const parts = toParts(blocks, 70);
  assert.ok(parts.every((part) => part.length <= 70), parts.map((part) => part.length).join());
  assert.equal(parts.join('\n\n').replace(/\s/g, ''), blocks.join('').replace(/\s/g, ''));
  assert.deepEqual(toParts(['x', 'y'], 70), ['x\n\ny']);
});

test('npm run brief -- write <batch> writes the parts to .look/brief/ and prints their paths', () => {
  const root = project();
  const run = spawnSync(process.execPath, [script, 'write', '1', '--project', root], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const files = readdirSync(join(root, '.look/brief')).sort();
  assert.ok(files.length >= 1 && files.every((file) => /^write-1-\d+\.md$/.test(file)), files.join());
  for (const file of files) assert.ok(run.stdout.includes(join(root, '.look/brief', file)), `${file} is printed`);
  assert.match(readFileSync(join(root, '.look/brief/write-1-1.md'), 'utf8'), /^Writer batch 1: brief part 1 of \d+\./);
  const wrong = spawnSync(process.execPath, [script, 'write', '9', '--project', root], { encoding: 'utf8' });
  assert.equal(wrong.status, 2);
  assert.match(wrong.stderr, /ask for 1 to 2/);
});

test("the build's brief holds each page's kind and blocks, the jobs with a new place and the custom components", () => {
  const root = project();
  const plan = JSON.parse(readFileSync(join(root, 'plan.json'), 'utf8'));
  plan.jobs = [{ job: 'enquiry form', covers: ['forms[0]'], new: 'the enquiry band' }, { job: 'old login', covers: ['logins[0]'], new: null, dropped: 'staff only' }];
  plan.pages[1].action = { label: 'Shop online', href: 'https://shop.example.com/' };
  const brief = buildBrief(plan);
  assert.match(brief, /A preview: each stub is a page `npm run assemble` writes\./);
  assert.match(brief, /^\/ home: custom$/m);
  assert.match(brief, /^\/hot-water\/ service: own button "Shop online" -> https:\/\/shop\.example\.com\/$/m);
  assert.match(brief, /^\/blocked-drains\/ service, a stub, "Blocked drains"$/m);
  assert.match(brief, /^- enquiry form: the enquiry band$/m);
  assert.doesNotMatch(brief, /old login/, 'a dropped job has no place to find');
  assert.match(brief, /"name":"Timetable"/);
  assert.match(brief, /2 in the plan/);
  assert.doesNotMatch(brief, /what and where|van\.webp/, "a page's purpose and photo stay in plan.json");
  const run = spawnSync(process.execPath, [script, 'build', '--project', root], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /== Pages: path, kind and blocks ==/);
});
