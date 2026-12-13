/**
 * The make workflow (workflows/make.js), run with the runtime's globals stubbed: what it starts for each scope, the
 * fact check beside the look, the retries, and a resume. `node --test scripts/` from the plugin's folder.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answers, run, stepOf } from './workflow-harness.mjs';

const ARGS = {
  project: '/work/example-com',
  scope: 'preview',
  newSite: false,
  writerBatches: 2,
  customComponents: true,
  handoffs: ['.handoff/photos-for-plan.txt', '.handoff/plan-for-writers.txt', '.handoff/plan-for-build.txt'],
  port: 4471,
  agentsAtOnce: 5,
  stepModels: 'write=sonnet, plan=opus, fact-check=opus',
  stepEfforts: 'build=high',
};
const FULL = { ...ARGS, scope: 'full' };
const make = (args, answer, more) => run('make', args, answer, more);

test('a preview: the components and the writers, then the build; no fact check', async () => {
  const { result, calls, phases, of } = await make(ARGS);
  assert.equal(result.status, 'done');
  assert.deepEqual(calls.map((call) => call.step), ['components', 'write', 'write', 'build']);
  assert.deepEqual(phases, ['Write', 'Build']);
  assert.match(result.factCheck, /^none: a preview/);
  assert.deepEqual(result.steps.map((step) => step.step), ['components', 'write 1', 'write 2', 'build']);

  for (const call of calls) {
    assert.equal(call.opts.agentType, `b2c-seo-website-builder:${call.step}`);
    assert.match(call.prompt, /^The project folder: \/work\/example-com\. Run every command from it\.\nYour step: [\w ]+\. The run is a preview\./);
    assert.match(call.prompt, new RegExp(`Start by marking your step: npm run -s log -- ${call.step}\\n`));
    assert.match(call.prompt, /to \.handoff\/problems\.md in the project folder, under a line "## [\w ]+"\. Append to it \(>>\), never rewrite it/);
  }
  // The plan's hand-offs come in as args; each step gets the paths of its own.
  for (const call of of('write')) assert.match(call.prompt, /The \.handoff files for you: \.handoff\/plan-for-writers\.txt\./);
  assert.match(of('build')[0].prompt, /The \.handoff files for you: \.handoff\/plan-for-build\.txt, \.handoff\/components-for-build\.txt, \.handoff\/write-1-for-build\.txt, \.handoff\/write-2-for-build\.txt\.\nYour port: 4471\./);
  assert.deepEqual([of('write')[0].opts.model, of('build')[0].opts.effort], ['sonnet', 'high']);
  assert.ok(!('model' in of('components')[0].opts));
});

test('a new site: each brief says so', async () => {
  const preview = await make({ ...ARGS, newSite: true });
  assert.match(preview.of('build')[0].prompt, /The run is a new site, and a preview\./);
  const full = await make({ ...FULL, newSite: 'true' });
  assert.match(full.of('fact-check')[0].prompt, /The run is a new site, and a full build\./);
});

test('a full build: the fact check starts beside the look, the run makes its edits, then the checks once more', async () => {
  const { result, calls, phases, of } = await make(FULL, answers(), { delays: { build: 20 } });
  assert.equal(result.status, 'done');
  assert.deepEqual(phases, ['Write', 'Build', 'Fact check']);
  assert.deepEqual(calls.map((call) => call.step), ['components', 'write', 'write', 'wait for the look', 'build', 'fact-check start', 'fact-check', 'apply findings', 'final checks']);

  const [wait] = of('wait for the look');
  assert.match(wait.prompt, /npm run -s log -- wait look build-ended --most 9/);
  assert.deepEqual([wait.opts.model, wait.opts.effort], ['sonnet', 'low']);
  assert.match(of('fact-check start')[0].prompt, /npm run -s log -- fact-check, then npm run built-text -- --parts 25 --checked\./);

  const [check] = of('fact-check');
  assert.match(check.prompt, /Your step: fact-check\. The run is a full build\./);
  assert.match(check.prompt, /The build is still looking\.\nThe \.handoff files for you: \.handoff\/components-for-fact-check\.txt, \.handoff\/write-1-for-fact-check\.txt, \.handoff\/write-2-for-fact-check\.txt\./);
  assert.doesNotMatch(check.prompt, /your part is|\.handoff\/preview/);
  assert.equal(check.opts.model, 'opus');

  assert.match(of('apply findings')[0].prompt, /npm run built-text -- --changed, then npm run apply-findings\./);
  const final = of('final checks')[0].prompt;
  assert.match(final, /npm run check, then npm run check:look -- --port 4471, then npm run built-text -- --checked\. Change nothing\./);
  assert.doesNotMatch(final, /--merge/);
  assert.deepEqual(result.factCheck, { parts: 1, beside: true, resumed: [], claimsPass: true, checksPass: true, failing: '' });
});

test('in parts: one fact check a part; a part with something left is resumed with what was printed; the parts merged', async () => {
  const resume = [{ part: 2, printed: 'built-text: 2 pages changed since the last check (--changed)\n  not made: /about/ "since 1990"' }];
  const { result, of } = await make(FULL, answers({ parts: 3, resume }), { delays: { build: 20 } });
  assert.equal(result.status, 'done');
  assert.deepEqual(of('fact-check').map((call) => call.opts.label), ['fact-check 1', 'fact-check 2', 'fact-check 3', 'fact-check 2, resumed']);
  assert.match(of('fact-check')[1].prompt, /Your step: fact-check 2\. .*\n[\s\S]*The run is in parts: your part is 2 of 3\.\nThe build is still looking\./);
  const again = of('fact-check')[3].prompt;
  assert.match(again, /The run is in parts: your part is 2 of 3\.\nYou checked this site beside the build/);
  assert.match(again, /not made: \/about\/ "since 1990"/);
  assert.doesNotMatch(again, /The build is still looking/);
  assert.match(of('final checks')[0].prompt, /npm run check:claims -- --merge\.\nThen npm run check/);
  assert.deepEqual(result.factCheck.resumed, [2]);
  assert.equal(result.factCheck.parts, 3);
});

test('art the plan marks: the art agent beside the components and the writers; its hand-off goes to the build', async () => {
  const { result, calls, of } = await make({ ...ARGS, art: true });
  assert.equal(result.status, 'done');
  assert.equal(result.art, true);
  assert.deepEqual(calls.map((call) => call.step), ['components', 'art', 'write', 'write', 'build']);
  assert.match(of('art')[0].prompt, /Your step: art\. The run is a preview\.[\s\S]*npm run -s log -- art\n/);
  assert.match(of('build')[0].prompt, /\.handoff\/components-for-build\.txt, \.handoff\/art-for-build\.txt, \.handoff\/write-1-for-build\.txt/);
  const none = await make({ ...ARGS, art: 'false' });
  assert.equal(none.of('art').length, 0);
});

test('carrying on from a preview: only the new pages read again, every page checked, the preview\'s hand-offs too', async () => {
  const { result, of } = await make({ ...ARGS, scope: 'carry-on' });
  assert.equal(result.status, 'done');
  assert.match(of('build')[0].prompt, /The run carries on from a preview\./);
  assert.match(of('fact-check start')[0].prompt, /npm run built-text -- --new --parts 25 --checked\./);
  assert.match(of('fact-check')[0].prompt, /And the preview's: every \*-for-fact-check\.txt file in \.handoff\/preview\/\./);
  const scratch = await make({ ...ARGS, scope: 'carry-on', newSite: true, writerBatches: 0, customComponents: false });
  assert.equal(scratch.result.status, 'done');
  assert.equal(scratch.of('write').length, 0);
  assert.match(scratch.of('build')[0].prompt, /The run carries on from a preview, and is a new site\./);
});

test('a build that hands back before its look is seen: the wait is ended, and the fact check runs after it, making its own edits', async () => {
  // The wait sees a mark only once the run ends it.
  const waited = (calls) =>
    new Promise((resolve) => {
      const seen = setInterval(() => {
        if (calls.some((call) => call.step === 'end the wait')) {
          clearInterval(seen);
          resolve('build-ended');
        }
      }, 1);
    });
  const { result, calls, of, logs } = await make(FULL, answers({ waited }));
  assert.equal(result.status, 'done');
  assert.deepEqual(calls.slice(3).map((call) => call.step), ['wait for the look', 'build', 'end the wait', 'fact-check start', 'fact-check', 'final checks']);
  assert.match(of('end the wait')[0].prompt, /npm run -s log -- build-ended\./);
  assert.doesNotMatch(of('fact-check')[0].prompt, /still looking/);
  assert.equal(of('apply findings').length, 0);
  assert.equal(result.factCheck.beside, false);
  assert.ok(logs.some((line) => /the build ended before its look was seen/.test(line)));
});

test('a build that fails twice ends the wait and stops the run; a resume runs only the build again', async () => {
  const waited = (calls) =>
    new Promise((resolve) => {
      const seen = setInterval(() => {
        if (calls.some((call) => call.step === 'end the wait')) {
          clearInterval(seen);
          resolve('build-ended');
        }
      }, 1);
    });
  const good = answers({ waited });
  const failing = (prompt, opts, calls) => (stepOf(opts) === 'build' && !/time 2/.test(prompt) ? { ok: false, handBack: 'next build fails: a type error', handoffs: [], checksPass: false } : good(prompt, opts, calls));
  const first = await make(FULL, failing);
  assert.equal(first.result.status, 'stopped');
  assert.equal(first.result.step, 'build');
  assert.equal(first.of('build').length, 2);
  assert.equal(first.of('fact-check').length, 0);
  assert.equal(first.of('end the wait').length, 1);
  assert.deepEqual(first.result.resumeArgs, { ...FULL, rerun: { build: 1 } });
  assert.deepEqual(first.result.finished, ['components', 'write 1', 'write 2']);

  const second = await make(first.result.resumeArgs, answers(), { delays: { build: 20 } });
  assert.equal(second.result.status, 'done');
  for (const step of ['components', 'write', 'wait for the look']) assert.equal(second.of(step)[0].prompt, first.of(step)[0].prompt, step);
  assert.match(second.of('build')[0].prompt, /The run stopped at this step before and runs it again \(time 2\)/);
});

test('a fact-check part that fails twice stops the run, naming it; the resume briefs it anew', async () => {
  const good = answers({ parts: 2 });
  const failing = (prompt, opts, calls) => (stepOf(opts) === 'fact-check' && /part is 2/.test(prompt) && !/time 2/.test(prompt) ? null : good(prompt, opts, calls));
  const first = await make(FULL, failing, { delays: { build: 20 } });
  assert.equal(first.result.status, 'stopped');
  assert.equal(first.result.step, 'fact-check 2');
  assert.match(first.result.why, /its agent stopped without a result/);
  assert.deepEqual(first.result.resumeArgs.rerun, { 'fact-check 2': 1 });
  const second = await make(first.result.resumeArgs, good, { delays: { build: 20 } });
  assert.equal(second.result.status, 'done');
  assert.equal(second.of('fact-check')[0].prompt, first.of('fact-check')[0].prompt);
  assert.match(second.of('fact-check')[1].prompt, /time 2/);
});

test('a build reporting a failing check: a script agent runs them; failing still, the build fails', async () => {
  const passing = await make(ARGS, answers({ checksPass: false }));
  assert.equal(passing.result.status, 'done');
  assert.match(passing.of('checks')[0].prompt, /npm run check, then npm run check:look -- --port 4471/);
  const failing = await make(ARGS, answers({ checksPass: false, checks: { ok: true, pass: false, failing: 'check:links: /about/ links /team/' } }));
  assert.equal(failing.result.status, 'stopped');
  assert.match(failing.result.why, /its checks fail: check:links/);
});

test('a writer whose agent dies twice stops the run after the other writers finish', async () => {
  const good = answers({ batches: 3 });
  const { result, of } = await make({ ...ARGS, writerBatches: 3 }, (prompt, opts, calls) => {
    if (stepOf(opts) === 'write' && /Your batch: 2/.test(prompt)) throw new Error('terminal API error');
    return good(prompt, opts, calls);
  });
  assert.equal(result.step, 'write 2');
  assert.match(result.why, /^write 2: its agent failed: terminal API error/);
  assert.equal(of('write').length, 4);
  assert.equal(of('build').length, 0);
});

test('no more agents at once than the setting allows; the wait for the look is the one agent outside it', async () => {
  const two = await make({ ...ARGS, agentsAtOnce: 2, writerBatches: 5 }, answers(), { delay: 5 });
  assert.equal(two.most, 2);
  const full = await make({ ...FULL, agentsAtOnce: 2, writerBatches: 5 }, answers({ parts: 3 }), { delay: 5, delays: { build: 40 } });
  assert.equal(full.result.status, 'done');
  assert.ok(full.most <= 3);
  const many = await make({ ...ARGS, agentsAtOnce: 40, writerBatches: 14, customComponents: false }, answers(), { delay: 5 });
  assert.equal(many.most, 10);
  assert.ok(many.logs.some((line) => /at most 10 at once/.test(line)));
});

test('settings it cannot use are logged and left out, unless the front has logged them already', async () => {
  const { of, logs } = await make({ ...ARGS, stepModels: 'write=sonnet, writer=opus, legal=opus', stepEfforts: 'build=extreme' });
  assert.equal(of('write')[0].opts.model, 'sonnet');
  assert.ok(!('effort' in of('build')[0].opts));
  assert.deepEqual(logs.filter((line) => line.startsWith('setting')), ['setting writer=opus is not one the plugin uses: left out', 'setting build=extreme is not one the plugin uses: left out']);
  const quiet = await make({ ...ARGS, stepModels: { write: 'sonnet' }, stepEfforts: 'build=extreme', quiet: true });
  assert.equal(quiet.of('write')[0].opts.model, 'sonnet');
  assert.equal(quiet.logs.filter((line) => line.startsWith('setting')).length, 0);
});

test('without a project folder, a scope and the writer batches it stops before any agent', async () => {
  for (const args of [{ ...ARGS, project: 'example-com' }, { ...ARGS, scope: 'everything' }, { ...ARGS, writerBatches: '${user_config.x}' }]) {
    const { result, calls } = await make(args);
    assert.equal(result.status, 'stopped');
    assert.equal(result.step, 'start');
    assert.equal(calls.length, 0);
  }
});
