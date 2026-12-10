import assert from 'node:assert/strict';
import { test } from 'node:test';

import { STEPS, checkAll } from './check-all.mjs';

const runner = (failing) => {
  const ran = [];
  return { ran, run: (step) => (ran.push(step), failing.includes(step) ? 1 : 0) };
};

test('every step runs after one fails, and each failure is named at the end', () => {
  const { ran, run } = runner(['lint', 'check:links']);
  const said = [];
  const { failed, skipped } = checkAll(run, (line) => said.push(line));
  assert.deepEqual(ran, STEPS);
  assert.deepEqual([failed, skipped], [['lint', 'check:links'], []]);
  assert.ok(said.includes('check: FAIL lint (exit 1)'));
  assert.equal(said.at(-1), 'check: 2 of 6 failed: lint, check:links');
});

test('a failed build skips the checks that read it, and says so', () => {
  const { ran, run } = runner(['build']);
  const said = [];
  const { failed, skipped } = checkAll(run, (line) => said.push(line));
  assert.deepEqual(ran, ['lint', 'typecheck', 'check:text-scale', 'build']);
  assert.deepEqual([failed, skipped], [['build'], ['check:links', 'check:photos']]);
  assert.equal(said.at(-1), 'check: 1 of 6 failed: build; skipped: check:links, check:photos');
});

test('all passing says so', () => {
  const said = [];
  assert.deepEqual(checkAll(runner([]).run, (line) => said.push(line)).failed, []);
  assert.equal(said.at(-1), 'check: all 6 passed');
});
