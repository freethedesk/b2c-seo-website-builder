/**
 * The redesign front (workflows/redesign-front.js), run with the runtime's globals stubbed, the make workflow inline
 * as the runtime runs it: each scope's capture and plan, the hand-on to make, and a resume through it.
 * `node --test scripts/` from the plugin's folder.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answers, run, stepOf } from './workflow-harness.mjs';

const ARGS = {
  project: '/work/example-com',
  address: 'https://www.example.com',
  scope: 'preview',
  port: 4471,
  agentsAtOnce: 5,
  stepModels: 'write=sonnet, plan=opus, fact-check=opus',
  stepEfforts: 'plan=high',
  previewPages: 8,
};
const FULL = { ...ARGS, scope: 'full' };
const front = (args, answer, more) => run('redesign-front', args, answer, more);

test('a preview: capture, photos and reviews, plan, then make builds the main pages', async () => {
  const { result, calls, phases, nested, of } = await front(ARGS);
  assert.equal(result.status, 'done');
  assert.deepEqual(calls.map((call) => call.step), ['capture', 'photos', 'reviews', 'plan', 'art left', 'components', 'write', 'write', 'build']);
  assert.deepEqual(phases, ['Capture', 'Photos and reviews', 'Plan', 'Make', 'make: Write', 'make: Build']);
  assert.deepEqual(result.steps.map((step) => step.step), ['capture', 'photos', 'reviews', 'plan', 'art left', 'components', 'write 1', 'write 2', 'build']);
  assert.match(result.factCheck, /^none/);

  const [capture] = of('capture');
  assert.deepEqual([capture.opts.model, capture.opts.effort, capture.opts.agentType], ['sonnet', 'low', undefined]);
  assert.match(capture.prompt, /npm run capture -- https:\/\/www\.example\.com, then npm run capture -- status\. Groups stay as the capture leaves them\./);
  assert.match(capture.prompt, /npm run sheet -- --capture --placed/);
  assert.match(capture.prompt, /under a line "## capture"/);

  const plan = of('plan')[0];
  assert.match(plan.prompt, /Your step: plan\. The run is a preview\./);
  assert.match(plan.prompt, /The industry: plumbing\.\nThe logo: capture\/images\/logo\.png\.\nThe preview page cap: 8\.\nThe \.handoff files for you: \.handoff\/photos-for-plan\.txt, \.handoff\/reviews-for-plan\.txt\./);
  assert.deepEqual([plan.opts.model, plan.opts.effort], ['opus', 'high']);

  // Make, by name, with the plan's figures and every hand-off so far; the settings as read, logged once.
  assert.equal(nested.length, 1);
  assert.equal(nested[0].ref, 'b2c-seo-website-builder:make');
  const made = nested[0].args;
  assert.deepEqual(
    { scope: made.scope, newSite: made.newSite, writerBatches: made.writerBatches, customComponents: made.customComponents, art: made.art, port: made.port, quiet: made.quiet },
    { scope: 'preview', newSite: false, writerBatches: 2, customComponents: true, art: false, port: 4471, quiet: true },
  );
  assert.deepEqual(made.handoffs, ['.handoff/photos-for-plan.txt', '.handoff/reviews-for-plan.txt', '.handoff/plan-for-writers.txt', '.handoff/plan-for-build.txt']);
  assert.deepEqual(made.stepModels, { write: 'sonnet', plan: 'opus', 'fact-check': 'opus' });
  assert.match(of('write')[0].prompt, /The run is a preview\.[\s\S]*The \.handoff files for you: \.handoff\/plan-for-writers\.txt\./);
  assert.equal(of('write')[0].opts.model, 'sonnet');
});

test('a full build: every group saved, every page planned, then make builds and fact-checks them', async () => {
  const { result, of, nested } = await front(FULL, answers(), { delays: { build: 20 } });
  assert.equal(result.status, 'done');
  const capture = of('capture')[0].prompt;
  assert.match(capture, /a redesign of https:\/\/www\.example\.com/);
  assert.match(capture, /npm run capture -- map https:\/\/www\.example\.com\. If it found almost nothing/);
  assert.match(capture, /Every group is rebuilt: npm run capture -- download, with --all a,b naming every group where there are any\. Then npm run capture -- status\./);
  assert.match(capture, /npm run sheet -- --capture\. A shop's/);
  assert.doesNotMatch(capture, /--placed/);
  assert.match(of('plan')[0].prompt, /The run is a full build\./);
  assert.doesNotMatch(of('plan')[0].prompt, /preview page cap/);
  assert.equal(nested[0].args.scope, 'full');
  assert.equal(of('fact-check').length, 1);
  assert.match(of('fact-check')[0].prompt, /The run is a full build\./);
  assert.equal(result.factCheck.beside, true);
});

test('a plan reporting check:plan failing: a script agent runs it, with the preview cap; failing still, the plan runs again', async () => {
  const passing = await front(ARGS, answers({ plan: { checkPlanPasses: false } }));
  assert.equal(passing.result.status, 'done');
  assert.match(passing.of('check:plan')[0].prompt, /run npm run check:plan -- --preview-pages 8,/);
  const full = await front(FULL, answers({ plan: { checkPlanPasses: false } }), { delays: { build: 20 } });
  assert.match(full.of('check:plan')[0].prompt, /run npm run check:plan, from/);
  const failing = await front(ARGS, answers({ plan: { checkPlanPasses: false }, checks: { ok: true, pass: false, failing: 'a page is lost: /team/' } }));
  assert.equal(failing.result.status, 'stopped');
  assert.equal(failing.result.step, 'plan');
  assert.match(failing.result.why, /check:plan fails: a page is lost/);
  assert.equal(failing.of('plan').length, 2);
  assert.equal(failing.nested.length, 0);
});

test('a step inside make that fails twice stops the front, and a resume of the front runs only that step again', async () => {
  const good = answers();
  const failing = (prompt, opts, calls) => (stepOf(opts) === 'build' && !/time 2/.test(prompt) ? { ok: false, handBack: 'next build fails', handoffs: [], checksPass: false } : good(prompt, opts, calls));
  const first = await front(ARGS, failing);
  assert.equal(first.result.status, 'stopped');
  assert.equal(first.result.step, 'build');
  assert.match(first.result.resume, /start this workflow again with resumeFromRunId/);
  assert.deepEqual(first.result.resumeArgs, { ...ARGS, rerun: { build: 1 } });
  assert.deepEqual(first.result.finished, ['capture', 'photos', 'reviews', 'plan', 'art left', 'components', 'write 1', 'write 2']);

  // Every step before the build briefed as before (so the runtime returns its saved result), the build anew.
  const second = await front(first.result.resumeArgs);
  assert.equal(second.result.status, 'done');
  for (const step of ['capture', 'photos', 'reviews', 'plan', 'art left', 'components', 'write']) assert.equal(second.of(step)[0].prompt, first.of(step)[0].prompt, step);
  assert.deepEqual(second.nested[0].args.rerun, { build: 1 });
  assert.match(second.of('build')[0].prompt, /time 2/);
});

test("the art step runs from plan.json's count of art not drawn yet, never the plan agent's word", async () => {
  const left = (printed, plan = {}) => {
    const good = answers({ plan });
    return (prompt, opts, calls) => (stepOf(opts) === 'art left' ? { ok: true, handBack: 'counted', handoffs: [], printed } : good(prompt, opts, calls));
  };
  // The plan agent says no art, but plan.json has two entries not drawn: the art step runs.
  const drawn = await front(ARGS, left('art left: 2\nart/van.svg\nart/switchboard.svg', { art: false }));
  assert.equal(drawn.result.status, 'done');
  assert.equal(drawn.nested[0].args.art, true);
  assert.equal(drawn.of('art').length, 1);
  const [count] = drawn.of('art left');
  assert.deepEqual([count.opts.model, count.opts.effort, count.opts.phase], ['sonnet', 'low', 'Plan']);
  assert.match(count.prompt, /npm run -s art -- --left, and change nothing\./);
  // The plan agent says art, but every file is there: no art step.
  const none = await front(ARGS, left('art left: 0', { art: true }));
  assert.equal(none.nested[0].args.art, false);
  assert.equal(none.of('art').length, 0);
  // No count back, twice: the art step runs, and the log says why.
  const lost = await front(ARGS, left('I could not run it'));
  assert.equal(lost.of('art left').length, 2);
  assert.equal(lost.nested[0].args.art, true);
  assert.ok(lost.logs.some((line) => /the art left could not be counted .*: the art step runs/.test(line)));
});

test('a front step that fails twice stops before make; the resume names it', async () => {
  const good = answers();
  const { result, nested } = await front(ARGS, (prompt, opts, calls) => (stepOf(opts) === 'reviews' ? null : good(prompt, opts, calls)));
  assert.equal(result.step, 'reviews');
  assert.deepEqual(result.resumeArgs.rerun, { reviews: 1 });
  assert.equal(nested.length, 0);
});

test('make that cannot start stops the front, naming it', async () => {
  const { result } = await front(ARGS, answers(), { unknown: true });
  assert.equal(result.status, 'stopped');
  assert.equal(result.step, 'make');
  assert.match(result.why, /could not start: unknown workflow: b2c-seo-website-builder:make/);
  assert.deepEqual(result.resumeArgs.rerun, { make: 1 });
});

test('reviews skipped only for regulated health; unfilled settings take their defaults', async () => {
  const health = await front(ARGS, answers({ capture: { regulatedHealth: true, industry: 'physiotherapy' } }));
  assert.equal(health.of('reviews').length, 0);
  assert.match(health.of('plan')[0].prompt, /The industry: physiotherapy \(a regulated health profession\)\./);
  const unfilled = await front({ ...ARGS, stepModels: '${user_config.step_models}', previewPages: '' });
  assert.equal(unfilled.of('reviews').length, 1);
  assert.match(unfilled.of('plan')[0].prompt, /The preview page cap: 10\./);
  const linked = await front(ARGS, answers({ capture: { profileLink: 'https://maps.google.com/?cid=1' } }));
  assert.match(linked.of('reviews')[0].prompt, /The profile's link: https:\/\/maps\.google\.com\/\?cid=1/);
});

test('the capture finding almost nothing stops the run there', async () => {
  const { result, calls } = await front(ARGS, answers({ capture: { nearlyNothing: true, handBack: 'one page, a holding page' } }));
  assert.equal(result.status, 'nothing');
  assert.match(result.why, /almost nothing: one page, a holding page/);
  assert.equal(calls.length, 1);
});

test('without a project folder, an address and a scope it stops before any agent', async () => {
  for (const args of [{ project: 'example-com', address: 'https://x.com', scope: 'preview' }, { ...ARGS, address: '' }, { ...ARGS, scope: 'carry-on' }]) {
    const { result, calls } = await front(args);
    assert.equal(result.step, 'start');
    assert.equal(calls.length, 0);
  }
});
