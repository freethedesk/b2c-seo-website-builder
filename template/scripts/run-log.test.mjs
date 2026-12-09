import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { agentLines, finish, linesOfRun, mark, readRun, report, start, usageByStep, waitFor } from './run-log.mjs';

const reply = (id, time, output = 100, extra = {}) => JSON.stringify({ type: 'assistant', message: { id, model: 'm', usage: { input_tokens: 1, cache_creation_input_tokens: 10, cache_read_input_tokens: 1000, output_tokens: output } }, timestamp: time, ...extra });

test('a run records its marks; a second run is kept apart; an unfinished run of the same kind carries on', () => {
  const project = mkdtempSync(join(tmpdir(), 'run-log-'));
  writeFileSync(join(project, 'run.json'), JSON.stringify({ plugin: '0.1.0', runs: [] }));
  assert.equal(start(project, 'preview', '2026-12-08T01:00:00.000Z').number, 1);
  mark(project, 'capture', '2026-12-08T01:01:00.000Z');
  assert.equal(start(project, 'preview', '2026-12-08T01:02:00.000Z').carried, true, 'the same run, carried on');
  mark(project, 'plan', '2026-12-08T01:10:00.000Z');
  writeFileSync(join(project, 'plan.json'), JSON.stringify({ preview: true, pages: [{ path: '/' }, { path: '/a/', stub: true }] }));
  finish(project, '2026-12-08T01:30:00.000Z');
  assert.equal(mark(project, 'late', '2026-12-08T02:00:00.000Z'), null, 'a finished run takes no more marks');
  assert.equal(start(project, 'full-build', '2026-12-09T01:00:00.000Z').number, 2);
  mark(project, 'plan', '2026-12-09T01:05:00.000Z');

  const record = readRun(project);
  assert.deepEqual(record.runs.map((run) => [run.kind, run.plugin, run.steps.map((step) => step.step), run.finished ?? null]), [
    ['preview', '0.1.0', ['capture', 'plan'], '2026-12-08T01:30:00.000Z'],
    ['full-build', '0.1.0', ['plan'], null],
  ]);
  assert.deepEqual(record.runs[0].pages, { built: 1, stubs: 1, saved: 0 });
  assert.equal(mark(mkdtempSync(join(tmpdir(), 'run-log-')), 'plan'), null, 'no run.json: nothing written, no failure');
});

test("each agent's last line counts, by its run; the main session is read on from where the last mark stopped", () => {
  const project = mkdtempSync(join(tmpdir(), 'run-log-'));
  const session = join(project, 'main.jsonl');
  writeFileSync(session, `${reply('m0', '2026-12-08T00:59:00.000Z')}\n`); // before the run: not counted
  start(project, 'preview', '2026-12-08T01:00:00.000Z');
  appendFileSync(session, `${reply('m1', '2026-12-08T01:01:00.000Z')}\n${reply('m1', '2026-12-08T01:01:00.100Z')}\n`);
  const agent = (id, agent, started, ended, cacheRead, run = 1) => JSON.stringify({ run, agent, id, started, ended, replies: 1, input: 0, cacheWrite: 0, cacheRead, output: 0, model: 'm', session });
  writeFileSync(join(project, 'run-agents.jsonl'), [
    agent('p', 'plan', '2026-12-08T01:02:00.000Z', '2026-12-08T01:08:00.000Z', 4e6),
    agent('w1', 'write', '2026-12-08T01:10:00.000Z', '2026-12-08T01:20:00.000Z', 5e6),
    agent('w2', 'write', '2026-12-08T01:10:00.000Z', '2026-12-08T01:16:00.000Z', 3e6),
    agent('w2', 'write', '2026-12-08T01:10:00.000Z', '2026-12-08T01:18:00.000Z', 4e6), // stopped again: this line counts
    agent('x', 'plan', '2026-12-09T01:00:00.000Z', '2026-12-09T01:05:00.000Z', 9e6, 2),
  ].join('\n'));
  mark(project, 'write', '2026-12-08T01:09:00.000Z');
  appendFileSync(session, `${reply('m2', '2026-12-08T01:25:00.000Z', 500)}\n`);
  finish(project, '2026-12-08T01:30:00.000Z');

  const record = readRun(project);
  const [main] = record.runs[0].main;
  assert.deepEqual([main.replies, main.output, main.cacheRead], [2, 600, 2000], 'm1 once, m2 after the mark, m0 before the run left out');
  const used = usageByStep(record.runs[0], linesOfRun(record, 1, agentLines(project)));
  assert.deepEqual(used.steps, { plan: { tokens: 4e6, minutes: 6, agents: 1 }, write: { tokens: 9e6, minutes: 10, agents: 2 } });
  assert.deepEqual([used.agents, used.main, used.minutes], [13e6, 2622, 30]);
  assert.match(report(project), /run 1 \(preview\), finished: 30 min, 13M tokens \(agents 13M, main session 0\.0M\)/);
});

test('the components agent is a step of its own, and an older run still reports its foundation step', () => {
  const line = (id, agent, cacheRead) => ({ run: 1, agent, id, started: '2026-12-08T01:00:00.000Z', ended: '2026-12-08T01:05:00.000Z', replies: 1, input: 0, cacheWrite: 0, cacheRead, output: 0 });
  const run = { started: '2026-12-08T01:00:00.000Z', finished: '2026-12-08T01:30:00.000Z' };
  const now = usageByStep(run, [line('p', 'plan', 9e6), line('c', 'components', 3e6), line('x', 'general-purpose', 1e6)]).steps;
  assert.deepEqual(Object.keys(now), ['plan', 'components', 'other']);
  const older = usageByStep(run, [line('p', 'plan', 4e6), line('f', 'foundation', 12e6)]).steps;
  assert.deepEqual([older.plan.tokens, older.foundation.tokens], [4e6, 12e6]);
});

test("a resumed agent's minutes are those it worked, and the fact check's minutes beside the build are named", () => {
  const project = mkdtempSync(join(tmpdir(), 'run-log-'));
  start(project, 'preview', '2026-12-08T01:00:00.000Z');
  const line = (id, agent, started, ended, spans) => JSON.stringify({ run: 1, agent, id, started, ended, ...(spans ? { spans } : {}), replies: 1, input: 0, cacheWrite: 0, cacheRead: 1e6, output: 0 });
  writeFileSync(join(project, 'run-agents.jsonl'), [
    line('b', 'build', '2026-12-08T01:00:00.000Z', '2026-12-08T01:20:00.000Z'),
    // Started when the build's checks passed, at minute 5; waited from 13 to 22 for the build; then re-checked and fixed.
    line('f', 'fact-check', '2026-12-08T01:05:00.000Z', '2026-12-08T01:25:00.000Z', [['2026-12-08T01:05:00.000Z', '2026-12-08T01:13:00.000Z'], ['2026-12-08T01:22:00.000Z', '2026-12-08T01:25:00.000Z']]),
  ].join('\n'));
  finish(project, '2026-12-08T01:30:00.000Z');
  const record = readRun(project);
  const used = usageByStep(record.runs[0], linesOfRun(record, 1, agentLines(project)));
  assert.deepEqual(used.steps['fact-check'], { tokens: 1e6, minutes: 11, agents: 1, beside: 8 });
  assert.equal(used.steps.build.beside, undefined);
  assert.match(report(project), /build 1\.0M, 20 min; fact-check 1\.0M, 11 min \(8 min beside the build\)/);
});

test('waiting for a mark another agent makes: it ends once that mark is the latest, and at once with no run', async () => {
  const project = mkdtempSync(join(tmpdir(), 'run-log-'));
  assert.equal(await waitFor(project, 'look', 10), null, 'no run under way');
  start(project, 'preview', '2026-12-08T01:00:00.000Z');
  mark(project, 'look', '2026-12-08T01:01:00.000Z'); // an earlier build's
  mark(project, 'build', '2026-12-08T01:02:00.000Z');
  const waiting = waitFor(project, 'look', 10);
  let done = null;
  waiting.then((marked) => (done = marked));
  await new Promise((wait) => setTimeout(wait, 50));
  assert.equal(done, null, 'the look before the build does not count');
  mark(project, 'look', '2026-12-08T01:09:00.000Z');
  assert.deepEqual(await waiting, { step: 'look', at: '2026-12-08T01:09:00.000Z' });
});
