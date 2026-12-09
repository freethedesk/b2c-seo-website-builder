/**
 * Headless Chrome over the DevTools protocol, for the scripts that draw pages: the look step's screenshots
 * (shoot.mjs), the look check (check-look.mjs), the wordmark (wordmark.mjs) and the capture's reading of what a page's
 * own scripts draw (capture/drawn.mjs, capture/render.mjs). No dependencies: Node's own WebSocket. Chrome is found at
 * CHROME, else its standard install.
 *
 * Each run keeps its profile and Chrome's temp files in a folder of its own in the project's `.look/` (ignored by
 * git), never in the system's temp folder, and the folder is removed when Chrome closes. A folder left by a run that
 * was killed is removed by the next run.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readlinkSync, rmSync, statSync } from 'node:fs';
import { hostname } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PATHS = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];
export const chromePath = () => PATHS.find((path) => path && existsSync(path)) ?? null;

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** The project's `.look/`: where a run's folder goes unless the caller names another. */
export const LOOK = join(resolve(fileURLToPath(new URL('..', import.meta.url))), '.look');
const PREFIX = 'chrome-';
/** A folder with no Chrome lock this old is a run that never started or was cut short. */
const STALE_MS = 10 * 60_000;

/** Whether a run folder is left from a run that has gone: its Chrome's lock names a process no longer running. */
function left(dir, now = Date.now()) {
  try {
    // Chrome's lock is a link to "<host>-<pid>".
    const lock = readlinkSync(join(dir, 'profile', 'SingletonLock'));
    const at = lock.lastIndexOf('-');
    if (lock.slice(0, at) !== hostname()) return false;
    try {
      process.kill(Number(lock.slice(at + 1)), 0);
      return false;
    } catch (error) {
      return error.code === 'ESRCH';
    }
  } catch {
    try {
      return now - statSync(dir).mtimeMs > STALE_MS;
    } catch {
      return false;
    }
  }
}

/** Removes the run folders in `under` that runs killed before they could clean up left behind. */
export function sweep(under = LOOK) {
  if (!existsSync(under)) return [];
  const gone = [];
  for (const name of readdirSync(under)) {
    const dir = join(under, name);
    if (!name.startsWith(PREFIX) || !left(dir)) continue;
    rmSync(dir, { recursive: true, force: true });
    gone.push(dir);
  }
  return gone;
}

/**
 * A folder for one Chrome run, in `under` (default: the project's .look/): `dir` (remove it when Chrome has gone),
 * `profile` (Chrome's --user-data-dir) and `env`, which sends Chrome's temp files to `dir` too. TMPDIR, TMP and TEMP
 * are the usual names; Chrome on a Mac reads MAC_CHROMIUM_TMPDIR instead.
 */
export function runFolder(under = LOOK) {
  mkdirSync(under, { recursive: true });
  sweep(under);
  const dir = mkdtempSync(join(under, PREFIX));
  const tmp = join(dir, 'tmp');
  mkdirSync(tmp);
  return { dir, profile: join(dir, 'profile'), env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp, MAC_CHROMIUM_TMPDIR: tmp } };
}

/** Removes a run's folder. Chrome may still hold a file for a moment: what is left goes at the next run's sweep. */
export function removeRun(dir) {
  try {
    if (dir) rmSync(dir, { recursive: true, force: true });
  } catch {
    /* Left for the next sweep. */
  }
}

/**
 * Starts Chrome with a run folder of its own in `under` (default: the project's .look/), removed by close(). Rejects
 * when Chrome cannot be found, exits early, or is not ready within `timeout`. If the process ends without close() (an
 * error, process.exit), Chrome is stopped and the folder removed on the way out.
 */
export async function launch({ under = LOOK, timeout = 30_000 } = {}) {
  const path = chromePath();
  if (!path) throw new Error('Chrome was not found (set CHROME to its path)');
  const run = runFolder(under ?? LOOK);
  const chrome = spawn(path, ['--headless=new', '--remote-debugging-port=0', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', `--user-data-dir=${run.profile}`, 'about:blank'], {
    stdio: ['ignore', 'ignore', 'pipe'],
    env: run.env,
  });
  const onExit = () => {
    if (chrome.exitCode === null && chrome.signalCode === null) chrome.kill('SIGKILL');
    removeRun(run.dir);
  };
  process.once('exit', onExit);
  try {
    const wsUrl = await new Promise((resolveUrl, reject) => {
      let buffer = '';
      const timer = setTimeout(() => reject(new Error('Chrome did not start in time')), timeout);
      chrome.stderr.on('data', (chunk) => {
        buffer += chunk;
        const found = buffer.match(/DevTools listening on (ws:\/\/\S+)/);
        if (found) {
          clearTimeout(timer);
          resolveUrl(found[1]);
        }
      });
      chrome.on('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      chrome.on('exit', () => {
        clearTimeout(timer);
        reject(new Error(`Chrome exited before DevTools was ready: ${buffer.slice(0, 400)}`));
      });
    });
    return { chrome, profile: run.dir, wsUrl, onExit };
  } catch (error) {
    await close({ chrome, profile: run.dir, onExit });
    throw error;
  }
}

/** A DevTools connection: `send(method, params, sessionId)`, `once(event, sessionId, timeout)` and `on(listener)`. */
export function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolveCall, rejectCall } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rejectCall(new Error(msg.error.message));
      else resolveCall(msg.result);
    } else {
      for (const listener of listeners) listener(msg);
    }
  });
  // A call still waiting when Chrome goes is answered, so nothing hangs.
  ws.addEventListener('close', () => {
    for (const { rejectCall } of pending.values()) rejectCall(new Error('Chrome closed the connection'));
    pending.clear();
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolveCall, rejectCall) => {
      id += 1;
      pending.set(id, { resolveCall, rejectCall });
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  const once = (method, sessionId, timeout = 30_000) =>
    new Promise((resolveEvent) => {
      const timer = setTimeout(() => {
        listeners.delete(listener);
        resolveEvent(null);
      }, timeout);
      const listener = (msg) => {
        if (msg.method === method && msg.sessionId === sessionId) {
          clearTimeout(timer);
          listeners.delete(listener);
          resolveEvent(msg.params);
        }
      };
      listeners.add(listener);
    });
  const on = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return new Promise((resolveConn, reject) => {
    ws.addEventListener('open', () => resolveConn({ ws, send, once, on }));
    ws.addEventListener('error', () => reject(new Error('could not connect to Chrome')));
  });
}

/** Closes the connection and Chrome, waits for it to go, and removes its run folder. */
export async function close({ chrome, profile, onExit }, conn = null) {
  try {
    conn?.ws.close();
  } catch {
    /* Already closed. */
  }
  if (chrome && chrome.exitCode === null && chrome.signalCode === null) {
    const gone = new Promise((done) => chrome.once('exit', done));
    chrome.kill();
    await Promise.race([gone, sleep(3000)]);
    if (chrome.exitCode === null && chrome.signalCode === null) chrome.kill('SIGKILL');
  }
  await sleep(300);
  removeRun(profile);
  if (onExit) process.removeListener('exit', onExit);
}
