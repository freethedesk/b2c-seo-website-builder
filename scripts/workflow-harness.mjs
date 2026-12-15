/**
 * Runs a workflow's body (workflows/<name>.js) with the workflow runtime's globals stubbed: each agent call answers
 * from the test, as a step's agent would, and `workflow()` runs the named workflow inline, one level deep, as the
 * runtime does. Used by the workflows' tests (`node --test scripts/`).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const sourceOf = (name) => readFileSync(join(root, 'workflows', `${name}.js`), 'utf8');
const AsyncFunction = (async () => {}).constructor;

const RealDate = Date;
function NoDate(...given) {
  if (!given.length) throw new Error('new Date() with no argument throws in a workflow');
  return new RealDate(...given);
}
NoDate.now = () => {
  throw new Error('Date.now() throws in a workflow');
};
const NoMath = Object.assign(Object.create(Math), {
  random: () => {
    throw new Error('Math.random() throws in a workflow');
  },
});

/** The step an agent call is: its agent's name, else its label (a script agent), without " (again)". */
export const stepOf = (opts) => (opts.agentType ? opts.agentType.split(':')[1] : String(opts.label).replace(/ \(again\)$/, ''));
export const batchOf = (prompt) => Number(/Your batch: (\d+)/.exec(prompt)?.[1]);
export const partOf = (prompt) => Number(/your part is (\d+)/.exec(prompt)?.[1] ?? 1);

/**
 * What each step's agent hands back on a good day. `waited` answers the wait for the look: a mark, or a function
 * given the calls so far that returns one (or a promise of one).
 */
export function answers({ batches = 2, custom = true, art = false, capture = {}, update = {}, plan = {}, checksPass = true, checks = { ok: true, pass: true, failing: '' }, parts = 1, waited = 'look', resume = [], applied = true, final = { pass: true, failing: '' } } = {}) {
  return (prompt, opts, calls) => {
    const step = stepOf(opts);
    const base = { ok: true, handBack: `${step} done`, handoffs: [] };
    switch (step) {
      case 'capture':
        return { ...base, nearlyNothing: false, logo: 'capture/images/logo.png', industry: 'plumbing', regulatedHealth: false, profileLink: '', ...capture };
      case 'update':
        return { ...base, newSite: false, estimate: 'estimate: 40 pages left, about 6M tokens', sheets: true, ...update };
      case 'photos':
        return { ...base, handoffs: ['.handoff/photos-for-plan.txt'] };
      case 'reviews':
        return { ...base, handoffs: ['.handoff/reviews-for-plan.txt'] };
      case 'plan':
        return { ...base, writerBatches: batches, customComponents: custom, checkPlanPasses: true, handoffs: ['.handoff/plan-for-writers.txt', '.handoff/plan-for-build.txt'], ...plan };
      case 'art left':
        return { ...base, printed: art ? 'art left: 2\nart/van.svg\nart/switchboard.svg' : 'art left: 0' };
      case 'components':
        return { ...base, handoffs: ['.handoff/components-for-build.txt', '.handoff/components-for-fact-check.txt'] };
      case 'art':
        return { ...base, handoffs: ['.handoff/art-for-build.txt'] };
      case 'write':
        return { ...base, handBack: `write ${batchOf(prompt)} done`, handoffs: [`.handoff/write-${batchOf(prompt)}-for-build.txt`, `.handoff/write-${batchOf(prompt)}-for-fact-check.txt`] };
      case 'build':
        return { ...base, checksPass };
      case 'checks':
      case 'check:plan':
        return checks;
      case 'wait for the look':
        return Promise.resolve(typeof waited === 'function' ? waited(calls) : waited).then((marked) => ({ ...base, marked }));
      case 'end the wait':
        return base;
      case 'fact-check start':
        return { ...base, parts };
      case 'fact-check':
        return { ...base, handBack: `fact-check ${partOf(prompt)} done`, checksPass: true };
      case 'apply findings':
        return { ...base, checksPass: applied, resume };
      case 'final checks':
        return { ...base, ...final };
      default:
        throw new Error(`no answer for ${step}`);
    }
  };
}

/** Runs a workflow. `answer(prompt, opts, calls)` stands in for each agent; a thrown error is an agent that died. */
export async function run(name, args, answer = answers(), { delay = 0, delays = {}, unknown = false } = {}) {
  const calls = [];
  const logs = [];
  const phases = [];
  const nested = [];
  let running = 0;
  let most = 0;
  const agent = async (prompt, opts = {}) => {
    const call = { prompt, opts, step: stepOf(opts) };
    calls.push(call);
    running++;
    most = Math.max(most, running);
    try {
      await new Promise((done) => setTimeout(done, delays[call.step] ?? delay));
      return await answer(prompt, opts, calls);
    } finally {
      running--;
    }
  };
  // As the runtime's: a thunk that throws gives null; the call itself never rejects.
  const parallel = (thunks) => Promise.all(thunks.map((thunk) => Promise.resolve().then(thunk).catch(() => null)));
  const pipeline = (items, ...stages) =>
    Promise.all(items.map((item, index) => stages.reduce((previous, stage) => previous.then((value) => stage(value, item, index)), Promise.resolve(item)).catch(() => null)));
  const body = (workflowName) => sourceOf(workflowName).replace(/^export const meta = /, 'const meta = ');
  const start = (workflowName, given, inner, child = false) =>
    new AsyncFunction('agent', 'parallel', 'pipeline', 'phase', 'log', 'args', 'workflow', 'Date', 'Math', body(workflowName))(
      agent,
      parallel,
      pipeline,
      (title) => phases.push(child ? `${workflowName}: ${title}` : title),
      (line) => logs.push(line),
      given,
      inner,
      NoDate,
      NoMath,
    );
  const workflow = async (ref, given) => {
    const childName = String(ref).replace(/^b2c-seo-website-builder:/, '');
    nested.push({ ref, args: given });
    if (unknown) throw new Error(`unknown workflow: ${ref}`);
    return start(
      childName,
      given,
      async () => {
        throw new Error('workflow() inside a child throws: one level only');
      },
      true,
    );
  };
  const result = await start(name, args, workflow);
  return { result, calls, logs, phases, nested, most, of: (step) => calls.filter((call) => call.step === step) };
}
