#!/usr/bin/env node
/**
 * One lock on Chrome (Claude in Chrome) for the whole machine, shared by every project and every run, so two steps
 * never drive the browser at once; and a pace for Google's result pages, so a run's searches don't read as a robot's.
 * Its state is one file in a folder of the person's own (`--help`), changed only under a short mutex.
 */
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MINUTE = 60_000;
/** A lock not renewed this long is stale: the next taker clears it. */
export const STALE_MS = 12 * MINUTE;
/** A waiter not heard from this long loses its place. */
export const SILENT_MS = 3 * MINUTE;
/** The longest `take --wait` or `pace` waits inside itself, under an agent's command timeout. */
export const WAIT_MS = 90_000;
/** Between two Google result pages; a page that counts as two waits two. */
export const GAP_MS = 45_000;
export const PER_HOUR = 45;
const HOUR = 60 * MINUTE;
/** After a block: no Google page for this long, doubling with each further block, to the most. */
export const COOL_MS = 90 * MINUTE;
export const COOL_MOST_MS = 6 * HOUR;
/** A block this long after the last cooldown ended starts the doubling again. */
const FORGIVE_MS = 24 * HOUR;
const POLL_MS = 2000;

export const DIR_VARIABLE = 'B2C_SEO_CHROME_LOCK_DIR';
export const lockDir = (env = process.env) => env[DIR_VARIABLE] || join(homedir(), '.cache', 'b2c-seo-website-builder', 'chrome');

export const USAGE = 'usage: npm run -s chrome -- take [--wait] --holder <id> | renew --holder <id> | release --holder <id> | pace --where "<search>" | blocked [--holder <id>] | status';
export const HELP = `${USAGE}
One lock on Chrome for this machine, shared by every project. A step that uses Chrome takes it before its first
browser call and releases it before it hands back.
  take --wait --holder <id>   queue for the lock, first come first served. "held": it is yours. "waiting": run the
                              same command again at once (it waits up to 90 seconds each time); a waiter not heard
                              from for 3 minutes loses its place. "refused": Google has blocked this machine lately.
  renew --holder <id>         every 5 minutes or so while you hold it: a lock not renewed for 12 minutes is stale,
                              and the next taker clears it.
  release --holder <id>       before you hand back, whatever happened.
  pace --where "<search>"     before each Google search results page. "go": open it now. "pause": not before the time
                              it gives. At least 45 seconds between result pages and at most ${PER_HOUR} an hour on this
                              machine; a search with quotes or an operator (site:, -site:, inurl: ...) counts as two
                              pages and waits two gaps. It waits up to 90 seconds inside itself. Google Maps pages need
                              no pace.
  blocked [--holder <id>]     after a CAPTCHA, an "unusual traffic" page or Google's bare 403. Never solve one. No
                              Google page may load for 90 minutes, doubling with each further block, 6 hours at most;
                              take and pace refuse meanwhile. With --holder it releases your lock too.
  status                      who holds it, who waits, the pace and any block.
Its state is in ${lockDir()} (${DIR_VARIABLE} moves it).`;

const EMPTY = () => ({ holder: null, queue: [], pages: [], block: null });

function read(dir) {
  try {
    return { ...EMPTY(), ...JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')) };
  } catch {
    return EMPTY();
  }
}

function write(dir, state) {
  const file = join(dir, 'state.json');
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(state, null, 1)}\n`);
  renameSync(temporary, file);
}

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Reads, changes and writes the state under a mutex (a folder: making one is atomic). One left by a killed run goes after 10 seconds. */
export function withState(dir, change) {
  mkdirSync(dir, { recursive: true });
  const mutex = join(dir, 'mutex');
  for (let tries = 0; ; tries++) {
    try {
      mkdirSync(mutex);
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      try {
        if (Date.now() - statSync(mutex).mtimeMs > 10_000) rmSync(mutex, { recursive: true, force: true });
      } catch {
        /* Gone already. */
      }
      if (tries > 2000) throw new Error(`chrome: ${mutex} stays locked: remove it if no other run is using Chrome`);
      pause(10);
    }
  }
  try {
    const state = read(dir);
    const out = change(state);
    write(dir, state);
    return out;
  } finally {
    rmSync(mutex, { recursive: true, force: true });
  }
}

/** Clears what time has ended: a stale lock, silent waiters, result pages over an hour old. */
export function tidy(state, now) {
  if (state.holder && now - state.holder.renewed > STALE_MS) state.holder = null;
  state.queue = state.queue.filter((waiter) => now - waiter.seen <= SILENT_MS);
  state.pages = state.pages.filter((page) => now - page.at < HOUR);
  return state;
}

export const blockedUntil = (state, now) => (state.block && state.block.until > now ? state.block.until : null);

/** A search with quotes or an operator (site:, -site:, inurl: ...) reads as a robot's more than a plain one: it counts as two. */
export const costOf = (search) => (/["“”]|(^|\s)-?[a-z]+:\S/i.test(search) ? 2 : 1);

/** Takes the lock, or keeps the waiter's place in line. */
export function tryTake(state, holder, now) {
  tidy(state, now);
  const until = blockedUntil(state, now);
  if (until) {
    state.queue = state.queue.filter((waiter) => waiter.id !== holder);
    return { refused: until };
  }
  if (state.holder?.id === holder) {
    state.holder.renewed = now;
    return { held: true };
  }
  let mine = state.queue.find((waiter) => waiter.id === holder);
  if (!mine) state.queue.push((mine = { id: holder, joined: now, seen: now }));
  mine.seen = now;
  if (!state.holder && state.queue[0] === mine) {
    state.queue.shift();
    state.holder = { id: holder, taken: now, renewed: now };
    return { held: true };
  }
  return { held: false, place: state.queue.indexOf(mine) + 1, holder: state.holder };
}

/** When the next result page of this cost may load: its gaps after the last one, and room in the hour. */
export function nextSlot(state, cost, now) {
  tidy(state, now);
  const last = state.pages.reduce((latest, page) => Math.max(latest, page.at), -Infinity);
  let at = Math.max(now, last + GAP_MS * cost);
  const pages = [...state.pages].sort((a, b) => a.at - b.at);
  let used = pages.reduce((sum, page) => sum + page.cost, 0);
  for (const page of pages) {
    if (used + cost <= PER_HOUR) break;
    used -= page.cost;
    at = Math.max(at, page.at + HOUR);
  }
  return at;
}

export function block(state, now) {
  const count = state.block && now - state.block.until < FORGIVE_MS ? state.block.count + 1 : 1;
  const until = now + Math.min(COOL_MS * 2 ** (count - 1), COOL_MOST_MS);
  state.block = { at: now, until, count };
  return state.block;
}

const clock = (at) => new Date(at).toTimeString().slice(0, 8);
const minutes = (ms) => Math.max(1, Math.round(ms / MINUTE));
const ago = (ms) => (ms < MINUTE ? 'under a minute ago' : `${minutes(ms)} min ago`);
const refusedLine = (until, now) => `refused: Google blocked this machine; no Google page until ${clock(until)} (${minutes(until - now)} min). Don't use Chrome: carry on as your step says for a block.`;

/**
 * Runs one command. `now` and `sleep` are the clock (tests pass their own). Returns the exit code and the lines to
 * print: 0 done (held, go), 1 a mistake or a lock not held, 3 refused after a block, 75 wait and run it again.
 */
export async function run(argv, { dir = lockDir(), now = () => Date.now(), sleep = (ms) => new Promise((done) => setTimeout(done, ms)) } = {}) {
  const [command] = argv;
  const option = (name) => {
    const at = argv.indexOf(`--${name}`);
    return at === -1 || argv[at + 1] === undefined || argv[at + 1].startsWith('--') ? null : argv[at + 1];
  };
  const holder = option('holder');
  const needsHolder = ['take', 'renew', 'release'].includes(command);
  if (needsHolder && !holder) return { code: 1, lines: [`chrome: ${command} needs --holder <id> (your step and the project folder's name, such as reviews-example-com)`, USAGE] };

  if (command === 'take') {
    const wait = argv.includes('--wait');
    const start = now();
    for (;;) {
      const got = withState(dir, (state) => tryTake(state, holder, now()));
      if (got.refused) return { code: 3, lines: [refusedLine(got.refused, now())] };
      if (got.held) return { code: 0, lines: [`held: ${holder} holds Chrome. Renew it every 5 minutes or so (renew --holder ${holder}), and release it before you hand back (release --holder ${holder}).`] };
      const waited = now() - start;
      if (!wait || waited + POLL_MS > WAIT_MS) {
        const who = got.holder ? `${got.holder.id} holds Chrome (taken ${ago(now() - got.holder.taken)})` : 'Chrome is being handed on';
        return { code: 75, lines: [`waiting: ${who}; you are ${got.place} in line. Run the same command again at once${wait ? '' : ', with --wait'}: a place not claimed for 3 minutes is lost.`] };
      }
      await sleep(POLL_MS);
    }
  }

  if (command === 'renew') {
    const got = withState(dir, (state) => {
      tidy(state, now());
      if (state.holder?.id !== holder) return { held: false, holder: state.holder };
      state.holder.renewed = now();
      return { held: true };
    });
    if (got.held) return { code: 0, lines: [`renewed: ${holder} holds Chrome.`] };
    return { code: 1, lines: [`not held: ${got.holder ? `${got.holder.id} holds Chrome` : 'nobody holds Chrome'} (a lock not renewed for 12 minutes is lost). Take it again (take --wait --holder ${holder}) before your next browser call.`] };
  }

  if (command === 'release') {
    const had = withState(dir, (state) => {
      tidy(state, now());
      state.queue = state.queue.filter((waiter) => waiter.id !== holder);
      if (state.holder?.id !== holder) return false;
      state.holder = null;
      return true;
    });
    return { code: 0, lines: [had ? `released: Chrome is free for the next in line.` : `released: ${holder} did not hold Chrome.`] };
  }

  if (command === 'pace') {
    const where = option('where');
    if (!where) return { code: 1, lines: ['chrome: pace needs --where "<the search>"', USAGE] };
    const cost = costOf(where);
    const got = withState(dir, (state) => {
      const at = now();
      const until = blockedUntil(state, at);
      if (until) return { refused: until };
      const slot = nextSlot(state, cost, at);
      // Held for this search before the wait, so another run's pace waits its own turn.
      if (slot - at <= WAIT_MS) state.pages.push({ at: slot, cost });
      return { slot, used: state.pages.reduce((sum, page) => sum + page.cost, 0) };
    });
    if (got.refused) return { code: 3, lines: [refusedLine(got.refused, now())] };
    const wait = got.slot - now();
    if (wait > WAIT_MS) return { code: 75, lines: [`pause: the next Google search may load at ${clock(got.slot)} (in ${minutes(wait)} min): at most ${PER_HOUR} result pages an hour on this machine. Run pace again then; or, where your step can, carry on without searching.`] };
    if (wait > 0) await sleep(wait);
    return { code: 0, lines: [`go: open the results page now (counted as ${cost}; ${got.used} of ${PER_HOUR} this hour).`] };
  }

  if (command === 'blocked') {
    const got = withState(dir, (state) => {
      const at = now();
      tidy(state, at);
      const ended = block(state, at);
      const released = holder && state.holder?.id === holder;
      if (released) state.holder = null;
      return { ...ended, released };
    });
    return { code: 0, lines: [`blocked: no Google page on this machine until ${clock(got.until)} (${minutes(got.until - now())} min; block ${got.count} in a row). Stop using Google, ${got.released ? 'your lock is released' : 'release your lock'}, and say so in your hand-back.`] };
  }

  if (command === 'status') {
    const state = withState(dir, (current) => tidy(current, now()));
    const at = now();
    const until = blockedUntil(state, at);
    const used = state.pages.filter((page) => page.at <= at).reduce((sum, page) => sum + page.cost, 0);
    return {
      code: 0,
      lines: [
        `holder: ${state.holder ? `${state.holder.id}, taken ${ago(at - state.holder.taken)}, renewed ${ago(at - state.holder.renewed)}` : 'none'}`,
        `waiting: ${state.queue.length ? state.queue.map((waiter) => waiter.id).join(', ') : 'none'}`,
        `google: ${used} of ${PER_HOUR} result pages this hour; the next search ${nextSlot(state, 1, at) > at ? `from ${clock(nextSlot(state, 1, at))}` : 'now'}`,
        `block: ${until ? `until ${clock(until)} (block ${state.block.count} in a row)` : 'none'}`,
      ],
    };
  }

  return { code: command === '--help' || command === '-h' ? 0 : 1, lines: [command === '--help' || command === '-h' ? HELP : USAGE] };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { code, lines } = await run(process.argv.slice(2));
  for (const line of lines) (code === 1 ? console.error : console.log)(line);
  process.exit(code);
}
