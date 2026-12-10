#!/usr/bin/env node
/**
 * `npm run check`: lint, typecheck, the text scale, the build, then the built site's links and photos. Every step
 * runs, so one failing hides no other: each failure is named as it happens and again at the end, and the run fails
 * if any did. The links and the photos read the build, so a failed build skips them rather than check an old one.
 *
 *   node scripts/check-all.mjs
 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const STEPS = ['lint', 'typecheck', 'check:text-scale', 'build', 'check:links', 'check:photos'];
const NEED_BUILD = new Set(['check:links', 'check:photos']);

/** Runs each step with `run(step)` (its exit code) and says how each went with `say`. Returns the failed and skipped steps. */
export function checkAll(run, say = console.log) {
  const failed = [];
  const skipped = [];
  for (const step of STEPS) {
    if (NEED_BUILD.has(step) && failed.includes('build')) {
      skipped.push(step);
      say(`check: skipped ${step}: the build failed`);
      continue;
    }
    say(`check: npm run ${step}`);
    const code = run(step);
    if (code !== 0) {
      failed.push(step);
      say(`check: FAIL ${step} (exit ${code ?? 'none'})`);
    }
  }
  say(failed.length
    ? `check: ${failed.length} of ${STEPS.length} failed: ${failed.join(', ')}${skipped.length ? `; skipped: ${skipped.join(', ')}` : ''}`
    : `check: all ${STEPS.length} passed`);
  return { failed, skipped };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log(`usage: node scripts/check-all.mjs   runs ${STEPS.join(', ')}; every step, and fails at the end if any did`);
    process.exit(0);
  }
  const windows = process.platform === 'win32';
  const run = (step) => spawnSync(windows ? 'npm.cmd' : 'npm', ['run', step], { stdio: 'inherit', shell: windows }).status;
  process.exit(checkAll(run).failed.length ? 1 : 0);
}
