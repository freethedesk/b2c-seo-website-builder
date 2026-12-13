import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

import { RECORD, assemble, closest, stubPage } from './assemble.mjs';

function project(files) {
  const root = mkdtempSync(join(tmpdir(), 'assemble-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return root;
}

const built = (path, title, more = {}) => ({ path, title, summary: '', text: '', kind: 'page', from: [], ...more });
const pages = [
  built('/', 'Home', { kind: 'home' }),
  built('/colorbond-fencing', 'Colorbond fencing', { kind: 'service' }),
  built('/projects', 'Projects', { text: '- [Smith Street, Morley](/smith-street)\n' }),
  built('/about', 'About us'),
];
const plan = { nav: [{ label: 'About', href: '/about' }, { label: 'Projects', href: '/projects' }] };

test('a stub lists the built pages closest to it: one that links it, then one of its kind', () => {
  const linked = closest({ path: '/smith-street', kind: 'page', name: 'Smith Street, Morley', from: [] }, pages, plan);
  assert.deepEqual([linked.alike, linked.near.map((page) => page.path)], [true, ['/projects']]);
  const service = closest({ path: '/pool-fencing', kind: 'service', name: 'Pool fencing', from: [] }, pages, plan);
  assert.deepEqual(service.near.map((page) => page.path), ['/colorbond-fencing']);
});

test('a stub with nothing like it lists the menu pages, and never the home page', () => {
  const none = closest({ path: '/privacy-policy', kind: 'page', name: 'Privacy policy', from: [] }, pages, plan);
  assert.deepEqual([none.alike, none.near.map((page) => page.path)], [false, ['/about', '/projects', '/colorbond-fencing']]);
});

test('a stub page links built pages and the home page, and never the original site', () => {
  const stub = { path: '/smith-street', kind: 'page', name: 'Smith Street, Morley', from: ['https://example.com.au/smith-street'], stub: true };
  const text = stubPage(stub, new Map(), closest(stub, pages, plan));
  assert.match(text, /lead: "This page isn't built yet\."/);
  assert.match(text, /The closest pages:\n\n- \[Projects\]\(\/projects\)/);
  assert.doesNotMatch(text, /https?:/);
});

test('a stub for a page the original never had, with no source, gets its page and the built pages closest to it', () => {
  const root = project({
    'plan.json': {
      preview: true,
      pages: [
        { path: '/', kind: 'home', from: [] },
        { path: '/services/', kind: 'page', from: [] },
        { path: '/gutters/', kind: 'service', from: [] },
        { path: '/about/', kind: 'page', from: [] },
        { path: '/roof-repairs/', kind: 'service', name: 'Roof repairs', stub: true },
      ],
    },
    'src/content/pages/home.md': '---\ntitle: "Home"\npath: "/"\n---\nBody.\n',
    'src/content/pages/services.md': '---\ntitle: "Our services"\npath: "/services/"\n---\n- [Roof repairs](/roof-repairs/)\n',
    'src/content/services/gutters.md': '---\ntitle: "Gutter cleaning"\npath: "/gutters/"\n---\nBody.\n',
    'src/content/pages/about.md': '---\ntitle: "About us"\npath: "/about/"\n---\nBody.\n',
  });
  try {
    assert.equal(assemble(root).stubs, 1);
    const text = readFileSync(join(root, 'src/content/pages/stub-roof-repairs.md'), 'utf8');
    assert.match(text, /^h1: "Roof repairs"$/m);
    assert.match(text, /The closest pages:\n\n- \[Our services\]\(\/services\/\)\n- \[Gutter cleaning\]\(\/gutters\/\)\n/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a rerun keeps a stub page changed since assemble wrote it, rewrites the rest, and --force rewrites it too', () => {
  const plan = (more = []) => ({
    pages: [
      { path: '/', kind: 'home', from: [] },
      { path: '/about/', kind: 'page', from: [] },
      { path: '/gas/', kind: 'service', name: 'Gas fitting', from: [], stub: true },
      { path: '/drains/', kind: 'service', name: 'Blocked drains', from: [], stub: true },
      ...more,
    ],
  });
  const root = project({
    'plan.json': plan(),
    'src/content/pages/home.md': '---\ntitle: "Home"\npath: "/"\n---\nBody.\n',
    'src/content/pages/about.md': '---\ntitle: "About us"\npath: "/about/"\n---\nBody.\n',
  });
  const page = (name) => join(root, 'src/content/pages', name);
  try {
    assemble(root);
    const again = assemble(root);
    assert.deepEqual([again.stubs, again.kept], [2, []], 'a rerun with nothing changed rewrites both');
    assert.ok(existsSync(join(root, RECORD)));
    const edited = readFileSync(page('stub-gas.md'), 'utf8').replace("This page isn't built yet.", 'Gas fitting is on its way.');
    writeFileSync(page('stub-gas.md'), edited);
    // The plan changes: a new built page, so the untouched stub's list changes too.
    writeFileSync(join(root, 'plan.json'), JSON.stringify(plan([{ path: '/drain-cleaning/', kind: 'service', from: [] }])));
    writeFileSync(page('drain-cleaning.md'), '---\ntitle: "Drain cleaning"\npath: "/drain-cleaning/"\n---\nBody.\n');
    const rerun = assemble(root);
    assert.deepEqual([rerun.stubs, rerun.kept], [1, ['stub-gas.md']]);
    assert.equal(readFileSync(page('stub-gas.md'), 'utf8'), edited, 'the changed page is kept as it was');
    assert.match(readFileSync(page('stub-drains.md'), 'utf8'), /\[Drain cleaning\]\(\/drain-cleaning\/\)/, 'the other is rewritten from the plan');
    assert.deepEqual(assemble(root).kept, ['stub-gas.md'], 'and kept again on the next run');
    const forced = assemble(root, { force: true });
    assert.deepEqual([forced.stubs, forced.kept], [2, []]);
    assert.doesNotMatch(readFileSync(page('stub-gas.md'), 'utf8'), /on its way/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a stub page with no record is kept if it differs from what assemble writes; one the plan drops goes, and is named if changed', () => {
  const stub = { path: '/gas/', kind: 'service', name: 'Gas fitting', from: [], stub: true };
  const root = project({
    'plan.json': { pages: [{ path: '/', kind: 'home', from: [] }, stub, { path: '/drains/', kind: 'service', name: 'Drains', from: [], stub: true }] },
    'src/content/pages/home.md': '---\ntitle: "Home"\npath: "/"\n---\nBody.\n',
    'src/content/pages/stub-gas.md': '---\ntitle: "Gas fitting"\npath: "/gas/"\n---\nWritten by hand.\n',
  });
  try {
    assert.deepEqual(assemble(root).kept, ['stub-gas.md']);
    writeFileSync(join(root, 'src/content/pages/stub-drains.md'), 'changed');
    writeFileSync(join(root, 'plan.json'), JSON.stringify({ pages: [{ path: '/', kind: 'home', from: [] }, stub] }));
    const done = assemble(root);
    assert.deepEqual(done.removedChanged, ['stub-drains.md']);
    assert.ok(!existsSync(join(root, 'src/content/pages/stub-drains.md')), 'a stub the plan no longer has goes, changed or not');
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(root, RECORD), 'utf8')).stubs), [], 'and leaves the record');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a file the site names that is in public/ but not in the capture is listed, and left alone; the art step\'s are not listed', () => {
  const root = project({
    'src/content/pages/home.md': '---\nimage: /images/team-crop.webp\n---\n![x](/images/van.webp)\n',
    'src/content/services/wiring.md': '---\nimage: /images/art/switchboard.svg\n---\n',
    'public/images/team-crop.webp': 'a cropped copy',
    'public/images/art/switchboard.svg': '<svg/>',
    'capture/images/van.webp': 'van',
  });
  try {
    const done = assemble(root);
    assert.deepEqual([done.onlyPublic, done.copied, done.missing], [['images/team-crop.webp'], ['images/van.webp'], []]);
    assert.equal(readFileSync(join(root, 'public/images/team-crop.webp'), 'utf8'), 'a cropped copy');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a photo changed or replaced in the capture since it was copied is copied again; one the same is left', () => {
  const root = project({
    'src/content/pages/home.md': '---\nimage: /images/van.webp\n---\n![x](/images/team.webp)\n',
    'capture/images/van.webp': 'the new van',
    'public/images/van.webp': 'the old van',
    'capture/images/team.webp': 'team',
    'public/images/team.webp': 'team',
  });
  try {
    const done = assemble(root);
    assert.deepEqual([done.copied, done.updated], [[], ['images/van.webp']]);
    assert.equal(readFileSync(join(root, 'public/images/van.webp'), 'utf8'), 'the new van');
    assert.deepEqual(assemble(root).updated, [], 'a rerun has nothing to copy');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a badge named by its bare file name is copied as /images/<name>, and fails where it is nowhere', () => {
  const root = project({
    'src/content/data.ts': "export const settings = { footer: { badges: { items: [{ file: 'trade-member.webp', alt: 'A member' }, { file: '/images/award.png', alt: 'An award' }] } } };\n",
    'capture/images/trade-member.webp': 'mark',
    'capture/images/award.png': 'award',
  });
  try {
    assert.deepEqual(assemble(root).copied.sort(), ['images/award.png', 'images/trade-member.webp']);
    assert.equal(readFileSync(join(root, 'public/images/trade-member.webp'), 'utf8'), 'mark');
    writeFileSync(join(root, 'src/content/data.ts'), "export const settings = { enquiry: { badges: { items: [{ file: 'gone.webp', alt: 'Gone' }] } } };\n");
    assert.deepEqual(assemble(root).missing, ['/images/gone.webp (named in src/content/data.ts)']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a custom component's bare image names are copied where the capture has them; other quoted names are left", () => {
  const root = project({
    'src/app/_components/FloorPlans.tsx': "const PLANS = [{ name: 'Plan A', plan: 'plan-a.webp' }, { name: 'Plan B', plan: 'plan-b.jpg' }];\nconst NOTE = 'see diagram.png';\nexport const ICON = 'not-in-capture.webp';\n",
    'capture/images/plan-a.webp': 'plan',
    'capture/images/plan-b.jpg': 'plan',
  });
  try {
    const done = assemble(root);
    assert.deepEqual([done.copied.sort(), done.missing], [['images/plan-a.webp', 'images/plan-b.jpg'], []]);
    assert.ok(existsSync(join(root, 'public/images/plan-a.webp')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
