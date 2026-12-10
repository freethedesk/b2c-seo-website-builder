#!/usr/bin/env node
/**
 * Makes the fact check's fixes, so its agent decides each fix and the run types it. Each finding in fact-check.json
 * carries its fix as exact replacements in the content:
 *
 *   { "verdict": "overstated", "page": "/", "site": "...", "source": "...", "quote": "...",
 *     "edits": [ { "file": "src/content/pages/home.md", "old": "the words as the file has them", "new": "the fix" } ] }
 *
 * `new` is "" for a cut. A finding that needs judgement (a lost fact put back where it belongs) has `fix`, in words,
 * and no `edits`: its agent makes it. One the content cannot take has a `fix` that begins "none:".
 *
 * An edit is made where its `old` occurs once in its file, as written or with any run of space or line breaks for a
 * space; otherwise it is reported and left. Only files in src/content/ are changed. Each edit made is marked
 * `"applied": true`, so a rerun makes only the rest. Then check:page runs on each page changed, the typecheck where
 * a .ts file changed, and check:claims.
 *
 *   node scripts/apply-findings.mjs [--project <folder>] [--part <k>]
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export const HELP = `usage: npm run apply-findings -- [--project <folder>] [--part <k>]
Makes each fix the fact check wrote as edits in fact-check.json (and each fact-check-<k>.json; --part <k>: that one):
  "edits": [{ "file": "src/content/...", "old": "the words as the file has them", "new": "the fix, or \\"\\" to cut" }]
An edit is made where "old" occurs once in its file, as written or with any run of space or line breaks for a space.
One not found, or found more than once, is listed and left. Only files in src/content/ change. Each edit made is
marked "applied": true, so a rerun makes only the rest. A finding with "fix" and no "edits" is listed to make by
hand; one whose "fix" begins "none:" is not. Then: check:page on each page changed, the typecheck where a .ts file
changed, and check:claims. It fails where an edit was not made, a finding waits to be made by hand, or a check fails.`;

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Where `old` is in `text`: as written, else with any run of space for a space. { at, length, count }. */
export function locate(text, old) {
  const exact = text.split(old).length - 1;
  if (exact) return { at: text.indexOf(old), length: old.length, count: exact };
  const loose = new RegExp(old.trim().split(/\s+/).map(escape).join('\\s+'), 'g');
  const found = [...text.matchAll(loose)];
  return found.length ? { at: found[0].index, length: found[0][0].length, count: found.length } : { at: -1, length: 0, count: 0 };
}

/** `text` with `old` at `at` replaced by `replacement`; a cut leaves no doubled space or space before punctuation. */
function replaceAt(text, at, length, replacement) {
  let before = text.slice(0, at);
  let after = text.slice(at + length);
  if (!replacement) {
    if (/ $/.test(before) && /^[ .,;:!?]/.test(after)) before = before.slice(0, -1);
    else if (/^ /.test(after) && (before === '' || /[\n(]$/.test(before))) after = after.slice(1);
  }
  return before + replacement + after;
}

/** The findings files to apply: fact-check.json and each part's, or one part's. */
export function findingsFiles(project, part = null) {
  if (part) return [`fact-check-${part}.json`].filter((name) => existsSync(join(project, name)));
  return readdirSync(project).filter((name) => /^fact-check(-\d+)?\.json$/.test(name)).sort();
}

/**
 * Makes the edits of each findings file in `project`, writes the content changed and marks each edit made. Returns
 * { files: [{ name, part }], made, already, missed: [line], byHand: [line], changed: [path] }.
 */
export function applyFindings(project, { part = null } = {}) {
  const content = resolve(project, 'src/content');
  const texts = new Map(); // path -> its text, edits made
  const result = { files: [], made: 0, already: 0, missed: [], byHand: [], changed: [] };
  for (const name of findingsFiles(project, part)) {
    const file = join(project, name);
    const data = JSON.parse(readFileSync(file, 'utf8'));
    result.files.push({ name, part: /-(\d+)\.json$/.exec(name)?.[1] ?? null });
    let marked = false;
    (data.findings ?? []).forEach((finding, i) => {
      const label = `${name} finding ${i + 1} (${finding.page ?? 'no page'})`;
      const edits = Array.isArray(finding.edits) ? finding.edits : [];
      if (!edits.length) {
        if (!finding.fix) result.missed.push(`${label}: no "edits", and no "fix" to make by hand`);
        else if (!/^\s*none:/i.test(finding.fix)) result.byHand.push(`${label} ${finding.verdict ?? ''}: ${finding.fix}`);
        return;
      }
      edits.forEach((edit, j) => {
        const where = `${label} edit ${j + 1}`;
        if (edit.applied === true) {
          result.already++;
          return;
        }
        if (typeof edit.file !== 'string' || typeof edit.old !== 'string' || !edit.old.trim() || typeof edit.new !== 'string') {
          result.missed.push(`${where}: an edit is { "file", "old", "new" }, "new" "" to cut`);
          return;
        }
        const path = resolve(project, edit.file);
        if (!path.startsWith(content + sep)) {
          result.missed.push(`${where}: ${edit.file} is not in src/content/: the fact check changes the content only`);
          return;
        }
        if (!texts.has(path)) texts.set(path, existsSync(path) ? readFileSync(path, 'utf8') : null);
        const text = texts.get(path);
        if (text === null) {
          result.missed.push(`${where}: no file ${edit.file}`);
          return;
        }
        const { at, length, count } = locate(text, edit.old);
        if (count !== 1) {
          result.missed.push(`${where}: ${edit.file} has "${edit.old.length > 80 ? `${edit.old.slice(0, 77)}...` : edit.old}" ${count ? `${count} times: give more of the words around it` : 'nowhere: copy the words as the file has them'}`);
          return;
        }
        texts.set(path, replaceAt(text, at, length, edit.new));
        edit.applied = true;
        marked = true;
        result.made++;
      });
    });
    if (marked) writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  }
  for (const [path, text] of texts) {
    if (text === null || text === readFileSync(path, 'utf8')) continue;
    writeFileSync(path, text);
    result.changed.push(relative(project, path));
  }
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(HELP);
    process.exit(0);
  }
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const project = resolve(option('--project') ?? '.');
  const part = option('--part');
  if (!findingsFiles(project, part).length) {
    console.error(`apply-findings: no ${part ? `fact-check-${part}.json` : 'fact-check.json'} in ${project}`);
    process.exit(2);
  }
  const result = applyFindings(project, { part });
  console.log(`apply-findings: ${result.made} edits made${result.already ? `, ${result.already} made before` : ''}, ${result.missed.length} not made, ${result.byHand.length} findings to make by hand; ${result.changed.length} files changed`);
  for (const line of result.missed) console.log(`  not made: ${line}`);
  for (const line of result.byHand) console.log(`  by hand: ${line}`);
  let failed = result.missed.length > 0 || result.byHand.length > 0;
  const run = (label, command, commandArgs) => {
    console.log(`\n${label}`);
    const done = spawnSync(command, commandArgs, { cwd: project, stdio: 'inherit' });
    if (done.status !== 0) failed = true;
  };
  const pages = result.changed.filter((path) => path.endsWith('.md'));
  if (pages.length) run('check:page', process.execPath, [join(here, 'check-page.mjs'), ...pages]);
  if (result.changed.some((path) => /\.tsx?$/.test(path))) run('typecheck', process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', '-s', 'typecheck']);
  for (const { part: k } of result.files) if (k || existsSync(join(project, 'claims.json'))) run(`check:claims${k ? ` --part ${k}` : ''}`, process.execPath, [join(here, 'check-claims.mjs'), '--project', project, ...(k ? ['--part', k] : [])]);
  process.exit(failed ? 1 : 0);
}
