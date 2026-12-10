import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { applyFindings, locate } from './apply-findings.mjs';

const script = fileURLToPath(new URL('./apply-findings.mjs', import.meta.url));

/** A project with two pages, business.ts and the findings given. */
function project(findings, parts = {}) {
  const root = mkdtempSync(join(tmpdir(), 'apply-'));
  const put = (file, text) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  put('src/content/pages/home.md', '---\nlead: "Plumbers in Perth since 1990, the best in the state."\n---\n\nWe guarantee every job. Call us any time.\n\nWe fix leaks. We fix leaks.\n');
  put('src/content/services/gas.md', '---\nh1: Gas fitting\n---\n\nLicensed gasfitters, on call\n24 hours a day, every day.\n');
  put('src/content/business.ts', "export const business = { name: 'Example Plumbing' };\n");
  put('src/lib/site.ts', 'export const x = 1;\n');
  put('fact-check.json', JSON.stringify({ findings }, null, 2));
  for (const [k, list] of Object.entries(parts)) put(`fact-check-${k}.json`, JSON.stringify({ findings: list }, null, 2));
  return root;
}
const read = (root, file) => readFileSync(join(root, file), 'utf8');
const finding = (page, edits, more = {}) => ({ verdict: 'overstated', page, site: 'words', edits, ...more });

test('each edit is made where its words occur once, a cut leaves tidy text, and each made is marked', () => {
  const root = project([
    finding('/', [{ file: 'src/content/pages/home.md', old: ', the best in the state', new: '' }]),
    finding('/', [{ file: 'src/content/pages/home.md', old: 'We guarantee every job.', new: '' }, { file: 'src/content/pages/home.md', old: 'Call us any time.', new: 'Call us in business hours.' }]),
  ]);
  const result = applyFindings(root);
  assert.equal(result.made, 3);
  assert.deepEqual(result.missed, []);
  assert.deepEqual(result.changed, ['src/content/pages/home.md']);
  assert.equal(read(root, 'src/content/pages/home.md'), '---\nlead: "Plumbers in Perth since 1990."\n---\n\nCall us in business hours.\n\nWe fix leaks. We fix leaks.\n');
  const marked = JSON.parse(read(root, 'fact-check.json')).findings.flatMap((entry) => entry.edits);
  assert.ok(marked.every((edit) => edit.applied === true));
  // A rerun makes nothing again.
  const again = applyFindings(root);
  assert.equal(again.made, 0);
  assert.equal(again.already, 3);
  assert.deepEqual(again.changed, []);
});

test('words that run across a line break are found; words found twice or nowhere are listed and left', () => {
  const root = project([
    finding('/gas/', [{ file: 'src/content/services/gas.md', old: 'on call 24 hours a day, every day', new: 'on call' }]),
    finding('/', [{ file: 'src/content/pages/home.md', old: 'We fix leaks.', new: 'We fix all leaks.' }]),
    finding('/', [{ file: 'src/content/pages/home.md', old: 'We stop floods.', new: '' }]),
  ]);
  const result = applyFindings(root);
  assert.equal(result.made, 1);
  assert.equal(read(root, 'src/content/services/gas.md'), '---\nh1: Gas fitting\n---\n\nLicensed gasfitters, on call.\n');
  assert.equal(result.missed.length, 2);
  assert.match(result.missed[0], /finding 2 \(\/\) edit 1: .*"We fix leaks\." 2 times: give more of the words around it/);
  assert.match(result.missed[1], /finding 3 .*"We stop floods\." nowhere/);
  assert.match(read(root, 'src/content/pages/home.md'), /We fix leaks\. We fix leaks\./);
  assert.equal(JSON.parse(read(root, 'fact-check.json')).findings[1].edits[0].applied, undefined);
});

test('only the content changes, and a finding with words for a fix waits for its agent', () => {
  const root = project([
    finding('/', [{ file: 'src/lib/site.ts', old: 'x = 1', new: 'x = 2' }]),
    finding('/', [{ file: 'src/content/../lib/site.ts', old: 'x = 1', new: 'x = 2' }]),
    finding('/contact/', undefined, { verdict: 'lost', fix: 'Put the Saturday hours back on the contact page' }),
    finding('/', undefined, { verdict: 'rule', fix: 'none: the claim is in the library footer' }),
    finding('/', [{ file: 'src/content/business.ts', old: "'Example Plumbing'", new: "'Example Plumbing Co'" }]),
  ]);
  const result = applyFindings(root);
  assert.equal(read(root, 'src/lib/site.ts'), 'export const x = 1;\n');
  assert.equal(result.missed.filter((line) => /is not in src\/content\//.test(line)).length, 2);
  assert.deepEqual(result.byHand, ['fact-check.json finding 3 (/contact/) lost: Put the Saturday hours back on the contact page']);
  assert.equal(read(root, 'src/content/business.ts'), "export const business = { name: 'Example Plumbing Co' };\n");
});

test("each part's findings are made too, or one part's alone", () => {
  const root = project([], {
    1: [finding('/', [{ file: 'src/content/pages/home.md', old: 'since 1990', new: 'since 1991' }])],
    2: [finding('/gas/', [{ file: 'src/content/services/gas.md', old: 'Licensed gasfitters', new: 'Gasfitters' }])],
  });
  const one = applyFindings(root, { part: '2' });
  assert.deepEqual(one.files.map((file) => file.name), ['fact-check-2.json']);
  assert.match(read(root, 'src/content/services/gas.md'), /^Gasfitters, on call$/m);
  assert.match(read(root, 'src/content/pages/home.md'), /since 1990/);
  const all = applyFindings(root);
  assert.deepEqual(all.files.map((file) => file.name), ['fact-check-1.json', 'fact-check-2.json', 'fact-check.json']);
  assert.equal(all.made, 1);
  assert.equal(all.already, 1);
  assert.match(read(root, 'src/content/pages/home.md'), /since 1991/);
});

test('locate counts the words as written first, then with any run of space for a space', () => {
  assert.deepEqual(locate('a b\n  c', 'b c'), { at: 2, length: 5, count: 1 });
  assert.deepEqual(locate('a.b a.b', 'a.b'), { at: 0, length: 3, count: 2 });
  assert.equal(locate('axb', 'a.b').count, 0, 'its words are matched as text, not a pattern');
});

test('npm run apply-findings -- --help says what an edit is', () => {
  const run = spawnSync(process.execPath, [script, '--help'], { encoding: 'utf8' });
  assert.equal(run.status, 0);
  assert.match(run.stdout, /"edits": \[\{ "file": "src\/content\/\.\.\.", "old"/);
});
