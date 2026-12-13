#!/usr/bin/env node
/**
 * The run record (run.json): when each step started and what the run used, so a preview can estimate the full build
 * and a full build can be set beside its estimate. Agents' usage comes from run-agents.jsonl, a line per agent stop
 * from the SubagentStop hook (scripts/agent-usage.mjs; an agent's last line counts), the main session's from its
 * transcript. Where other runs used the same main session at the same time, a run counts only its share of it
 * (settleMain). It reads only token counts and times.
 *
 *   npm run -s log -- start <kind> | <step> | wait <step> [<step>...] [--most <minutes>] | done      (none: the last run's report)
 */
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The agent steps, by agent. `components` runs only where the plan names a custom component, `art` only where it marks art. */
export const STEPS = ['photos', 'plan', 'components', 'art', 'write', 'build', 'fact-check'];
/** A step older runs had, kept so their figures still read. */
export const OLDER_STEPS = ['foundation'];
const KINDS = ['input', 'cacheWrite', 'cacheRead', 'output'];
const FIELDS = { input: 'input_tokens', cacheWrite: 'cache_creation_input_tokens', cacheRead: 'cache_read_input_tokens', output: 'output_tokens' };

export const tokensOf = (usage) => KINDS.reduce((sum, kind) => sum + (usage?.[kind] ?? 0), 0);

/**
 * Each reply (a message id) counted once, from `since` on (to `until`, where given). `main` skips a subagent's lines,
 * which older transcripts kept in the main file. `each(time, counts)` is told of every reply counted.
 */
export function usageOf(file, { since = '', until = null, from = 0, last = null, main = false, each = null } = {}) {
  const out = { replies: 0, input: 0, cacheWrite: 0, cacheRead: 0, output: 0, started: null, ended: null, model: null, offset: from, last };
  if (!file || !existsSync(file)) return out;
  if (from > statSync(file).size) return usageOf(file, { since, until, main, each });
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
    if (!time || time < since || (until && time > until) || (main && line.includes('"isSidechain":true'))) return;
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
    const counts = Object.fromEntries(KINDS.map((kind) => [kind, Number(message.usage[FIELDS[kind]]) || 0]));
    for (const kind of KINDS) out[kind] += counts[kind];
    each?.(time, counts);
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
  // A file of its own: steps running at once each mark their start.
  writeFileSync(`${file}.${process.pid}.tmp`, `${JSON.stringify(record, null, 1)}\n`);
  renameSync(`${file}.${process.pid}.tmp`, file);
}

export function currentRun(record) {
  const run = record?.runs?.at(-1);
  return run && !run.finished ? { run, number: record.runs.length } : null;
}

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
 * A writer step's minutes are its longest writer's, as writers run at once. The fact check's `beside` is the part of
 * its minutes it ran beside the build.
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
  // The main session: this run's share of it, where other runs shared it (`together`: the most at once).
  const main = (run.main ?? []).reduce((sum, session) => sum + tokensOf(session.shared ?? session), 0);
  const together = Math.max(1, ...(run.main ?? []).map((session) => session.shared?.runs ?? 1));
  const shared = together > 1 ? { mainWhole: (run.main ?? []).reduce((sum, session) => sum + tokensOf(session), 0), together } : {};
  const end = run.finished ?? [run.steps?.at(-1)?.at, ...lines.map((line) => line.ended)].filter(Boolean).sort().at(-1);
  return { steps, agents, main, ...shared, minutes: minutes(run.started, end) };
}

/** Stamped with its number, or, for a line with none, inside the run's times. */
export function linesOfRun(record, number, lines) {
  const run = record.runs[number - 1];
  const next = record.runs[number]?.started;
  return lines.filter((line) => (line.run ? line.run === number : line.started >= run.started && (!next || line.started < next)));
}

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

/** An unfinished run, its last one, counts as under way this long after its last mark or agent stop. */
const QUIET = 60;

/** A run's times: to its `done`; unfinished, to the next run's start, or QUIET minutes past its last sign of work. */
function windowOf(record, index, lines) {
  const run = record.runs[index];
  if (run.finished) return [run.started, run.finished];
  if (record.runs[index + 1]?.started) return [run.started, record.runs[index + 1].started];
  const last = [run.started, ...(run.steps ?? []).map((step) => step.at), ...lines().map((line) => line.ended)].filter(Boolean).sort().at(-1);
  return [run.started, new Date(Date.parse(last) + QUIET * 60000).toISOString()];
}

/**
 * The other runs that used a main session, with the sessions and their times: this project's other runs, and those of
 * the folders beside it, where a batch of runs from one session sits.
 */
export function runsBeside(project, record, number) {
  const out = [];
  const add = (folder, other, skip) => {
    let all;
    const lines = () => (all ??= agentLines(folder));
    (other?.runs ?? []).forEach((run, index) => {
      if (index === skip || !run?.started) return;
      const own = () => linesOfRun(other, index + 1, lines());
      const sessions = new Set([...(run.main ?? []).map((entry) => entry.transcript), ...(run.finished ? [] : own().map((line) => line.session))].filter(Boolean));
      if (sessions.size) out.push({ sessions, window: windowOf(other, index, own) });
    });
  };
  const here = resolve(project);
  add(here, record, number - 1);
  let names = [];
  try {
    names = readdirSync(dirname(here), { withFileTypes: true });
  } catch {
    /* No folder to look in: this project's runs only. */
  }
  for (const name of names) {
    const folder = join(dirname(here), name.name);
    if (name.isDirectory() && folder !== here && existsSync(join(folder, 'run.json'))) add(folder, readRun(folder), -1);
  }
  return out;
}

/**
 * Where other runs used the same main session at the same time (a batch of previews from one session), each of its
 * replies in this run's times is split equally among the runs under way when it was made, and the entry's `shared`
 * holds this run's part, with `runs`, the most at once. A run alone in its session keeps the whole, with no `shared`.
 * Worked out at `done`; a finished run's share stays as it was then.
 */
export function settleMain(project, record, number, until = record?.runs?.[number - 1]?.finished ?? now()) {
  const run = record?.runs?.[number - 1];
  if (!run?.main?.length) return false;
  const beside = runsBeside(project, record, number).filter(({ window: [from, to] }) => from <= until && to >= run.started);
  for (const entry of run.main) {
    if ((entry.shared && run.finished) || !existsSync(entry.transcript ?? '')) continue;
    const others = beside.filter((other) => other.sessions.has(entry.transcript)).map((other) => other.window);
    const part = { runs: 1, input: 0, cacheWrite: 0, cacheRead: 0, output: 0 };
    if (others.length) {
      usageOf(entry.transcript, {
        since: run.started,
        until,
        main: true,
        each: (time, counts) => {
          const together = 1 + others.filter(([from, to]) => from <= time && time <= to).length;
          part.runs = Math.max(part.runs, together);
          for (const kind of KINDS) part[kind] += counts[kind] / together;
        },
      });
    }
    if (part.runs > 1) entry.shared = { runs: part.runs, ...Object.fromEntries(KINDS.map((kind) => [kind, Math.round(part[kind])])) };
  }
  return run.main.some((entry) => entry.shared);
}

function now() {
  return new Date().toISOString();
}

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
 * Waits for one of `steps` to be marked: it ends once one is the latest mark, or is marked after the wait began. With
 * `most` minutes, it ends then too, with `{ step: null }`. No run under way: null.
 */
export async function waitFor(project, steps, every = 5000, most = null) {
  const wanted = [steps].flat();
  const begun = currentRun(readRun(project))?.run.steps?.length ?? 0;
  const until = most ? Date.now() + most * 60000 : null;
  for (;;) {
    const current = currentRun(readRun(project));
    if (!current) return null;
    const marks = current.run.steps ?? [];
    const found = wanted.includes(marks.at(-1)?.step) ? marks.at(-1) : marks.slice(begun).find((mark) => wanted.includes(mark.step));
    if (found) return found;
    if (until && Date.now() >= until) return { step: null };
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
  settleMain(project, record, current.number);
  writeRun(project, record);
  return current;
}

const M = (tokens) => `${(tokens / 1e6).toFixed(tokens < 1e7 ? 1 : 0)}M`;
const span = (mins) => (mins >= 90 ? `${Math.floor(mins / 60)} h ${Math.round(mins % 60)} min` : `${Math.round(mins)} min`);

export function report(project) {
  const record = readRun(project);
  const run = record?.runs?.at(-1);
  if (!run) return 'log: no run recorded (run.json)';
  settleMain(project, record, record.runs.length); // for the report only: a run under way, or one recorded before shares
  const used = usageByStep(run, linesOfRun(record, record.runs.length, agentLines(project)));
  const main = used.main ? `${M(used.main)}${used.together ? `, its share of ${M(used.mainWhole)}, as ${used.together} runs shared it` : ''}` : 'not recorded';
  const steps = Object.entries(used.steps).map(([step, entry]) => `${step} ${M(entry.tokens)}, ${span(entry.minutes)}${entry.beside ? ` (${span(entry.beside)} beside the build)` : ''}${entry.agents > 1 ? ` (${entry.agents} agents)` : ''}`);
  const lines = [
    `log: run ${record.runs.length} (${run.kind}), ${run.finished ? 'finished' : 'not finished'}: ${span(used.minutes)}, ${used.agents ? `${M(used.agents + used.main)} tokens (agents ${M(used.agents)}, main session ${main})` : 'no agent usage recorded'}`,
    ...(steps.length ? [`  ${steps.join('; ')}`] : []),
  ];
  const estimate = run.kind === 'full-build' && existsSync(join(project, 'estimate.json')) ? JSON.parse(readFileSync(join(project, 'estimate.json'), 'utf8')) : null;
  if (estimate?.base) lines.push(`  estimated (estimate.json): ${estimate.base.text}`);
  return lines.join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log('usage: node scripts/run-log.mjs [--project <folder>] [start <kind> | <step> | wait <step> [<step>...] [--most <minutes>] | done]   with none, prints the last run');
    process.exit(0);
  }
  const args = process.argv.slice(2);
  const flag = args.indexOf('--project');
  const project = resolve(flag === -1 ? '.' : args.splice(flag, 2)[1]);
  const [word, kind] = args;
  if (!word || word === 'report') {
    console.log(report(project));
  } else if (word === 'wait' && kind) {
    const most = args.indexOf('--most');
    const minutes = most === -1 ? null : Number(args.splice(most, 2)[1]) || null;
    const steps = args.slice(1).map((step) => step.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    const marked = await waitFor(project, steps, 5000, minutes);
    if (!marked) console.log('log: no run under way (npm run -s log -- start <kind>)');
    else console.log(marked.step ? `log: ${marked.step} marked at ${marked.at}` : `log: still waiting after ${minutes} minutes: run it again`);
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
