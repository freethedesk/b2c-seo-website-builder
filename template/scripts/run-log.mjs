#!/usr/bin/env node
/**
 * The run record: when each step of a run started and what the run used, so a preview can estimate the full build
 * and a full build can be set beside its estimate. It reads only token counts and times.
 *
 *   npm run -s log -- start <kind>   begin a run (preview, redesign, full-build); an unfinished run of that kind carries on
 *   npm run -s log -- <step>         mark the start of a step (capture, plan, write ...)
 *   npm run -s log -- wait <step>    wait until an agent marks <step>, the run's latest mark (the build marks `look`
 *                                    once its checks first pass); at once where no run is under way
 *   npm run -s log -- done           finish the run: its pages and the main session's usage are recorded
 *   npm run -s log                   the last run: minutes and tokens by step, beside the estimate where there is one
 *
 *   run.json          { plugin, runs: [ { kind, plugin, started, steps: [{ step, at }], finished, pages, main } ] }
 *   run-agents.jsonl  one line per agent, appended by the plugin's SubagentStop hook (the plugin's
 *                     scripts/agent-usage.mjs): { run, agent, id, started, ended, spans, replies, input, cacheWrite,
 *                     cacheRead, output, model, session }. An agent that stops twice has two lines: the last counts.
 *                     A resumed agent's `spans` are the times it worked, without the wait between.
 *
 * The main session's usage is read from its transcript (`session` in the hook's lines), each reply once, from the
 * run's start. With no hook, only the marks are recorded.
 */
import { closeSync, existsSync, openSync, readFileSync, readSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The agent steps, by agent. `components` runs only where the plan names a custom component. */
export const STEPS = ['photos', 'plan', 'components', 'write', 'build', 'fact-check'];
/** A step of older runs, kept so their figures still read: `foundation`, before the plan and components took it over. */
export const OLDER_STEPS = ['foundation'];
const KINDS = ['input', 'cacheWrite', 'cacheRead', 'output'];
const FIELDS = { input: 'input_tokens', cacheWrite: 'cache_creation_input_tokens', cacheRead: 'cache_read_input_tokens', output: 'output_tokens' };

export const tokensOf = (usage) => KINDS.reduce((sum, kind) => sum + (usage?.[kind] ?? 0), 0);

/**
 * A transcript's usage from byte `from`: each reply (a message id) counted once, from `since` on. Returns the counts,
 * the first and last times, the model most replies used, and where to read on from (`offset`, `last`). `main` skips
 * a subagent's lines, which an older transcript kept in the main file.
 */
export function usageOf(file, { since = '', from = 0, last = null, main = false } = {}) {
  const out = { replies: 0, input: 0, cacheWrite: 0, cacheRead: 0, output: 0, started: null, ended: null, model: null, offset: from, last };
  if (!file || !existsSync(file)) return out;
  if (from > statSync(file).size) return usageOf(file, { since, main });
  const models = new Map();
  const seen = new Set([last]);
  const fd = openSync(file, 'r');
  const chunk = Buffer.alloc(1 << 22);
  let rest = '';
  let at = from;
  const read = (line) => {
    // The line's own time follows its message, so a time inside the message comes first: the last one is the line's.
    const key = line.lastIndexOf('"timestamp":"');
    const time = key === -1 ? null : line.slice(key + 13, line.indexOf('"', key + 13));
    if (!time || time < since || (main && line.includes('"isSidechain":true'))) return;
    out.started ??= time;
    out.ended = time;
    // Most lines carry no usage: only those are parsed.
    if (!line.includes('"usage":')) return;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      return;
    }
    const message = entry.message;
    if (entry.type !== 'assistant' || !message?.usage || !message.id || seen.has(message.id)) return;
    seen.add(message.id);
    out.last = message.id;
    out.replies++;
    for (const kind of KINDS) out[kind] += Number(message.usage[FIELDS[kind]]) || 0;
    if (message.model) models.set(message.model, (models.get(message.model) ?? 0) + 1);
  };
  try {
    for (let got; (got = readSync(fd, chunk, 0, chunk.length, at)) > 0; at += got) {
      const lines = (rest + chunk.toString('utf8', 0, got)).split('\n');
      rest = lines.pop();
      for (const line of lines) read(line);
      out.offset = at + got - Buffer.byteLength(rest);
    }
  } finally {
    closeSync(fd);
  }
  out.model = [...models].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return out;
}

export function readRun(project) {
  try {
    return JSON.parse(readFileSync(join(project, 'run.json'), 'utf8'));
  } catch {
    return null;
  }
}

/** Written whole, then moved into place, so a reader never meets half a file. */
export function writeRun(project, record) {
  const file = join(project, 'run.json');
  writeFileSync(`${file}.tmp`, `${JSON.stringify(record, null, 1)}\n`);
  renameSync(`${file}.tmp`, file);
}

/** The run under way: the last one, unless it is finished. */
export function currentRun(record) {
  const run = record?.runs?.at(-1);
  return run && !run.finished ? { run, number: record.runs.length } : null;
}

/** The hook's lines, the last line of each agent kept. */
export function agentLines(project) {
  const file = join(project, 'run-agents.jsonl');
  if (!existsSync(file)) return [];
  const byId = new Map();
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    try {
      const entry = JSON.parse(line);
      if (entry && typeof entry === 'object') byId.set(entry.id ?? `line-${byId.size}`, entry);
    } catch {
      /* A torn line is skipped. */
    }
  }
  return [...byId.values()];
}

const minutes = (from, to) => (from && to ? Math.max(0, (Date.parse(to) - Date.parse(from)) / 60000) : 0);

/** The times an agent worked: from its start to its end, or its `spans` where it was resumed. */
export const spansOf = (line) => (line.spans?.length ? line.spans : line.started && line.ended ? [[line.started, line.ended]] : []);
const busy = (line) => spansOf(line).reduce((sum, [from, to]) => sum + minutes(from, to), 0);

/** The minutes `lines` worked while any of `others` did: the fact check beside the build's look. */
export function besideMinutes(lines, others) {
  let total = 0;
  for (const [from, to] of lines.flatMap(spansOf)) {
    for (const [start, end] of others.flatMap(spansOf)) total += minutes(from > start ? from : start, to < end ? to : end);
  }
  return total;
}

/**
 * What one run used, by step: each agent step's tokens and minutes worked (a writer step's minutes are its longest
 * writer's, as writers run at once), how many agents ran it, and the main session's tokens. The fact check's
 * `beside` is the part of its minutes it ran beside the build.
 */
export function usageByStep(run, lines) {
  const steps = {};
  for (const line of lines) {
    const step = STEPS.includes(line.agent) || OLDER_STEPS.includes(line.agent) ? line.agent : 'other';
    const entry = (steps[step] ??= { tokens: 0, minutes: 0, agents: 0 });
    entry.tokens += tokensOf(line);
    entry.minutes = step === 'write' ? Math.max(entry.minutes, busy(line)) : entry.minutes + busy(line);
    entry.agents++;
  }
  const beside = besideMinutes(lines.filter((line) => line.agent === 'fact-check'), lines.filter((line) => line.agent === 'build'));
  if (beside) steps['fact-check'].beside = beside;
  const agents = Object.values(steps).reduce((sum, step) => sum + step.tokens, 0);
  const main = (run.main ?? []).reduce((sum, session) => sum + tokensOf(session), 0);
  const end = run.finished ?? [run.steps?.at(-1)?.at, ...lines.map((line) => line.ended)].filter(Boolean).sort().at(-1);
  return { steps, agents, main, minutes: minutes(run.started, end) };
}

/** The run's lines from the hook: stamped with its number, or, for a line with none, inside its times. */
export function linesOfRun(record, number, lines) {
  const run = record.runs[number - 1];
  const next = record.runs[number]?.started;
  return lines.filter((line) => (line.run ? line.run === number : line.started >= run.started && (!next || line.started < next)));
}

/** The main session's usage since the run started, read on from where the last mark stopped. */
function refreshMain(project, record, number) {
  const run = record.runs[number - 1];
  run.main ??= [];
  const sessions = new Set(linesOfRun(record, number, agentLines(project)).map((line) => line.session).filter(Boolean));
  for (const session of sessions) if (!run.main.some((entry) => entry.transcript === session)) run.main.push({ transcript: session, offset: 0, last: null, replies: 0, input: 0, cacheWrite: 0, cacheRead: 0, output: 0 });
  for (const entry of run.main) {
    const more = usageOf(entry.transcript, { since: run.started, from: entry.offset, last: entry.last, main: true });
    if (more.offset < entry.offset) Object.assign(entry, { replies: 0, input: 0, cacheWrite: 0, cacheRead: 0, output: 0 }); // read again from the start
    for (const key of ['replies', ...KINDS]) entry[key] += more[key];
    Object.assign(entry, { offset: more.offset, last: more.last });
  }
  if (!run.main.length) delete run.main;
}

const now = () => new Date().toISOString();

export function start(project, kind, at = now()) {
  const record = readRun(project) ?? { plugin: null, runs: [] };
  record.runs ??= [];
  const current = currentRun(record);
  if (current && current.run.kind === kind) return { record, number: current.number, carried: true };
  record.runs.push({ kind, plugin: record.plugin ?? null, started: at, steps: [] });
  writeRun(project, record);
  return { record, number: record.runs.length, carried: false };
}

export function mark(project, step, at = now()) {
  const record = readRun(project);
  const current = currentRun(record);
  if (!current) return null;
  current.run.steps.push({ step, at });
  refreshMain(project, record, current.number);
  writeRun(project, record);
  return current;
}

/**
 * Resolves once another agent marks `step`: when it is the latest mark of the run under way, with the mark. Null at
 * once where no run is under way.
 */
export async function waitFor(project, step, every = 5000) {
  for (;;) {
    const current = currentRun(readRun(project));
    if (!current) return null;
    const last = current.run.steps?.at(-1);
    if (last?.step === step) return last;
    await new Promise((done) => setTimeout(done, every));
  }
}

export function finish(project, at = now()) {
  const record = readRun(project);
  const current = currentRun(record);
  if (!current) return null;
  const read = (file) => {
    try {
      return JSON.parse(readFileSync(join(project, file), 'utf8'));
    } catch {
      return null;
    }
  };
  const pages = read('plan.json')?.pages ?? [];
  const map = read('capture/site-map.json');
  current.run.pages = {
    built: pages.filter((page) => !page.stub).length,
    stubs: pages.filter((page) => page.stub).length,
    saved: (map?.pages ?? []).filter((page) => page.state === 'saved').length,
  };
  refreshMain(project, record, current.number);
  current.run.finished = at;
  writeRun(project, record);
  return current;
}

const M = (tokens) => `${(tokens / 1e6).toFixed(tokens < 1e7 ? 1 : 0)}M`;
const span = (mins) => (mins >= 90 ? `${Math.floor(mins / 60)} h ${Math.round(mins % 60)} min` : `${Math.round(mins)} min`);

/** The last run in a few lines, beside the estimate (estimate.json) for a full build. */
export function report(project) {
  const record = readRun(project);
  const run = record?.runs?.at(-1);
  if (!run) return 'log: no run recorded (run.json)';
  const used = usageByStep(run, linesOfRun(record, record.runs.length, agentLines(project)));
  const steps = Object.entries(used.steps).map(([step, entry]) => `${step} ${M(entry.tokens)}, ${span(entry.minutes)}${entry.beside ? ` (${span(entry.beside)} beside the build)` : ''}${entry.agents > 1 ? ` (${entry.agents} agents)` : ''}`);
  const lines = [
    `log: run ${record.runs.length} (${run.kind}), ${run.finished ? 'finished' : 'not finished'}: ${span(used.minutes)}, ${used.agents ? `${M(used.agents + used.main)} tokens (agents ${M(used.agents)}, main session ${used.main ? M(used.main) : 'not recorded'})` : 'no agent usage recorded'}`,
    ...(steps.length ? [`  ${steps.join('; ')}`] : []),
  ];
  const estimate = run.kind === 'full-build' && existsSync(join(project, 'estimate.json')) ? JSON.parse(readFileSync(join(project, 'estimate.json'), 'utf8')) : null;
  if (estimate?.base) lines.push(`  estimated (estimate.json): ${estimate.base.text}`);
  return lines.join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log('usage: node scripts/run-log.mjs [--project <folder>] [start <kind> | <step> | wait <step> | done]   with none, prints the last run');
    process.exit(0);
  }
  const args = process.argv.slice(2);
  const flag = args.indexOf('--project');
  const project = resolve(flag === -1 ? '.' : args.splice(flag, 2)[1]);
  const [word, kind] = args;
  if (!word || word === 'report') {
    console.log(report(project));
  } else if (word === 'wait' && kind) {
    const step = kind.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const marked = await waitFor(project, step);
    console.log(marked ? `log: ${step} marked at ${marked.at}` : 'log: no run under way (npm run -s log -- start <kind>)');
  } else if (word === 'start') {
    const { number, carried } = start(project, kind ?? 'redesign');
    console.log(`log: run ${number} (${kind ?? 'redesign'}) ${carried ? 'carries on' : 'started'}`);
  } else if (word === 'done') {
    const done = finish(project);
    console.log(done ? `log: run ${done.number} finished` : 'log: no run under way (npm run -s log -- start <kind>)');
  } else {
    const step = word.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    console.log(mark(project, step) ? `log: ${step}` : 'log: no run under way (npm run -s log -- start <kind>)');
  }
}
