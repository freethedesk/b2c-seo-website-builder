#!/usr/bin/env node
/**
 * The plugin's SubagentStop hook (hooks/hooks.json). When one of this plugin's agents stops while a run is under way,
 * it appends one line to the project's run-agents.jsonl: the agent, its start and end (once it has been resumed, the
 * spans it worked, without the waits between), its replies, its tokens (input, cache write, cache read, output) and
 * its model, read from the agent's own transcript (`agent_transcript_path`), each reply counted once. It also names
 * the main session's transcript (`session`), from which `npm run log` counts the main session's usage. It reads only
 * token counts and times.
 *
 * The project is the folder holding run.json: found from the folders the agent's prompt names, else from where it
 * runs. An agent from outside this plugin, or one with no run under way, is left alone.
 *
 * It never blocks or fails a run: whatever happens, it prints nothing and exits 0. (Exit 2 would keep the agent
 * running.)
 */
import { appendFileSync, closeSync, existsSync, openSync, readFileSync, readSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function pluginName() {
  try {
    return JSON.parse(readFileSync(join(root, '.claude-plugin/plugin.json'), 'utf8')).name;
  } catch {
    return 'seo-website-redesign';
  }
}

/** The agent's first prompt and its folder, from the head of its transcript. */
function opening(transcript) {
  let fd;
  try {
    fd = openSync(transcript, 'r');
    const head = Buffer.alloc(1 << 18);
    const text = head.toString('utf8', 0, readSync(fd, head, 0, head.length, 0));
    for (const line of text.split('\n')) {
      let entry;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }
      if (entry.type !== 'user') continue;
      const content = entry.message?.content;
      const prompt = typeof content === 'string' ? content : Array.isArray(content) ? content.map((part) => part?.text ?? '').join('\n') : '';
      return { prompt, cwd: entry.cwd };
    }
  } catch {
    /* No transcript to read. */
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
  return { prompt: '', cwd: null };
}

/** The nearest folder at or above `start` that holds run.json. */
function projectAbove(start) {
  for (let folder = resolve(start); ; folder = dirname(folder)) {
    if (existsSync(join(folder, 'run.json'))) return folder;
    if (dirname(folder) === folder) return null;
  }
}

/** The folders a prompt names (absolute paths), then where the agent and the session run. */
export function findProject(input, { prompt, cwd }) {
  const named = (prompt.match(/(?<![\w.])\/[^\s`'"()<>,;:]+/g) ?? []).map((path) => path.replace(/[.]+$/, '')).slice(0, 40);
  for (const candidate of [...named, cwd, input.cwd].filter(Boolean)) {
    const project = projectAbove(candidate);
    if (project) return project;
  }
  return null;
}

/** Appends the agent's line, and returns it. Null where nothing is recorded. */
export async function record(input, plugin = pluginName()) {
  const type = String(input?.agent_type ?? '');
  if (!type.startsWith(`${plugin}:`) || !input.agent_transcript_path || !existsSync(input.agent_transcript_path)) return null;
  // Loaded here, so that even a missing file is a quiet exit 0.
  const { agentLines, currentRun, readRun, spansOf, usageOf } = await import('../template/scripts/run-log.mjs');
  const project = findProject(input, opening(input.agent_transcript_path));
  const current = project && currentRun(readRun(project));
  if (!current) return null;
  const { replies, input: tokensIn, cacheWrite, cacheRead, output, started, ended, model } = usageOf(input.agent_transcript_path);
  // Resumed since it last stopped: the wait between is not work, so its spans are kept apart.
  const before = input.agent_id ? agentLines(project).find((line) => line.id === input.agent_id) : null;
  let spans = before?.spans;
  if (before?.ended && ended > before.ended) {
    const again = usageOf(input.agent_transcript_path, { since: new Date(Date.parse(before.ended) + 1).toISOString() }).started;
    spans = [...spansOf(before), [again ?? ended, ended]];
  }
  const line = {
    run: current.number,
    agent: type.slice(plugin.length + 1),
    id: input.agent_id ?? null,
    started,
    ended,
    ...(spans ? { spans } : {}),
    replies,
    input: tokensIn,
    cacheWrite,
    cacheRead,
    output,
    model,
    session: input.transcript_path ?? null,
  };
  // One write of one line: agents that stop at the same moment each append their own.
  appendFileSync(join(project, 'run-agents.jsonl'), `${JSON.stringify(line)}\n`);
  return line;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const done = () => process.exit(0);
  setTimeout(done, 20_000).unref();
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (part) => (raw += part));
  process.stdin.on('error', done);
  process.stdin.on('end', async () => {
    try {
      await record(JSON.parse(raw));
    } catch {
      /* Never in the way of a run. */
    }
    done();
  });
}
