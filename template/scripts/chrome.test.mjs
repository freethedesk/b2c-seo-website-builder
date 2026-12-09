// The hidden Chrome's run folder: its profile and temp files inside the folder it is given (the project's .look/),
// never the system's temp folder, removed when it closes; a folder left by a run that was killed goes at the next run.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readlinkSync, rmSync, symlinkSync, utimesSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { chromePath, close, launch, runFolder, sweep } from './chrome.mjs';

test('a run folder holds the profile, and sends Chrome\'s temp files there too', () => {
  const under = mkdtempSync(join(tmpdir(), 'look-'));
  const run = runFolder(under);
  assert.ok(run.dir.startsWith(join(under, 'chrome-')));
  assert.equal(run.profile, join(run.dir, 'profile'));
  for (const name of ['TMPDIR', 'TMP', 'TEMP', 'MAC_CHROMIUM_TMPDIR']) assert.equal(run.env[name], join(run.dir, 'tmp'));
  assert.ok(existsSync(join(run.dir, 'tmp')));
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

test('Chrome runs with its profile and temp files in the folder it is given, and close() removes them', { skip: !chromePath(), timeout: 60_000 }, async () => {
  const under = mkdtempSync(join(tmpdir(), 'look-'));
  const listeners = process.listenerCount('exit');
  const browser = await launch({ under });
  try {
    assert.ok(browser.profile.startsWith(under));
    const socket = join(browser.profile, 'profile', 'SingletonSocket');
    // Chrome's socket lives in its temp folder: inside the run folder, not the system's.
    if (process.platform !== 'win32') assert.ok(readlinkSync(socket).startsWith(browser.profile), readlinkSync(socket));
    assert.equal(process.listenerCount('exit'), listeners + 1);
  } finally {
    await close(browser);
  }
  assert.deepEqual(readdirSync(under), []);
  assert.equal(process.listenerCount('exit'), listeners);
  rmSync(under, { recursive: true, force: true });
});
