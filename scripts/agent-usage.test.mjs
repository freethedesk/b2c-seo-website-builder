import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'agent-usage.mjs');
const work = mkdtempSync(join(tmpdir(), 'agent-usage-'));
after(() => rmSync(work, { recursive: true, force: true }));

function hook(input) {
  return new Promise((done) => {
    const child = spawn('node', [script], { cwd: work });
    let printed = '';
    child.stdout.on('data', (part) => (printed += part));
    child.stderr.on('data', (part) => (printed += part));
    child.on('close', (code) => done({ code, printed }));
    child.stdin.end(typeof input === 'string' ? input : JSON.stringify(input));
  });
}

function setUp(name, { run = true } = {}) {
  const project = join(work, name);
  mkdirSync(project, { recursive: true });
  if (run) writeFileSync(join(project, 'run.json'), JSON.stringify({ plugin: '0.1.0', runs: [{ kind: 'preview', started: '2026-12-08T01:00:00.000Z', steps: [] }] }));
  const transcript = join(work, `${name}-agent.jsonl`);
  const reply = (id, time, usage) => ({ type: 'assistant', isSidechain: true, agentId: 'a1', message: { id, model: 'claude-opus-5-5', usage }, timestamp: time });
  const usage = { input_tokens: 2, cache_creation_input_tokens: 1000, cache_read_input_tokens: 20000, output_tokens: 300 };
  const lines = [
    { type: 'user', isSidechain: true, agentId: 'a1', cwd: work, message: { role: 'user', content: `Your instructions are agents/write.md. The project folder is:\n\n  ${project}\n\nWrite batch 1.` }, timestamp: '2026-12-08T01:10:00.000Z' },
    // One reply split over two lines (two content blocks): counted once.
    reply('msg_1', '2026-12-08T01:10:05.000Z', usage),
    reply('msg_1', '2026-12-08T01:10:05.100Z', usage),
    { type: 'user', isSidechain: true, agentId: 'a1', message: { role: 'user', content: [{ type: 'tool_result', content: 'ok' }] }, timestamp: '2026-12-08T01:11:00.000Z' },
    reply('msg_2', '2026-12-08T01:16:00.000Z', { ...usage, output_tokens: 700 }),
  ];
  writeFileSync(transcript, `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`);
  return { project, transcript };
}

const input = (transcript, extra = {}) => ({
  session_id: 's1', transcript_path: join(work, 'main.jsonl'), cwd: work, hook_event_name: 'SubagentStop', stop_hook_active: false,
  agent_id: 'a1', agent_type: 'b2c-seo-website-builder:write', agent_transcript_path: transcript, last_assistant_message: 'Done.', ...extra,
});

test("an agent's line: each reply once, its times, its model and the main session's transcript", async () => {
  const { project, transcript } = setUp('site-a');
  assert.deepEqual(await hook(input(transcript)), { code: 0, printed: '' });
  const lines = readFileSync(join(project, 'run-agents.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(lines, [{
    run: 1, agent: 'write', id: 'a1', started: '2026-12-08T01:10:00.000Z', ended: '2026-12-08T01:16:00.000Z', replies: 2,
    input: 4, cacheWrite: 2000, cacheRead: 40000, output: 1000, model: 'claude-opus-5-5', session: join(work, 'main.jsonl'),
  }]);
});

test('an agent from outside the plugin, a project with no run.json and bad input are left alone, quietly', async () => {
  const outside = setUp('site-b');
  assert.deepEqual(await hook(input(outside.transcript, { agent_type: 'Explore' })), { code: 0, printed: '' });
  assert.deepEqual(await hook(input(outside.transcript, { agent_type: '' })), { code: 0, printed: '' });
  assert.ok(!existsSync(join(outside.project, 'run-agents.jsonl')));

  const none = setUp('site-c', { run: false });
  assert.deepEqual(await hook(input(none.transcript)), { code: 0, printed: '' });
  assert.ok(!existsSync(join(none.project, 'run-agents.jsonl')));

  const finished = setUp('site-d');
  writeFileSync(join(finished.project, 'run.json'), JSON.stringify({ runs: [{ kind: 'preview', started: '2026-12-08T01:00:00.000Z', finished: '2026-12-08T02:00:00.000Z', steps: [] }] }));
  assert.deepEqual(await hook(input(finished.transcript)), { code: 0, printed: '' });
  assert.ok(!existsSync(join(finished.project, 'run-agents.jsonl')));

  for (const bad of ['', 'not json', '[]', JSON.stringify(input(join(work, 'missing.jsonl'))), JSON.stringify({ ...input(outside.transcript), agent_transcript_path: undefined })]) {
    assert.deepEqual(await hook(bad), { code: 0, printed: '' }, bad);
  }
});

test('agents that stop at the same moment each get their own line', async () => {
  const { project, transcript } = setUp('site-e');
  await Promise.all(Array.from({ length: 6 }, (_, at) => hook(input(transcript, { agent_id: `a${at}` }))));
  const ids = readFileSync(join(project, 'run-agents.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line).id);
  assert.deepEqual(ids.sort(), ['a0', 'a1', 'a2', 'a3', 'a4', 'a5']);
});

test("a resumed agent's second line keeps the spans it worked, without the wait between", async () => {
  const { project, transcript } = setUp('site-f');
  await hook(input(transcript));
  // Resumed ten minutes after it stopped, then two more minutes of work.
  const more = [
    { type: 'user', isSidechain: true, agentId: 'a1', message: { role: 'user', content: 'Check the pages that changed.' }, timestamp: '2026-12-08T01:26:00.000Z' },
    { type: 'assistant', isSidechain: true, agentId: 'a1', message: { id: 'msg_3', model: 'claude-opus-5-5', usage: { output_tokens: 50 } }, timestamp: '2026-12-08T01:28:00.000Z' },
  ];
  appendFileSync(transcript, `${more.map((line) => JSON.stringify(line)).join('\n')}\n`);
  await hook(input(transcript));
  await hook(input(transcript));
  const lines = readFileSync(join(project, 'run-agents.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  assert.equal(lines[0].spans, undefined, 'one span needs no list');
  for (const line of lines.slice(1)) {
    assert.deepEqual([line.started, line.ended, line.replies], ['2026-12-08T01:10:00.000Z', '2026-12-08T01:28:00.000Z', 3]);
    assert.deepEqual(line.spans, [['2026-12-08T01:10:00.000Z', '2026-12-08T01:16:00.000Z'], ['2026-12-08T01:26:00.000Z', '2026-12-08T01:28:00.000Z']]);
  }
});

test("a workflow's agent: the project its task names, not one the relayed request names", async () => {
  const { project, transcript } = setUp('site-g');
  const other = setUp('site-h').project;
  const lines = readFileSync(transcript, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  const relayed = { ...lines[0], message: { role: 'user', content: `[Workflow harness — user request] The harness relays the request:\n  fix the sentence in ${other}/src/content` } };
  const task = { ...lines[0], cwd: work, message: { role: 'user', content: `[Workflow harness — computed task] The computed task text follows:\n  The project folder: ${project}. Run every command from it.` } };
  writeFileSync(transcript, `${[relayed, task, ...lines.slice(1)].map((line) => JSON.stringify(line)).join('\n')}\n`);
  await hook(input(transcript, { agent_type: 'b2c-seo-website-builder:build' }));
  assert.equal(JSON.parse(readFileSync(join(project, 'run-agents.jsonl'), 'utf8')).agent, 'build');
  assert.ok(!existsSync(join(other, 'run-agents.jsonl')));
});

test("a workflow's untyped agent (the capture, the checks) is recorded by its label, only where its task names the project", async () => {
  const { project, transcript } = setUp('site-i');
  const meta = transcript.replace(/\.jsonl$/, '.meta.json');
  writeFileSync(meta, JSON.stringify({ agentType: 'workflow-subagent', description: 'capture (again)', inWorkflowRun: true }));
  await hook(input(transcript, { agent_type: 'workflow-subagent', agent_id: 'c1' }));
  assert.deepEqual(readFileSync(join(project, 'run-agents.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line).agent), ['capture']);

  // Outside a workflow, or with no label: left alone.
  const loose = setUp('site-j');
  writeFileSync(loose.transcript.replace(/\.jsonl$/, '.meta.json'), JSON.stringify({ agentType: 'workflow-subagent', description: 'capture' }));
  await hook(input(loose.transcript, { agent_type: 'workflow-subagent' }));
  const bare = setUp('site-k');
  await hook(input(bare.transcript, { agent_type: 'workflow-subagent' }));
  // Its task names no project; the session's folder is one: left alone.
  const unnamed = setUp('site-l');
  writeFileSync(unnamed.transcript.replace(/\.jsonl$/, '.meta.json'), JSON.stringify({ description: 'tidy', inWorkflowRun: true }));
  const lines = readFileSync(unnamed.transcript, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  writeFileSync(unnamed.transcript, `${[{ ...lines[0], cwd: unnamed.project, message: { role: 'user', content: 'Tidy the notes.' } }, ...lines.slice(1)].map((line) => JSON.stringify(line)).join('\n')}\n`);
  await hook(input(unnamed.transcript, { agent_type: 'workflow-subagent', cwd: unnamed.project }));
  for (const site of [loose, bare, unnamed]) assert.ok(!existsSync(join(site.project, 'run-agents.jsonl')));
});
