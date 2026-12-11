/**
 * What every workflow of the plugin keeps to: a pure meta literal, phases that match it, nothing a workflow can't run,
 * and one shared block, the same in each. `node --test scripts/` from the plugin's folder.
 */
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { sourceOf } from './workflow-harness.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const names = readdirSync(join(root, 'workflows'))
  .filter((file) => file.endsWith('.js'))
  .map((file) => file.slice(0, -3));

test('the workflows are make and its two fronts', () => {
  assert.deepEqual(names.sort(), ['carry-on-front', 'make', 'redesign-front']);
});

for (const name of names) {
  test(`${name}: a pure meta literal, its phases the ones it starts, and nothing a workflow can't run`, () => {
    const source = sourceOf(name);
    assert.match(source, new RegExp(`^export const meta = \\{\\n {2}name: '${name}',`));
    const meta = source.slice(source.indexOf('{'), source.indexOf('\n}\n') + 2);
    assert.doesNotMatch(meta, /\$\{|\.\.\.|\w\(/, 'meta holds only literals');
    const titles = [...meta.matchAll(/title: '([^']+)'/g)].map((match) => match[1]);
    const started = [...source.matchAll(/^\s*phase\('([^']+)'\)/gm)].map((match) => match[1]);
    assert.deepEqual(started, titles);
    assert.doesNotMatch(source, /\bimport\b|\brequire\(|Date\.now|Math\.random|new Date\(\)/);
  });
}

test('the shared block is the same in every workflow', () => {
  const block = (name) => {
    const source = sourceOf(name);
    const from = source.indexOf('// ---- shared:');
    const to = source.indexOf('// ---- end of shared ----');
    assert.ok(from !== -1 && to > from, `${name} has the shared block`);
    return source.slice(from, to);
  };
  for (const name of names) assert.equal(block(name), block('make'), name);
});

test('only the fronts start another workflow, and only make', () => {
  for (const name of names) {
    const started = [...sourceOf(name).matchAll(/\bworkflow\(`?([^,`)]+)`?/g)].map((match) => match[1]);
    assert.deepEqual(started, name === 'make' ? [] : ['${PLUGIN}:make'], name);
  }
});
