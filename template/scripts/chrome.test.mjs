import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readlinkSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { SOCKET_MAX, chromePath, close, connect, launch, removeRun, runFolder, sweep, tempFolder } from './chrome.mjs';

test('a run folder holds the profile, and sends Chrome\'s temp files to a short folder of its own, which removeRun() removes too', () => {
  const under = mkdtempSync(join(tmpdir(), 'look-'));
  const run = runFolder(under);
  assert.ok(run.dir.startsWith(join(under, 'chrome-')));
  assert.equal(run.profile, join(run.dir, 'profile'));
  for (const name of ['TMPDIR', 'TMP', 'TEMP', 'MAC_CHROMIUM_TMPDIR']) assert.equal(run.env[name], run.tmp);
  assert.ok(existsSync(run.tmp));
  if (process.platform === 'win32') assert.equal(run.tmp, join(run.dir, 'tmp'));
  else {
    assert.match(run.tmp, /^\/tmp\/b2c-look-\w{6}$/);
    assert.equal(readlinkSync(join(run.dir, 'tmp')), run.tmp);
  }
  removeRun(run.dir);
  assert.ok(!existsSync(run.tmp) && !existsSync(run.dir));
  rmSync(under, { recursive: true, force: true });
});

test('the temp folder goes in the first place short enough and writable; with none, a plain error names the cause', () => {
  const under = mkdtempSync(join(tmpdir(), 'look-'));
  const long = join(under, 'x'.repeat(SOCKET_MAX));
  const missing = join(under, 'missing');
  const short = mkdtempSync('/tmp/t-');
  const made = tempFolder(join(under, 'fallback'), { places: [long, missing, short], platform: 'linux' });
  assert.ok(made.startsWith(join(short, 'b2c-look-')), made);
  assert.throws(() => tempFolder(join(under, 'fallback'), { places: [long, missing], platform: 'linux' }), /Chrome's socket would not fit: a socket's path may be at most \d+ characters here/);
  // Windows has no such socket: the folder stays in the run folder.
  assert.equal(tempFolder(join(under, 'win'), { places: [], platform: 'win32' }), join(under, 'win'));
  // A run that cannot have one leaves no run folder behind.
  assert.throws(() => runFolder(join(under, 'look'), { places: [long], platform: 'linux' }), /would not fit/);
  assert.deepEqual(readdirSync(join(under, 'look')), []);
  rmSync(short, { recursive: true, force: true });
  rmSync(under, { recursive: true, force: true });
});

test('a folder left by a killed run goes; one whose Chrome still runs, or that has just started, stays', { skip: process.platform === 'win32' }, () => {
  const under = mkdtempSync(join(tmpdir(), 'look-'));
  const folder = (name, lock) => {
    mkdirSync(join(under, name, 'profile'), { recursive: true });
    if (lock) symlinkSync(lock, join(under, name, 'profile', 'SingletonLock'));
    return join(under, name);
  };
  // A process that has ended: its number names no running process.
  const ended = spawnSync(process.execPath, ['-e', 'console.log(process.pid)']).stdout.toString().trim();
  const killed = folder('chrome-killed', `${hostname()}-${ended}`);
  const running = folder('chrome-running', `${hostname()}-${process.pid}`);
  const starting = folder('chrome-starting', null);
  const old = folder('chrome-old', null);
  utimesSync(old, new Date(Date.now() - 3600_000), new Date(Date.now() - 3600_000));
  const other = folder('shots', `${hostname()}-${ended}`);
  assert.deepEqual(sweep(under).sort(), [killed, old].sort());
  assert.deepEqual(readdirSync(under).sort(), ['chrome-running', 'chrome-starting', 'shots']);
  assert.ok(existsSync(running) && existsSync(starting) && existsSync(other));
  rmSync(under, { recursive: true, force: true });
});

test('Chrome runs with its profile in the folder it is given, and close() removes it', { skip: !chromePath(), timeout: 60_000 }, async () => {
  const under = mkdtempSync(join(tmpdir(), 'look-'));
  const listeners = process.listenerCount('exit');
  const browser = await launch({ under });
  try {
    assert.ok(browser.profile.startsWith(under));
    assert.equal(process.listenerCount('exit'), listeners + 1);
  } finally {
    await close(browser);
  }
  assert.deepEqual(readdirSync(under), []);
  assert.equal(process.listenerCount('exit'), listeners);
  rmSync(under, { recursive: true, force: true });
});

test('a project in a folder too deep for a socket path: Chrome starts, its socket is in /tmp, and close() removes both', { skip: !chromePath() || process.platform === 'win32', timeout: 60_000 }, async () => {
  const base = mkdtempSync(join(tmpdir(), 'deep-'));
  const under = join(base, 'a-business-with-a-long-name', 'projects-of-this-year', 'its-redesign-in-a-deep-folder', 'template', '.look');
  assert.ok(under.length > 108, `${under.length} characters`);
  const browser = await launch({ under });
  let tmp;
  try {
    const socket = join(browser.profile, 'profile', 'SingletonSocket');
    tmp = readlinkSync(join(browser.profile, 'tmp'));
    assert.match(tmp, /^\/tmp\/b2c-look-\w{6}$/);
    // Chrome's socket is in the short folder, real and within the limit; its profile stays in the project.
    const target = readlinkSync(socket);
    assert.ok(target.startsWith(realpathSync(tmp)) || target.startsWith(tmp), target);
    assert.ok(target.length <= SOCKET_MAX, target);
    assert.ok(lstatSync(target).isSocket());
    const conn = await connect(browser.wsUrl);
    const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
    assert.ok(targetId);
    await close(browser, conn);
  } catch (error) {
    await close(browser);
    throw error;
  }
  assert.deepEqual(readdirSync(under), []);
  assert.ok(!existsSync(tmp), tmp);
  rmSync(base, { recursive: true, force: true });
});

test('run on its own, it prints an expression on a page at each width, and an error as one', { skip: !chromePath(), timeout: 60_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'probe-'));
  writeFileSync(join(dir, 'index.html'), '<meta name="viewport" content="width=device-width"><header style="height:77px">x</header>');
  const script = fileURLToPath(new URL('./chrome.mjs', import.meta.url));
  const url = pathToFileURL(join(dir, 'index.html')).href;
  const run = spawnSync(process.execPath, [script, url, '--width', '390,1440', '--eval', "[document.querySelector('header').offsetHeight, innerWidth, devicePixelRatio]"], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout, '390: [77,390,2]\n1440: [77,1440,1]\n');
  const wrong = spawnSync(process.execPath, [script, url, '--eval', 'nothing.here'], { encoding: 'utf8' });
  assert.equal(wrong.status, 1);
  assert.match(wrong.stdout, /^1440: error: ReferenceError: nothing is not defined/);
  rmSync(dir, { recursive: true, force: true });
});

test('--help says how to probe a page, and how to use it from a script', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('./chrome.mjs', import.meta.url)), '--help'], { encoding: 'utf8' });
  assert.equal(run.status, 0);
  assert.match(run.stdout, /--eval "<expression>"/);
  assert.match(run.stdout, /import \{ launch, connect, close, sleep \}/);
});
