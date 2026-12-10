import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { lookUp, readDocs, typeOf } from './docs.mjs';

const script = fileURLToPath(new URL('./docs.mjs', import.meta.url));

function folder() {
  const root = mkdtempSync(join(tmpdir(), 'docs-'));
  mkdirSync(join(root, 'docs'));
  mkdirSync(join(root, 'lib'));
  writeFileSync(join(root, 'docs/components.md'), [
    '# Components', '', 'How the site is built.', '',
    '## Rules', '', 'Library first.', '',
    '## The shared parts', '', 'What the files hold.', '',
    '### The footer', '', 'Top to bottom.', '',
    '```', '# Not a heading', '```', '',
    '### The related block', '', 'Four cards.', '',
    '## Checks', '', 'Run them.',
  ].join('\n'));
  writeFileSync(join(root, 'docs/capture.md'), '# Capture\n\nSaves the site.\n\n## Rules\n\nWord for word.\n');
  writeFileSync(join(root, 'lib/settings.ts'), [
    "import { z } from 'zod';", '',
    '/** The site-wide settings, in data.ts. */',
    'export interface SiteSettings {', '  /** The menu. */', '  nav: string[];', '  footer: { blurb: string };', '}', '',
    "export type Band = 'page' | 'muted';", '',
    'function helper() {}',
  ].join('\n'));
  return { docs: readDocs(join(root, 'docs')), folders: [join(root, 'lib')] };
}

test('a heading prints its section with its sub-sections, and stops at the next of its level', () => {
  const { out, failed } = lookUp(['the shared parts'], folder());
  assert.equal(failed, false);
  assert.match(out, /^==== docs\/components\.md ====\n\n## The shared parts\n\nWhat the files hold\.[\s\S]*### The footer[\s\S]*# Not a heading[\s\S]*Four cards\.$/);
  assert.doesNotMatch(out, /Run them/);
  assert.match(lookUp(['### The footer'], folder()).out, /### The footer\n\nTop to bottom\.\n\n```\n# Not a heading\n```$/, 'a heading in a code block is not one');
});

test('a start of a heading finds it; a name several start lists them; a doc name gives its outline', () => {
  assert.match(lookUp(['related'], folder()).out, /### The related block\n\nFour cards\./);
  const several = lookUp(['the'], folder());
  assert.equal(several.failed, true);
  assert.match(several.out, /name one:\n {2}components: The shared parts\n {2}components: The footer\n {2}components: The related block/);
  const outline = lookUp(['components'], folder()).out;
  assert.match(outline, /How the site is built\.\n\nIts headings[^\n]*\n- Rules\n- The shared parts\n {2}- The footer\n {2}- The related block\n- Checks$/);
  assert.doesNotMatch(outline, /Library first/);
});

test('a heading several docs have prints from each, unless a doc is named', () => {
  const both = lookUp(['Rules'], folder()).out;
  assert.match(both, /docs\/capture\.md[\s\S]*Word for word[\s\S]*docs\/components\.md[\s\S]*Library first/);
  const one = lookUp(['components: rules'], folder()).out;
  assert.match(one, /Library first/);
  assert.doesNotMatch(one, /Word for word/);
});

test("a library type prints as declared, with its comment; a name nothing matches fails", () => {
  const { folders } = folder();
  assert.equal(typeOf('SiteSettings', folders).text, ['/** The site-wide settings, in data.ts. */', 'export interface SiteSettings {', '  /** The menu. */', '  nav: string[];', '  footer: { blurb: string };', '}'].join('\n'));
  assert.equal(typeOf('Band', folders).text, "export type Band = 'page' | 'muted';");
  assert.equal(typeOf('helper', folders), null);
  const missing = lookUp(['Nothing here'], folder());
  assert.equal(missing.failed, true);
  assert.match(missing.out, /no heading or type "Nothing here"/);
});

test('npm run docs -- --help says what it prints; with no name, every heading', () => {
  const help = spawnSync(process.execPath, [script, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /<doc>: <heading>/);
  assert.match(help.stdout, /SiteSettings/);
  const all = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(all.status, 0);
  assert.match(all.stdout, /==== components ====\n- Rules/);
});
