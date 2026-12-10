import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const script = join(dirname(fileURLToPath(import.meta.url)), 'built-text.mjs');

/** A built site after a preview: the home page carried as it was, /a/ carried and revised, /b/ and /c/ new. */
function project() {
  const root = mkdtempSync(join(tmpdir(), 'built-text-'));
  const put = (file, body) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), typeof body === 'string' ? body : JSON.stringify(body));
  };
  const page = (title, body) => `<html><head><title>${title}</title></head><body><header><a href="/">Home</a></header><main><h1>${title}</h1>${body}</main><footer>Call 08 9000 0000</footer></body></html>`;
  put('out/index.html', page('Home', '<p>Plumbing across Perth from $99 a visit.</p>'));
  put('out/a/index.html', page('Hot water', '<p>Hot water systems, fitted and repaired.</p>'));
  put('out/b/index.html', page('Gas', '<p>Gas fitting from $120.</p>'));
  put('out/c/index.html', page('Gas heaters', '<p>Gas heaters, serviced.</p>'));
  put('out/s/index.html', page('Not built', "<p>This page isn't built yet.</p>"));
  put('plan.json', {
    pages: [
      { path: '/', kind: 'home', from: ['https://x.test/'], carried: true },
      { path: '/a/', kind: 'service', from: ['https://x.test/a/'], carried: true, revise: 'link the gas page' },
      { path: '/b/', kind: 'service', from: ['https://x.test/b/'] },
      { path: '/c/', kind: 'service', from: ['https://x.test/b/', 'https://x.test/c/'] },
      { path: '/s/', kind: 'page', from: [], name: 'Not built', stub: true },
    ],
  });
  put('capture/index.json', { pages: { 'https://x.test/': 'pages/home.txt', 'https://x.test/a/': 'pages/a.txt', 'https://x.test/b/': 'pages/b.txt', 'https://x.test/c/': 'pages/c.txt' } });
  put('capture/pages/home.txt', '[p] Plumbing across Perth.\n');
  put('capture/pages/a.txt', '[p] Hot water systems.\n');
  put('capture/pages/b.txt', '[p] Gas fitting.\n');
  put('capture/pages/c.txt', '[p] Gas heaters.\n');
  return root;
}

test('after an older preview that was checked, only the new and revised pages are read, in parts that each print their own originals', async () => {
  const root = project();
  await run('node', [script, '--project', root, '--checked']); // the last check's words
  const { stdout } = await run('node', [script, '--project', root, '--new', '--parts', '2']);
  assert.match(stdout, /1 carried pages left out \(--new\)\. 2 parts/);
  const built = (file) => readFileSync(join(root, '.built', file), 'utf8');
  assert.deepEqual(built('pairs/index.txt').trim().split('\n').map((line) => line.split(/\s+/)[1]), ['/a/', '/b/', '/c/']);
  assert.ok(!built('figures.txt').includes('$99'), 'the carried page is not read again');
  assert.match(built('figures.txt'), /\/b\/ {3}price "\$120"/);
  assert.match(built('pairs/part-1.txt'), /pairs\/a\.txt {3}\/a\/\npairs\/b\.txt {3}\/b\//);
  assert.match(built('pairs/part-2.txt'), /^# Part 2 of 2/);
  assert.match(built('pairs/part-2.txt'), /pairs\/c\.txt {3}\/c\//);
  assert.ok(!built('pairs/part-2.txt').includes('$120'), "another part's figures are not listed");
  // /c/ shares a source with /b/, which is in part 1: part 2 prints it again rather than point across.
  assert.match(built('pairs/c.txt'), /===== THE ORIGINAL: https:\/\/x\.test\/b\/ \(capture\/pages\/b\.txt\) =====\n\[p\] Gas fitting\./);
});

test('a carried page whose words changed since the last check is read again, as is every one with no last check', async () => {
  const root = project();
  await run('node', [script, '--project', root, '--checked']);
  writeFileSync(join(root, 'out/index.html'), readFileSync(join(root, 'out/index.html'), 'utf8').replace('from $99 a visit', 'from $89 a visit'));
  const { stdout } = await run('node', [script, '--project', root, '--new']);
  assert.match(stdout, /0 carried pages left out \(--new\), 1 carried pages read again: their words changed/);
  assert.match(readFileSync(join(root, '.built/figures.txt'), 'utf8'), /\$89/);
  rmSync(join(root, '.built'), { recursive: true });
  assert.match((await run('node', [script, '--project', root, '--new'])).stdout, /no check recorded, so every page is read \(--new\)/);
});

test('after a preview, which has no fact check, --new reads every page, even where a run left .built/', async () => {
  const root = project();
  await run('node', [script, '--project', root]); // a run that recorded no check
  const { stdout } = await run('node', [script, '--project', root, '--new']);
  assert.match(stdout, /no check recorded, so every page is read \(--new\)/);
  assert.deepEqual(readFileSync(join(root, '.built/pairs/index.txt'), 'utf8').trim().split('\n').map((line) => line.split(/\s+/)[1]), ['/', '/a/', '/b/', '/c/']);
  assert.match(readFileSync(join(root, '.built/figures.txt'), 'utf8'), /\$99/, 'the carried page is read');
});

test('after a change to a checked site, only the pages whose words changed are read again', async () => {
  const root = project();
  await run('node', [script, '--project', root]); // the words as checked
  writeFileSync(join(root, 'out/b/index.html'), readFileSync(join(root, 'out/b/index.html'), 'utf8').replace('Gas fitting from $120.', 'Gas fitting from $120, plus GST.'));
  const { stdout } = await run('node', [script, '--project', root, '--changed']);
  assert.match(stdout, /1 pages changed since the last check \(--changed\), the shared lines as they were/);
  assert.deepEqual(readFileSync(join(root, '.built/pairs/index.txt'), 'utf8').trim().split('\n').map((line) => line.split(/\s+/)[1]), ['/b/']);
  assert.ok(!readFileSync(join(root, '.built/figures.txt'), 'utf8').includes('$99'), 'a page as it was is not read again');
  assert.ok(existsSync(join(root, '.built/pages/home.txt')));
  for (const file of ['out/index.html', 'out/a/index.html', 'out/b/index.html', 'out/c/index.html', 'out/s/index.html']) {
    writeFileSync(join(root, file), readFileSync(join(root, file), 'utf8').replace('Call 08 9000 0000', 'Call 08 9000 0001'));
  }
  assert.match((await run('node', [script, '--project', root, '--changed'])).stdout, /0 pages changed since the last check \(--changed\), the shared lines changed/);
});

test('lines that only moved change no page, and the words as checked stay until --checked records new ones', async () => {
  const root = project();
  const edit = (file, from, to) => writeFileSync(join(root, file), readFileSync(join(root, file), 'utf8').replace(from, to));
  const built = ['out/index.html', 'out/a/index.html', 'out/b/index.html', 'out/c/index.html'];
  for (const file of built) edit(file, '<footer>Call 08 9000 0000</footer>', '<footer><p>Call 08 9000 0000</p></footer>');
  // /b/ repeats the line every page shares in its own words.
  edit('out/b/index.html', '<p>Gas fitting from $120.</p>', '<p>Gas fitting from $120.</p><p>Call 08 9000 0000</p><p>Licensed gas fitters.</p>');
  assert.match((await run('node', [script, '--project', root, '--checked'])).stdout, /recorded as checked/);
  // The shared line moves from the footer to the top of every page, and two of /b/'s own lines swap.
  for (const file of built) edit(file, '<footer><p>Call 08 9000 0000</p></footer>', '<footer></footer>');
  for (const file of built) edit(file, '<main>', '<main><p>Call 08 9000 0000</p>');
  edit('out/b/index.html', '<p>Gas fitting from $120.</p><p>Call 08 9000 0000</p><p>Licensed gas fitters.</p>', '<p>Licensed gas fitters.</p><p>Gas fitting from $120.</p><p>Call 08 9000 0000</p>');
  assert.match((await run('node', [script, '--project', root, '--changed'])).stdout, /0 pages changed since the last check \(--changed\), the shared lines as they were/);
  edit('out/c/index.html', 'Gas heaters, serviced.', 'Gas heaters, serviced and repaired.');
  for (let time = 0; time < 2; time++) {
    assert.match((await run('node', [script, '--project', root, '--changed'])).stdout, /1 pages changed since the last check/);
  }
  await run('node', [script, '--project', root, '--checked']);
  assert.match((await run('node', [script, '--project', root, '--changed'])).stdout, /0 pages changed since the last check/);
});

test('a figure keeps the spaces and the "+" inside it', async () => {
  const root = project();
  writeFileSync(join(root, 'capture/pages/b.txt'), '[p] Gas fitting. Service - 4 + weeks $120. Rates rise 10 % after 8 weeks.\n');
  writeFileSync(join(root, 'out/b/index.html'), readFileSync(join(root, 'out/b/index.html'), 'utf8').replace('Gas fitting from $120.', 'Service, 4+ weeks: $120. Rates rise 10% after 8 weeks. Allow 6 + weeks.'));
  await run('node', [script, '--project', root]);
  const figures = readFileSync(join(root, '.built/figures.txt'), 'utf8');
  assert.doesNotMatch(figures, /"4\+ weeks"|"10%"|"8 weeks"/, 'held, however it is spaced');
  assert.match(figures, /\/b\/ {3}duration "6 \+ weeks"/, 'one figure, not "6" and "weeks"');
});

test('without the options every page of the plan is read, in one index', async () => {
  const root = project();
  const { stdout } = await run('node', [script, '--project', root, '--parts', '25']);
  assert.match(stdout, /One part: no split/);
  assert.deepEqual(readFileSync(join(root, '.built/pairs/index.txt'), 'utf8').trim().split('\n').map((line) => line.split(/\s+/)[1]), ['/', '/a/', '/b/', '/c/']);
  assert.match(readFileSync(join(root, '.built/figures.txt'), 'utf8'), /\$99/);
  assert.match(readFileSync(join(root, '.built/pairs/c.txt'), 'utf8'), /https:\/\/x\.test\/b\/: printed in pairs\/b\.txt/);
  assert.ok(!existsSync(join(root, '.built/pairs/part-1.txt')));
});

test("a page built from what the business said outside a site is paired with it, and its figures are found there", async () => {
  const root = project();
  const plan = JSON.parse(readFileSync(join(root, 'plan.json'), 'utf8'));
  plan.pages[3].from = ['answers', 'gbp:hours'];
  writeFileSync(join(root, 'plan.json'), JSON.stringify(plan));
  writeFileSync(join(root, 'out/c/index.html'), readFileSync(join(root, 'out/c/index.html'), 'utf8').replace('Gas heaters, serviced.', 'Gas heaters, serviced from $140. Open 7am to 5pm since 2009.'));
  writeFileSync(join(root, 'capture/answers.txt'), 'Q: Prices?\nA: Heater services are $140.\n');
  writeFileSync(join(root, 'capture/gbp.txt'), 'Hours: 7am to 5pm\n');
  await run('node', [script, '--project', root]);
  const built = (file) => readFileSync(join(root, '.built', file), 'utf8');
  assert.match(built('pairs/c.txt'), /===== THE ORIGINAL: answers \(capture\/answers\.txt\) =====\nQ: Prices\?/);
  assert.match(built('pairs/c.txt'), /===== THE ORIGINAL: gbp:hours \(capture\/gbp\.txt\) =====/);
  assert.doesNotMatch(built('figures.txt'), /price "\$140"/, 'a price the owner gave is held');
  assert.match(built('figures.txt'), /\/c\/ {3}year "2009"/);
});
