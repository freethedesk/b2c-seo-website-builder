#!/usr/bin/env node
/**
 * The mechanical half of the fact check. The claims ledger (claims.json) holds only the claims the owner must settle
 * (a conflict, or one kept on a reading): a claim its source plainly backs gets no entry. Each entry quotes its source
 * word for word, and so does each finding in fact-check.json that names a source: this makes sure the quote is really
 * there in the captured copy of that source, so the evidence behind every change and every question is exact.
 *
 *   claims.json      { "claims": [ { "id": "walk-ins", "claim": "Walk-ins welcome", "source": "<captured page URL> | <name>:<field>",
 *                                    "quote": "Walk-ins are welcome on weekdays.", "pages": ["/", "/contact/"],
 *                                    "verdict": "conflict" | "inferred" } ],
 *                      "confirm": [ { "what": "...", "why": "..." } ] }
 *   fact-check.json  { "findings": [ { "verdict", "page", "site", "source", "quote", "fix" } ] }
 *
 * A site checked in parts (more than 25 pages, `npm run built-text -- --parts 25`) has one fact check a part, each
 * writing claims-<k>.json and fact-check-<k>.json in the same shapes. `--part <k>` checks one part's files. `--merge`
 * folds every part into claims.json, keeping the entries already there (a preview's), and into fact-check.json,
 * which then holds this check's findings; it removes the part files, then checks the result.
 *
 *   node scripts/check-claims.mjs [--project <folder>] [--part <k> | --merge]
 */
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { namedSources, sourceName } from './capture/sources.mjs';

/** The ledger holds only what the owner must settle. */
const VERDICTS = ['conflict', 'inferred'];

/** Case, whitespace, curly quotes, dashes and a stray space before punctuation never decide a match. */
export function normalise(text) {
  return text
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([,.;:!?)])/g, '$1')
    .trim();
}

/** Everything a captured page says, shared lines included: its data file holds every piece. */
function pageText(capture, file) {
  const data = join(capture, file.replace(/\.txt$/, '.json'));
  if (!file.startsWith('pages/') || !existsSync(data)) return existsSync(join(capture, file)) ? readFileSync(join(capture, file), 'utf8') : null;
  const page = JSON.parse(readFileSync(data, 'utf8'));
  return [page.title, page.description, ...page.pieces.flatMap((piece) => [piece.text, piece.alt])].filter(Boolean).join('\n');
}

export function checkClaims(project, { part = null } = {}) {
  const ledgerName = part ? `claims-${part}.json` : 'claims.json';
  const ledgerFile = join(project, ledgerName);
  const capture = join(project, 'capture');
  if (!existsSync(ledgerFile)) return { problems: [`no ${ledgerName}: the fact check writes the claims ledger`], claims: 0, confirm: 0 };
  if (!existsSync(join(capture, 'index.json'))) return { problems: ['no capture/index.json to check the ledger against'], claims: 0, confirm: 0 };
  const ledger = JSON.parse(readFileSync(ledgerFile, 'utf8'));
  const index = JSON.parse(readFileSync(join(capture, 'index.json'), 'utf8'));
  const named = namedSources(capture);
  const texts = new Map();
  const problems = [];
  const ids = new Set();
  const open = {};

  /** The quote is really in the captured copy of its source: a page, or a named source (capture/<name>.txt). */
  const quoted = (where, source, quote) => {
    const name = index.pages?.[source] ? null : sourceName(source);
    const file = name ? named.get(name) : index.pages?.[source];
    if (!file) {
      if (name === 'gbp') return problems.push(`${where}: cites the Google profile, but none was captured (capture/gbp.txt)`);
      if (name) return problems.push(`${where}: cites ${name}, but there is no capture/${name}.txt`);
      return problems.push(`${where}: ${source} is not a captured page (use an address from capture/index.json, or a name of capture/<name>.txt)`);
    }
    if (!texts.has(file)) texts.set(file, normalise(pageText(capture, file) ?? ''));
    const haystack = texts.get(file);
    if (haystack && !haystack.includes(normalise(quote))) problems.push(`${where}: quote not found in ${source}: "${quote}"`);
  };

  for (const entry of ledger.claims ?? []) {
    const where = entry.id ?? '(no id)';
    if (!entry.id || !entry.claim || !entry.source || !entry.quote) {
      problems.push(`${where}: an entry needs id, claim, source and quote`);
      continue;
    }
    if (ids.has(entry.id)) problems.push(`${where}: id used twice`);
    if (entry.verdict === 'supported') problems.push(`${where}: a claim its source plainly backs needs no entry`);
    else if (!VERDICTS.includes(entry.verdict)) problems.push(`${where}: verdict is one of ${VERDICTS.join(', ')}`);
    else open[entry.verdict] = (open[entry.verdict] ?? 0) + 1;
    ids.add(entry.id);
    quoted(where, entry.source, entry.quote);
  }
  const findingsFile = join(project, part ? `fact-check-${part}.json` : 'fact-check.json');
  const findings = existsSync(findingsFile) ? (JSON.parse(readFileSync(findingsFile, 'utf8')).findings ?? []) : [];
  findings.forEach((finding, i) => {
    if (finding.source && finding.quote) quoted(`finding ${i + 1} (${finding.page ?? 'no page'})`, finding.source, finding.quote);
  });
  for (const entry of ledger.confirm ?? []) if (!entry.what || !entry.why) problems.push('a "confirm" entry needs what and why');
  if (Object.keys(open).length && !(ledger.confirm ?? []).length) problems.push('a conflict or an inferred claim needs an entry in "confirm"');
  return { problems, claims: ledger.claims?.length ?? 0, confirm: ledger.confirm?.length ?? 0, open };
}

/** Every part's ledger and findings merged into claims.json and fact-check.json. Null where there are no parts. */
export function mergeParts(project) {
  const read = (name, fallback) => (existsSync(join(project, name)) ? JSON.parse(readFileSync(join(project, name), 'utf8')) : fallback);
  const files = readdirSync(project).filter((name) => /^(claims|fact-check)-\d+\.json$/.test(name));
  const parts = [...new Set(files.map((name) => Number(/(\d+)\.json$/.exec(name)[1])))].sort((a, b) => a - b);
  if (!parts.length) return null;
  const ledger = read('claims.json', {});
  ledger.claims ??= [];
  ledger.confirm ??= [];
  const merged = { checked: null, pages: 0, claims: 0, findings: [] };
  let added = 0;
  for (const part of parts) {
    const own = read(`claims-${part}.json`, {});
    for (const entry of own.claims ?? []) {
      const same = ledger.claims.find((kept) => kept.id === entry.id);
      if (same && same.claim === entry.claim && same.source === entry.source && same.quote === entry.quote) {
        same.pages = [...new Set([...(same.pages ?? []), ...(entry.pages ?? [])])];
        continue;
      }
      let id = entry.id;
      for (let more = 1; ledger.claims.some((kept) => kept.id === id); more++) id = `${entry.id}-${part}${more > 1 ? `-${more}` : ''}`;
      ledger.claims.push({ ...entry, id });
      added++;
    }
    for (const entry of own.confirm ?? []) if (!ledger.confirm.some((kept) => kept.what === entry.what)) ledger.confirm.push(entry);
    const check = read(`fact-check-${part}.json`, {});
    if (check.checked && (!merged.checked || check.checked > merged.checked)) merged.checked = check.checked;
    merged.pages += Number(check.pages) || 0;
    merged.claims += Number(check.claims) || 0;
    merged.findings.push(...(check.findings ?? []));
  }
  writeFileSync(join(project, 'claims.json'), `${JSON.stringify(ledger, null, 2)}\n`);
  writeFileSync(join(project, 'fact-check.json'), `${JSON.stringify(merged, null, 2)}\n`);
  for (const name of files) rmSync(join(project, name));
  return { parts: parts.length, added, findings: merged.findings.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log('usage: node scripts/check-claims.mjs [--project <folder>] [--part <k> | --merge]   every quote in claims.json and fact-check.json is in its source');
    process.exit(0);
  }
  const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
  const project = resolve(option('--project') ?? '.');
  if (process.argv.includes('--merge')) {
    const merged = mergeParts(project);
    if (merged) console.log(`claims: ${merged.parts} parts merged, ${merged.added} new ledger entries, ${merged.findings} findings in fact-check.json`);
  }
  const { problems, claims, confirm, open = {} } = checkClaims(project, { part: option('--part') });
  const kinds = Object.entries(open).map(([verdict, count]) => `${count} ${verdict}`);
  console.log(`claims: ${claims} claims${kinds.length ? ` (${kinds.join(', ')})` : ''}, ${confirm} to confirm`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(problems.length ? 1 : 0);
}
