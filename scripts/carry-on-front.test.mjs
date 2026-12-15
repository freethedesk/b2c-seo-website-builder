/**
 * The carry-on front (workflows/carry-on-front.js), run with the runtime's globals stubbed, the make workflow inline
 * as the runtime runs it: the update, the photos where the sheets drew any, the full plan, the hand-on to make, and a
 * resume. `node --test scripts/` from the plugin's folder.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answers, run, stepOf } from './workflow-harness.mjs';

const ARGS = {
  project: '/work/example-com',
  pluginRoot: '/plugins/b2c-seo-website-builder',
  port: 4471,
  agentsAtOnce: 4,
  stepModels: 'write=sonnet',
  stepEfforts: '',
};
const carryOn = (args, answer, more) => run('carry-on-front', args, answer, more);

test('a preview carried on: the update, the photos, the full plan, then make builds and checks every page', async () => {
  const { result, calls, phases, nested, of } = await carryOn(ARGS, answers({ art: true }), { delays: { build: 20 } });
  assert.equal(result.status, 'done');
  assert.equal(result.art, true);
  assert.equal(of('art').length, 1);
  assert.deepEqual(calls.slice(0, 4).map((call) => call.step), ['update', 'photos', 'plan', 'art left']);
  assert.match(of('art left')[0].prompt, /npm run -s art -- --left, and change nothing\./);
  assert.deepEqual(phases.slice(0, 4), ['Update', 'Photos', 'Plan', 'Make']);
  assert.equal(result.estimate, 'estimate: 40 pages left, about 6M tokens');

  const update = of('update')[0];
  assert.deepEqual([update.opts.model, update.opts.effort], ['sonnet', 'low']);
  assert.match(update.prompt, /1\. node "\/plugins\/b2c-seo-website-builder\/scripts\/new-project\.mjs" --update \/work\/example-com, and fix any type error it lists\./);
  assert.match(update.prompt, /npm run -s log -- start full-build, and, unless that says the run carries on, move the preview's \*-for-fact-check\.txt hand-offs into \.handoff\/preview\//);
  assert.match(update.prompt, /npm run -s estimate -- --together 4 prints what is left/);
  assert.match(update.prompt, /npm run sheet -- --capture --except photos\.txt/);
  assert.match(update.prompt, /Copy plan\.json to plan-preview\.json, unless it is there already\./);

  for (const step of ['photos', 'plan', 'write', 'build', 'fact-check']) assert.match(of(step)[0].prompt, /The run carries on from a preview\./, step);
  assert.match(of('plan')[0].prompt, /The \.handoff files for you: \.handoff\/photos-for-plan\.txt\./);

  assert.equal(nested[0].ref, 'b2c-seo-website-builder:make');
  assert.deepEqual([nested[0].args.scope, nested[0].args.newSite, nested[0].args.art], ['carry-on', false, true]);
  assert.match(of('fact-check start')[0].prompt, /built-text -- --new --parts 25 --checked/);
  assert.match(of('fact-check')[0].prompt, /\.handoff\/preview\//);
});

test("a new site's preview: no photos where the sheets drew none, and every brief says it is a new site", async () => {
  const { result, of, nested } = await carryOn(ARGS, answers({ update: { newSite: true, sheets: false, estimate: '' } }), { delays: { build: 20 } });
  assert.equal(result.status, 'done');
  assert.equal(result.newSite, true);
  assert.equal(of('photos').length, 0);
  assert.match(of('plan')[0].prompt, /The run carries on from a preview, and is a new site\.\n/);
  assert.match(of('plan')[0].prompt, /The \.handoff files for you: none\./);
  assert.equal(nested[0].args.newSite, true);
  assert.match(of('fact-check')[0].prompt, /The run carries on from a preview, and is a new site\./);
});

test('a plan with no new pages to write: make builds and checks with no writers', async () => {
  const { result, of } = await carryOn(ARGS, answers({ batches: 0, custom: false }), { delays: { build: 20 } });
  assert.equal(result.status, 'done');
  assert.equal(of('write').length, 0);
  assert.equal(of('build').length, 1);
});

test('a plan that fails twice stops the run; a resume runs the plan again, the update as before', async () => {
  const good = answers();
  const failing = (prompt, opts, calls) => (stepOf(opts) === 'plan' && !/time 2/.test(prompt) ? { ok: false, handBack: 'check:plan fails', handoffs: [], writerBatches: 0, customComponents: false, checkPlanPasses: false } : good(prompt, opts, calls));
  const first = await carryOn(ARGS, failing);
  assert.equal(first.result.status, 'stopped');
  assert.equal(first.result.step, 'plan');
  assert.deepEqual(first.result.resumeArgs, { ...ARGS, rerun: { plan: 1 } });
  assert.deepEqual(first.result.finished, ['update', 'photos']);
  const second = await carryOn(first.result.resumeArgs, good, { delays: { build: 20 } });
  assert.equal(second.result.status, 'done');
  assert.equal(second.of('update')[0].prompt, first.of('update')[0].prompt);
  assert.match(second.of('plan')[0].prompt, /time 2/);
});

test('a fact check inside make that fails twice stops the front, naming it, with resumeArgs for the front', async () => {
  const good = answers();
  const { result } = await carryOn(ARGS, (prompt, opts, calls) => (stepOf(opts) === 'final checks' ? { ok: false, handBack: 'npm is missing', handoffs: [], pass: false, failing: '' } : good(prompt, opts, calls)), { delays: { build: 20 } });
  assert.equal(result.status, 'stopped');
  assert.equal(result.step, 'final checks');
  assert.deepEqual(result.resumeArgs, { ...ARGS, rerun: { 'final checks': 1 } });
  assert.ok(result.finished.includes('update') && result.finished.includes('build'));
});

test("without the preview's folder and the plugin's it stops before any agent", async () => {
  for (const args of [{ ...ARGS, project: 'example-com' }, { ...ARGS, pluginRoot: '${CLAUDE_PLUGIN_ROOT}' }]) {
    const { result, calls } = await carryOn(args);
    assert.equal(result.step, 'start');
    assert.equal(calls.length, 0);
  }
});
