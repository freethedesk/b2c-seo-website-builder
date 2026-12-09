import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

import { askedWeights, contrast, draft, draftNotes, fontSummary, mainEmail, palette, parseAddress, svgSize, themeSummary, warm } from './foundation.mjs';

test('a warm button colour leaves the grounds grey, a cool one tints them', () => {
  assert.equal(warm('#cc0000'), true);
  assert.equal(warm('#fcd803'), true);
  assert.equal(warm('#1f4e79'), false);
  assert.equal(warm('#777777'), false);
  const spread = (colour) => Math.max(...[1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16))) - Math.min(...[1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)));
  for (const action of ['#cc0000', '#fcd803', '#ef7d00']) {
    const tokens = palette(action, '#888888');
    assert.ok(spread(tokens['--surface-dark']) < 12, `${action}: the dark ground is a charcoal, not a brown (${tokens['--surface-dark']})`);
    assert.ok(spread(tokens['--surface-tint-strong']) < 8, `${action}: the pale ground is a grey, not a pink (${tokens['--surface-tint-strong']})`);
    assert.ok(contrast(tokens['--text-on-brand'], action) >= 4.5);
    assert.ok(contrast(tokens['--text-action'], '#ffffff') >= 4.5);
  }
  assert.ok(spread(palette('#1f4e79', '#e8a33d')['--surface-dark']) > 20, 'a blue still gives a navy');
});

test('a post office box is the note, never the street', () => {
  assert.deepEqual(parseAddress('PO Box 123, Midvale WA 6936'), { street: '', suburb: 'Midvale', state: 'WA', postcode: '6936', note: 'PO Box 123' });
  assert.deepEqual(parseAddress('Unit 3, 15-17 Example Street, Perth WA 6000'), { street: 'Unit 3, 15-17 Example Street', suburb: 'Perth', state: 'WA', postcode: '6000' });
});

test("a vector logo's size comes from its own markup", () => {
  assert.deepEqual(svgSize('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 534.2 283"><g/></svg>'), { width: 534, height: 283 });
  assert.deepEqual(svgSize('<svg width="120px" height="40">'), { width: 120, height: 40 });
  assert.deepEqual(svgSize('<svg>'), { width: 0, height: 0 });
});

test("the business's own mailbox comes before a person's", () => {
  assert.equal(mainEmail([{ email: 'jesse@example.com.au' }, { email: 'office@example.com.au' }]), 'office@example.com.au');
  assert.equal(mainEmail([{ email: 'troy@example.com.au' }]), 'troy@example.com.au');
  assert.equal(mainEmail([]), undefined);
});

test('once business.ts exists, the theme and the fonts are left alone, unless forced', () => {
  const project = mkdtempSync(join(tmpdir(), 'foundation-'));
  const put = (file, body) => {
    mkdirSync(dirname(join(project, file)), { recursive: true });
    writeFileSync(join(project, file), body);
  };
  put('plan.json', JSON.stringify({ site: 'https://www.example.com/', regulatedHealth: false, brand: { logo: 'capture/images/logo.png', action: '#1f4e79', accent: '#e8a33d', headingFont: 'Archivo', bodyFont: 'Inter' } }));
  put('capture/inventory.json', JSON.stringify({ contact: { phones: [{ number: '(08) 9000 0000' }] } }));
  put('capture/images/logo.png', 'logo');
  put('src/app/layout.tsx', "import { Inter, Lora } from 'next/font/google';\nconst head = Lora({});\nconst body = Inter({});\n");
  put('src/app/theme.css', '/* the design */');

  const first = draft(project);
  assert.deepEqual([first.kept, first.wrote.length], [false, 3]);
  assert.match(readFileSync(join(project, 'src/app/layout.tsx'), 'utf8'), /const head = Archivo\(/);

  // The design is settled: a preview's carry-on runs the draft again and keeps it.
  put('src/app/theme.css', '/* the settled design */');
  put('src/app/layout.tsx', "import { Fraunces, Inter } from 'next/font/google';\nconst head = Fraunces({});\nconst body = Inter({});\n");
  put('src/content/business.ts', '// settled');
  const again = draft(project);
  assert.deepEqual([again.kept, again.wrote], [true, []]);
  assert.equal(readFileSync(join(project, 'src/app/theme.css'), 'utf8'), '/* the settled design */');
  assert.match(readFileSync(join(project, 'src/app/layout.tsx'), 'utf8'), /Fraunces/);
  assert.equal(readFileSync(join(project, 'src/content/business.ts'), 'utf8'), '// settled');
  assert.equal(readFileSync(join(project, 'public/images/logo.png'), 'utf8'), 'logo', 'the logo is still copied');

  assert.equal(draft(project, { force: true }).wrote.length, 3);
  assert.match(readFileSync(join(project, 'src/app/theme.css'), 'utf8'), /DRAFT/);
});

test('the draft says what to settle and check, and which weights each face has', () => {
  const source = "  name: TODO, // the name\n  phoneHref: TODO,\n  // two numbers:\n  // the first is used.\n  address: { street: '' }, // as written\n  url: 'https://x.com/',";
  assert.deepEqual(draftNotes(source), ['TODO name: the name', 'TODO phoneHref', 'check: two numbers: the first is used.', 'check address: as written']);
  assert.deepEqual(draftNotes(source, { todoOnly: true }), ['TODO name: the name', 'TODO phoneHref']);
  const asked = askedWeights("const head = Lora({ weight: ['600', '700'] });\nconst body = Lato({ subsets: ['latin'], weight: '600' });");
  assert.deepEqual(asked, { head: ['600', '700'], body: ['600'] });
  const weights = { Lora: ['400', '500', '600', '700', 'variable'], Lato: ['100', '300', '400', '700', '900'] };
  assert.equal(fontSummary(weights, asked, { headingFont: 'Lora', bodyFont: 'Lato' }), 'next/font has Lora 400-700 variable; Lato 100 300 400 700 900. It asks for Lato 600, which the build fails on.');
  assert.match(themeSummary({ action: '#1f4e79', accent: '#e8a33d' }), /text-action \d+\.\d.*--site-text-on-cta-on-dark/);
});
