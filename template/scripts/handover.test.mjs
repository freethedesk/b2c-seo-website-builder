import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { agentProblems, coveredBy, handover, opportunities, pagesNamed, siteFindings } from './handover.mjs';

const script = fileURLToPath(new URL('./handover.mjs', import.meta.url));

// A made-up electrician's full build, as its files would read.
const plan = () => ({
  site: 'https://www.saltbush-electrical.example.com/',
  region: 'au',
  regulatedHealth: false,
  brand: { why: 'The logo\'s teal for buttons, with a warm sand accent.' },
  pages: [
    { path: '/', kind: 'home' },
    { path: '/about/', kind: 'page' },
    { path: '/switchboards/', kind: 'service' },
    { path: '/lighting/', kind: 'service', thin: true },
    { path: '/solar/', kind: 'service' },
    { path: '/privacy/', kind: 'page', privacy: 'written' },
  ],
  serviceGap: [{ service: 'solar', page: '/solar/' }],
  redirects: [{ from: '/old-lighting/', to: '/lighting/', why: 'The same service at a second address.' }],
  groups: [{ id: 'tag', decision: 'none', plan: 'Tag archives list posts only.', redirectTo: '/' }],
  jobs: [
    { job: 'enquiry form', covers: ['forms[0]'], new: 'the enquiry band' },
    { job: 'call tracking', covers: ['addons[0]'], new: null, dropped: 'No visitor uses it.' },
  ],
  owner: [
    'The home page has no team block: the site names only one electrician, with no photo or role.',
    'Switchboards and lighting are pinned as the money pages (/switchboards/, /lighting/).',
  ],
  risks: ['Licences: the site shows no electrical contractor licence number; none is added unless the owner supplies it.'],
  serviceArea: { states: 'suburbs', base: 'Northbay', claimed: ['Northbay', 'Eastvale', 'Westhaven'].map((name) => ({ name, source: 'https://www.saltbush-electrical.example.com/' })), named: ['Northbay', 'Eastvale', 'Westhaven'] },
});

const pages = () =>
  new Map([
    ['/switchboards', { data: { path: '/switchboards/', title: 'Switchboard upgrades', image: '/images/board.webp', faqs: [{ q: 'How long?', a: 'A day.' }] }, body: 'Upgrades from $1,200.' }],
    ['/lighting', { data: { path: '/lighting/', title: 'Lighting' }, body: 'Downlights and outdoor lights.' }],
    ['/solar', { data: { path: '/solar/', title: 'Solar panels', image: '/images/solar.webp', faqs: [{ q: 'Rebates?', a: 'Ask us.' }] }, body: 'Panels and inverters.' }],
    ['/', { data: { path: '/', title: 'Home', blocks: [{ type: 'map', title: 'Where we work', text: 'Based in Northbay, we work across Eastvale and Westhaven.' }] }, body: '' }],
  ]);

const run = (over = {}) => ({
  plan: plan(),
  name: 'Saltbush Electrical',
  business: { name: 'Saltbush Electrical', hours: [] },
  claims: {
    claims: [],
    confirm: [
      { what: 'Open since 2009', why: 'The about page says 2009 and the footer 2010.', pages: ['/about/'] },
      { what: 'Is the warranty five years?', why: 'Only the solar page says so.', was: "'five-year warranty' (/solar/)" },
      { what: "'The safest switchboards in town'", why: 'An unbacked superlative (ACL s 18).', safer: 'Switchboards built to the current standard', pages: ['/switchboards/'] },
    ],
  },
  factCheck: { findings: [{ verdict: 'lost', page: '/lighting/', fix: 'none: the original\'s price table is an image' }] },
  siteMap: {
    pages: [
      { url: 'https://www.saltbush-electrical.example.com/', state: 'saved' },
      { url: 'https://www.saltbush-electrical.example.com/about/', state: 'saved' },
      { url: 'https://www.saltbush-electrical.example.com/switchboards/', state: 'saved' },
      { url: 'https://www.saltbush-electrical.example.com/lighting/', state: 'saved' },
      { url: 'https://www.saltbush-electrical.example.com/huge-gallery/', state: 'failed', why: 'status 500' },
      { url: 'https://www.saltbush-electrical.example.com/tag/a/', state: 'listed', group: 'tag' },
    ],
  },
  inventory: {
    named_services: [
      { name: 'Smoke alarms', where: ['list'], mentioned_on: 6, page: null },
      { name: 'Switchboard upgrades', where: ['menu'], mentioned_on: 9, page: null },
      { name: 'Award winners', where: ['heading'], mentioned_on: 9, page: null },
      { name: 'EV chargers', where: ['menu'], mentioned_on: 2, page: null },
    ],
  },
  reviews: { rating: 4.9, count: 8, fiveStar: [{ author: 'A. Reader', date: 'a month ago', text: 'Quick and tidy.' }] },
  finish: { factCheck: { claimsPass: true, checksPass: true, failing: '' } },
  legalReport: null,
  launch: '# Going live\n\n## 1. A private GitHub repository (you)\n\n## 2. Live mode\n',
  problemsText: '## write\n- The brief did not say where the footer badge goes.\n',
  pages: pages(),
  regions: new Map([['au', new Set(['every-business'])]]),
  tokens: 'log: run 1 (redesign), finished: 52 min, 40.1M tokens',
  ...over,
});

test('the chat says the site, a line on it, what needs an answer, the next steps and a numbered menu with counts', () => {
  const { summary, menu } = handover(run(), { at: 'http://localhost:4400/' });
  const lines = summary.split('\n');
  assert.equal(lines[0], "Saltbush Electrical's new site: http://localhost:4400/");
  assert.match(lines[1], /^6 pages: 4 at their old address, 2 new \(1 new service page among them\); 1 old address redirected\./);
  assert.equal(lines[2], '3 things need your answer before this goes live: 2 facts to confirm and 1 piece of wording that may break an advertising rule.');
  assert.match(summary, /Next: look through the site, and ask me for any changes\.\nWhen it is right, LAUNCH\.md/);
  assert.match(summary, /Everything is saved in handover\/ in your project folder/);
  assert.deepEqual(menu.map((entry) => entry.line), [
    '1. Facts to confirm (2)',
    '2. Wording that may break advertising rules (1)',
    `3. More SEO opportunities (${opportunities(run()).length})`,
    '4. What was left out, and why (4)',
    '5. Choices made for you (4)',
    '6. Problems the build hit (2)',
    '7. Going live, step by step',
    '8. An optional legal check (extra tokens)',
  ]);
  assert.doesNotMatch(summary, /tokens used|40\.1M/, 'the tokens go in a file, not the chat');
});

test('nothing to answer is said; an empty item is left off the menu', () => {
  const { summary, menu, files } = handover(run({ claims: { claims: [], confirm: [] }, problemsText: '', factCheck: { findings: [] } }));
  assert.match(summary, /^Nothing needs your answer before this goes live\.$/m);
  assert.ok(!menu.some((entry) => /Facts to confirm|Wording|Problems/.test(entry.label)));
  assert.ok(!files['confirm.md'] && !files['wording.md'] && !files['problems.md']);
  assert.match(menu[0].line, /^1\. More SEO opportunities/);
});

test('each file is plain, numbered, with its pages and what to do', () => {
  const { files } = handover(run());
  assert.match(files['confirm.md'], /^1\. \*\*Open since 2009\*\*\n {3}Pages: \/about\/\n {3}Why I ask: .+\n {3}What to do: /m);
  assert.match(files['confirm.md'], /^2\. \*\*Is the warranty five years\?\*\*\n {3}Pages: \/solar\/\n/m, 'pages read from the words where the entry lists none');
  assert.match(files['wording.md'], /Safer wording: "Switchboards built to the current standard"\n {3}What to do: Say "use the safer wording for 1"/);
  assert.match(files['left-out.md'], /Left out: call tracking\*\*\n {3}Why: No visitor uses it\./);
  assert.match(files['left-out.md'], /- \/old-lighting\/ → \/lighting\/: The same service/);
  assert.match(files['left-out.md'], /1 page of the old site could not be saved[\s\S]*huge-gallery\/: status 500/);
  assert.doesNotMatch(files['left-out.md'], /tag\/a\//, 'a page of a group is no failure');
  assert.match(files['choices.md'], /^## What the plan decided\n\n1\. The look: /m);
  assert.match(files['choices.md'], /money pages \(\/switchboards\/, \/lighting\/\)\.\n {3}Pages: \/switchboards\/, \/lighting\//);
  assert.match(files['problems.md'], /A fix the content could not take, on \/lighting\/\*\*\n {3}Pages: \/lighting\/\n {3}What happened: the original's price table is an image/);
  assert.match(files['problems.md'], /write: a problem with the plugin's own instructions or tools\*\*\n {3}What happened: The brief did not say/);
  assert.match(files['going-live.md'], /^1\. A private GitHub repository \(you\)\n2\. Live mode$/m);
  assert.match(files['tokens.md'], /40\.1M tokens/);
  assert.match(files['README.md'], /^- \[Facts to confirm\]\(confirm\.md\) \(2\)$/m);
  assert.match(files['README.md'], /^- An optional legal check \(extra tokens\): ask for it$/m);
  for (const [name, text] of Object.entries(files)) assert.doesNotMatch(text, /undefined|null|NaN|\[object/, name);
});

test('the SEO opportunities each tie to a file of the run, and say why and what to supply', () => {
  const found = opportunities(run());
  const titles = found.map((entry) => entry.title);
  assert.deepEqual(titles, [
    'A page of its own for "Smoke alarms"',
    'More Google reviews',
    'Prices, or a typical range',
    'More on the pages written from very little',
    'Answers to the questions customers ask',
    'Photos of your own work',
    'Your team, by name',
    'Your opening hours',
    'Your licence or registration',
    'Pages for the areas you serve',
  ]);
  for (const entry of found) {
    assert.ok(entry.why && entry.need, entry.title);
    assert.ok(entry.from.length && entry.from.every((from) => /^(capture\/|reviews\.json|src\/content|plan\.json|the plan: ")/.test(from)), `${entry.title}: ${entry.from}`);
  }
  const by = (title) => found.find((entry) => entry.title === title);
  assert.deepEqual(by('Prices, or a typical range').pages, ['/lighting/', '/solar/']);
  assert.deepEqual(by('Answers to the questions customers ask').pages, ['/lighting/']);
  assert.deepEqual(by('Photos of your own work').pages, ['/lighting/']);
  assert.match(by('More Google reviews').from[0], /8 on Google, rated 4\.9/);
  assert.match(by('Your team, by name').from[0], /^the plan: "The home page has no team block/);
  assert.match(by('Pages for the areas you serve').need, /Northbay, Eastvale and Westhaven/);
});

test('no reviews: a profile to set up where none matched, reviews to ask for otherwise, and nothing for regulated health', () => {
  const none = (finish) => opportunities(run({ reviews: null, finish })).map((entry) => entry.title);
  assert.ok(none({ reviews: 'no profile matched the site' }).includes('A Google Business Profile'));
  assert.ok(!none({ reviews: 'no profile matched the site' }).includes('Google reviews on the site'));
  assert.ok(none(null).includes('Google reviews on the site'));
  const health = run({ reviews: null });
  health.plan.regulatedHealth = true;
  assert.ok(!opportunities(health).some((entry) => /review|Profile/i.test(entry.title)));
  assert.match(handover(health).files['left-out.md'], /may not show testimonials/);
});

test('a failed check is a problem, and the chat says so', () => {
  const { summary, files } = handover(run({ finish: { factCheck: { claimsPass: true, checksPass: false, failing: 'check:links: /solar/ links /rebates/, no page' } } }));
  assert.match(summary, /The last checks did not all pass/);
  assert.match(files['problems.md'], /The last checks of the site did not all pass\*\*\n {3}What happened: check:links/);
});

test('a region with no reference yet is named', () => {
  const nz = run();
  nz.plan.region = 'nz';
  assert.match(handover(nz).files['problems.md'], /No rules reference for "nz" yet/);
});

test('the legal pass: offered, its concerns a file once run, never with never', () => {
  const report = { issues: [{ n: 1, issue: 'The licence number is missing', pages: ['/'], why: 'Contractors must show it.', recommendation: 'Add the licence number to the footer.' }], notVerified: [{ concern: 'Solar rebates', why: 'No source read.' }] };
  const offered = handover(run());
  assert.ok(!offered.files['legal.md']);
  const done = handover(run({ legalReport: report }), { legal: 'offer' });
  assert.match(done.files['legal.md'], /^Not legal advice/m);
  assert.match(done.files['legal.md'], /1\. \*\*The licence number is missing\*\*\n {3}Pages: \/\n {3}Why: .+\n {3}Suggested change: Add the licence number to the footer\.\n {3}What to do: Say "apply 1"/);
  assert.match(done.files['legal.md'], /## Not verified\n\n- Solar rebates: No source read\./);
  assert.equal(done.menu.at(-1).line, `${done.menu.length}. Legal concerns (1)`);
  assert.ok(!done.menu.some((entry) => /optional legal check/.test(entry.label)));
  assert.match(handover(run({ legalReport: report }), { legal: 'always' }).files['legal.md'], /Legal concerns/);
  const never = handover(run(), { legal: 'never' });
  assert.ok(!never.menu.some((entry) => /legal/i.test(entry.label)) && !never.files['legal.md']);
  assert.ok(handover(run(), { legal: '${user_config.legal_pass}' }).menu.some((entry) => /optional legal check/.test(entry.label)), 'unfilled: offer');
});

test('a preview carried on, and a new site, say so in the line on the site', () => {
  const carried = run();
  carried.plan.pages = carried.plan.pages.map((page, index) => (index < 3 ? { ...page, carried: true } : page));
  assert.match(handover(carried).summary, /^6 pages: 3 from the preview, 3 built since/m);
  assert.match(handover(carried).files['choices.md'], /with any change you asked for that it did not make, and why/);
  const fresh = run();
  Object.assign(fresh.plan, { fromScratch: true, learned: ['All three competitors have a page for each service.'] });
  assert.match(handover(fresh).summary, /^6 pages, every fact on them one the business gave or has published\.$/m);
  assert.match(handover(fresh).files['choices.md'], /^## Why the site is built this way\n\n1\. All three competitors/m);
});

test('pages named in words, a service covered by a page, and the agents\' problems', () => {
  const paths = new Map([['/', '/'], ['/about', '/about/'], ['/services/gas', '/services/gas/']]);
  assert.deepEqual(pagesNamed("'over 23 years' (/about/) and (/), see /services/gas/, not /nowhere/ or and/or", paths), ['/about/', '/', '/services/gas/']);
  assert.ok(coveredBy('Switchboard upgrades', ['/switchboards/ Switchboard upgrades']));
  assert.ok(!coveredBy('Smoke alarms', ['/switchboards/ Switchboard upgrades']));
  assert.deepEqual(agentProblems('# plan\n- one\n  more\n\n## build\n1. two\n'), [{ step: 'plan', text: 'one more' }, { step: 'build', text: 'two' }]);
});

test('signs the old site was hacked are problems for the owner, first, and the chat says so', () => {
  const text = '- https://www.saltbush-electrical.example.com/about/: hidden links to another site\n- https://www.saltbush-electrical.example.com/about/: hidden links to another site\n- a script from another site.\n';
  assert.deepEqual(siteFindings(text), [
    { page: 'https://www.saltbush-electrical.example.com/about/', what: 'hidden links to another site' },
    { page: null, what: 'a script from another site.' },
  ]);
  const { summary, files, menu } = handover(run({ siteFindingsText: text }));
  assert.match(summary, /^Your current site may have been hacked: see "Problems the build hit"\.$/m);
  assert.ok(menu.some((entry) => entry.line === '6. Problems the build hit (4)'));
  assert.match(files['problems.md'], /^1\. \*\*Your current site's page https:\/\/www\.saltbush-electrical\.example\.com\/about\/ may have been hacked\*\*\n {3}What happened: It holds hidden links to another site\. The new site leaves it out\.\n {3}What to do: Ask your host or web developer to check your current site/m);
  assert.match(files['problems.md'], /^2\. \*\*Your current site's pages may have been hacked\*\*\n {3}What happened: It holds a script from another site\. /m);
  assert.doesNotMatch(handover(run()).summary, /hacked/);
});

test('npm run handover writes handover/ from a project folder and prints the summary; a preview is refused', () => {
  const project = mkdtempSync(join(tmpdir(), 'handover-'));
  mkdirSync(join(project, 'capture'));
  mkdirSync(join(project, 'src/content/services'), { recursive: true });
  writeFileSync(join(project, 'plan.json'), JSON.stringify(plan()));
  writeFileSync(join(project, 'claims.json'), JSON.stringify(run().claims));
  writeFileSync(join(project, 'capture/site-map.json'), JSON.stringify(run().siteMap));
  writeFileSync(join(project, 'src/content/services/lighting.md'), '---\npath: /lighting/\ntitle: Lighting\n---\n\nDownlights.\n');
  writeFileSync(join(project, 'LAUNCH.md'), run().launch);
  mkdirSync(join(project, 'handover'));
  writeFileSync(join(project, 'handover/stale.md'), 'from an earlier run');
  const done = spawnSync(process.execPath, [script, '--project', project, '--legal', 'never', '--at', 'http://localhost:4401/'], { encoding: 'utf8' });
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /^saltbush-electrical\.example\.com's new site: http:\/\/localhost:4401\//);
  assert.match(done.stdout, /^1\. Facts to confirm \(2\)$/m);
  assert.ok(!existsSync(join(project, 'handover/stale.md')), 'it rewrites the folder');
  assert.deepEqual(readdirSync(join(project, 'handover')).sort(), ['README.md', 'choices.md', 'confirm.md', 'going-live.md', 'left-out.md', 'seo.md', 'wording.md']);
  assert.match(readFileSync(join(project, 'handover/seo.md'), 'utf8'), /Pages: \/lighting\//);

  writeFileSync(join(project, 'plan.json'), JSON.stringify({ ...plan(), preview: true }));
  const preview = spawnSync(process.execPath, [script, '--project', project], { encoding: 'utf8' });
  assert.equal(preview.status, 2);
  assert.match(preview.stderr, /Finish a preview/);

  const help = spawnSync(process.execPath, [script, '--help'], { encoding: 'utf8' });
  assert.match(help.stdout, /--legal +the legal_pass setting/);
});
