import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { COOL_MOST_MS, COOL_MS, DIR_VARIABLE, GAP_MS, PER_HOUR, SILENT_MS, STALE_MS, costOf, run } from './chrome-lock.mjs';

const work = mkdtempSync(join(tmpdir(), 'chrome-lock-'));
after(() => rmSync(work, { recursive: true, force: true }));
let folders = 0;
const MINUTE = 60_000;

/** A machine of its own, on a clock the test moves: sleeping moves it, and `during` runs at each sleep. */
function machine() {
  const dir = join(work, `machine-${++folders}`);
  const clock = { at: Date.parse('2026-06-01T09:00:00Z'), slept: 0, during: null };
  const opts = {
    dir,
    now: () => clock.at,
    sleep: async (ms) => {
      clock.at += ms;
      clock.slept += ms;
      await clock.during?.();
    },
  };
  const chrome = (...argv) => run(argv, opts);
  return { chrome, clock };
}

test('one holder at a time, the rest in line, first come first served', async () => {
  const { chrome } = machine();
  assert.equal((await chrome('take', '--holder', 'reviews-a')).code, 0);
  const second = await chrome('take', '--holder', 'competitors-b');
  assert.equal(second.code, 75);
  assert.match(second.lines[0], /reviews-a holds Chrome .* you are 1 in line/);
  assert.match((await chrome('take', '--holder', 'reviews-c')).lines[0], /you are 2 in line/);
  // Taking again is holding still.
  assert.equal((await chrome('take', '--holder', 'reviews-a')).code, 0);
  assert.match((await chrome('release', '--holder', 'reviews-a')).lines[0], /^released: Chrome is free/);
  // Free, but the first in line comes first.
  assert.equal((await chrome('take', '--holder', 'reviews-c')).code, 75);
  assert.equal((await chrome('take', '--holder', 'competitors-b')).code, 0);
  assert.match((await chrome('status')).lines.join('\n'), /holder: competitors-b.*\nwaiting: reviews-c/);
});

test('take --wait waits its turn and exits once held', async () => {
  const { chrome, clock } = machine();
  await chrome('take', '--holder', 'a');
  clock.during = async () => {
    if (clock.slept >= 20_000) await chrome('release', '--holder', 'a');
  };
  const got = await chrome('take', '--wait', '--holder', 'b');
  assert.equal(got.code, 0);
  assert.match(got.lines[0], /^held: b holds Chrome/);
  assert.ok(clock.slept >= 20_000 && clock.slept < 30_000);
});

test('take --wait gives up after about 90 seconds, keeping its place', async () => {
  const { chrome, clock } = machine();
  await chrome('take', '--holder', 'a');
  const got = await chrome('take', '--wait', '--holder', 'b');
  assert.equal(got.code, 75);
  assert.match(got.lines[0], /Run the same command again at once: a place not claimed for 3 minutes is lost/);
  assert.ok(clock.slept <= 90_000 && clock.slept > 80_000);
  assert.match((await chrome('status')).lines[1], /waiting: b/);
});

test('a waiter silent 3 minutes loses its place', async () => {
  const { chrome, clock } = machine();
  await chrome('take', '--holder', 'a');
  await chrome('take', '--holder', 'b');
  clock.at += 2 * MINUTE;
  await chrome('take', '--holder', 'c');
  await chrome('renew', '--holder', 'a');
  clock.at += SILENT_MS - 2 * MINUTE + 1000;
  await chrome('take', '--holder', 'c');
  await chrome('release', '--holder', 'a');
  assert.equal((await chrome('take', '--holder', 'c')).code, 0);
  assert.match((await chrome('take', '--holder', 'b')).lines[0], /you are 1 in line/);
});

test('a lock not renewed for 12 minutes is stale; renewing keeps it', async () => {
  const { chrome, clock } = machine();
  await chrome('take', '--holder', 'a');
  clock.at += 10 * MINUTE;
  assert.equal((await chrome('renew', '--holder', 'a')).code, 0);
  clock.at += 10 * MINUTE;
  assert.equal((await chrome('take', '--holder', 'b')).code, 75);
  clock.at += STALE_MS - 10 * MINUTE + 1000;
  assert.equal((await chrome('take', '--holder', 'b')).code, 0);
  const lost = await chrome('renew', '--holder', 'a');
  assert.equal(lost.code, 1);
  assert.match(lost.lines[0], /^not held: b holds Chrome.*Take it again/);
  assert.match((await chrome('release', '--holder', 'a')).lines[0], /a did not hold Chrome/);
});

test('take, renew and release need a holder', async () => {
  const { chrome } = machine();
  for (const command of ['take', 'renew', 'release']) {
    const got = await chrome(command, '--wait');
    assert.equal(got.code, 1);
    assert.match(got.lines[0], /needs --holder/);
  }
  assert.equal((await chrome('nonsense')).code, 1);
  assert.equal((await chrome('--help')).code, 0);
});

test('a search with quotes or an operator counts as two', () => {
  assert.deepEqual(
    ['plumber perth', 'emergency plumber near me', '"blocked drains" perth', 'plumber site:example.com', 'plumber -site:example.com', 'inurl:services plumber', 'open 9:30 plumber'].map(costOf),
    [1, 1, 2, 2, 2, 2, 1],
  );
});

test('pace: 45 seconds between result pages, two gaps for a search that counts as two', async () => {
  const { chrome, clock } = machine();
  const first = await chrome('pace', '--where', 'plumber perth');
  assert.equal(first.code, 0);
  assert.match(first.lines[0], /^go: .*counted as 1; 1 of 45 this hour/);
  assert.equal(clock.slept, 0);
  await chrome('pace', '--where', 'plumber joondalup');
  assert.equal(clock.slept, GAP_MS);
  clock.at += 10_000;
  const operator = await chrome('pace', '--where', 'plumber site:example.com');
  assert.equal(operator.code, 0);
  assert.equal(clock.slept, GAP_MS + 2 * GAP_MS - 10_000);
  assert.match(operator.lines[0], /counted as 2; 4 of 45/);
});

test('pace: at most 45 an hour, then a pause with the time', async () => {
  const { chrome, clock } = machine();
  for (let page = 0; page < PER_HOUR; page++) assert.equal((await chrome('pace', '--where', `search ${page}`)).code, 0);
  const start = Date.parse('2026-06-01T09:00:00Z');
  const pause = await chrome('pace', '--where', 'one more');
  assert.equal(pause.code, 75);
  assert.match(pause.lines[0], /^pause: the next Google search may load at \d\d:\d\d:\d\d \(in \d+ min\): at most 45/);
  // The first page leaves the hour an hour after it loaded.
  clock.at = start + 60 * MINUTE + 1;
  assert.equal((await chrome('pace', '--where', 'one more')).code, 0);
});

test('a block: no Google page for 90 minutes, doubling, 6 hours at most; take and pace refuse meanwhile', async () => {
  const { chrome, clock } = machine();
  await chrome('take', '--holder', 'a');
  const first = await chrome('blocked', '--holder', 'a');
  assert.match(first.lines[0], /^blocked: .*\(90 min; block 1 in a row\)\. Stop using Google, your lock is released/);
  const refused = await chrome('take', '--wait', '--holder', 'b');
  assert.equal(refused.code, 3);
  assert.match(refused.lines[0], /^refused: Google blocked this machine/);
  assert.equal((await chrome('pace', '--where', 'plumber')).code, 3);
  assert.match((await chrome('status')).lines.join('\n'), /holder: none[^]*block: until/);
  clock.at += COOL_MS + 1;
  assert.equal((await chrome('take', '--holder', 'b')).code, 0);
  assert.match((await chrome('blocked')).lines[0], /180 min; block 2/);
  clock.at += 2 * COOL_MS + 1;
  assert.match((await chrome('blocked')).lines[0], /360 min; block 3/);
  clock.at += COOL_MOST_MS + 1;
  assert.match((await chrome('blocked')).lines[0], /360 min; block 4/);
  // A day clear of blocks starts again at 90 minutes.
  clock.at += COOL_MOST_MS + 25 * 60 * MINUTE;
  assert.match((await chrome('blocked')).lines[0], /90 min; block 1/);
});

test('the command line keeps its state where the variable says, and exits with the code', async () => {
  const dir = join(work, 'cli');
  const script = join(dirname(fileURLToPath(import.meta.url)), 'chrome-lock.mjs');
  const env = { ...process.env, [DIR_VARIABLE]: dir };
  const exec = promisify(execFile);
  const taken = await exec('node', [script, 'take', '--wait', '--holder', 'reviews-example-com'], { env });
  assert.match(taken.stdout, /^held: reviews-example-com/);
  const second = await exec('node', [script, 'take', '--holder', 'other'], { env }).catch((error) => error);
  assert.equal(second.code, 75);
  assert.match((await exec('node', [script, 'status'], { env })).stdout, /holder: reviews-example-com/);
  await exec('node', [script, 'release', '--holder', 'other'], { env });
  await exec('node', [script, 'release', '--holder', 'reviews-example-com'], { env });
});

test('runs racing for the lock: exactly one holds it', async () => {
  const dir = join(work, 'race');
  const script = join(dirname(fileURLToPath(import.meta.url)), 'chrome-lock.mjs');
  const env = { ...process.env, [DIR_VARIABLE]: dir };
  const exec = promisify(execFile);
  const runs = await Promise.all(['a', 'b', 'c', 'd', 'e', 'f'].map((holder) => exec('node', [script, 'take', '--holder', holder], { env }).then(() => 0, (error) => error.code)));
  assert.deepEqual(runs.filter((code) => code === 0).length, 1);
  assert.deepEqual(runs.filter((code) => code === 75).length, 5);
});
