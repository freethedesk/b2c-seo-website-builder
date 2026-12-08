#!/usr/bin/env node
/**
 * The mechanical half of the fact check. The claims ledger (claims.json) holds only the claims the owner must settle
 * (a conflict, or one kept on a reading): a claim its source plainly backs gets no entry. Each entry quotes its source
 * word for word, and so does each finding in fact-check.json that names a source: this makes sure the quote is really
 * there in the captured copy of that source, so the evidence behind every change and every question is exact.
 *
 *   claims.json      { "claims": [ { "id": "walk-ins", "claim": "Walk-ins welcome", "source": "<captured page URL> | gbp:<field>",
 *                                    "quote": "Walk-ins are welcome on weekdays.", "pages": ["/", "/contact/"],
 *                                    "verdict": "conflict" | "inferred" } ],
 *                      "confirm": [ { "what": "...", "why": "..." } ] }
 *   fact-check.json  { "findings": [ { "verdict", "page", "site", "source", "quote", "fix" } ] }
 *
 *   node scripts/check-claims.mjs [--project <folder>]
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  if (!existsSync(data)) return existsSync(join(capture, file)) ? readFileSync(join(capture, file), 'utf8') : null;
  const page = JSON.parse(readFileSync(data, 'utf8'));
  return [page.title, page.description, ...page.pieces.flatMap((piece) => [piece.text, piece.alt])].filter(Boolean).join('\n');
}

export function checkClaims(project) {
  const ledgerFile = join(project, 'claims.json');
  const capture = join(project, 'capture');
  if (!existsSync(ledgerFile)) return { problems: ['no claims.json: the fact check writes the claims ledger'], claims: 0, confirm: 0 };
  if (!existsSync(join(capture, 'index.json'))) return { problems: ['no capture/index.json to check the ledger against'], claims: 0, confirm: 0 };
  const ledger = JSON.parse(readFileSync(ledgerFile, 'utf8'));
  const index = JSON.parse(readFileSync(join(capture, 'index.json'), 'utf8'));
  const profile = existsSync(join(capture, 'gbp.txt')) ? normalise(readFileSync(join(capture, 'gbp.txt'), 'utf8')) : null;
  const texts = new Map();
  const problems = [];
  const ids = new Set();
  const open = {};

  /** The quote is really in the captured copy of its source. */
  const quoted = (where, source, quote) => {
    let haystack;
    if (source.startsWith('gbp:')) {
      haystack = profile;
      if (!haystack) problems.push(`${where}: cites the Google profile, but none was captured (capture/gbp.txt)`);
    } else {
      const file = index.pages?.[source];
      if (!file) return problems.push(`${where}: ${source} is not a captured page (use an address from capture/index.json)`);
      if (!texts.has(file)) texts.set(file, normalise(pageText(capture, file) ?? ''));
      haystack = texts.get(file);
    }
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
  const findingsFile = join(project, 'fact-check.json');
  const findings = existsSync(findingsFile) ? (JSON.parse(readFileSync(findingsFile, 'utf8')).findings ?? []) : [];
  findings.forEach((finding, i) => {
    if (finding.source && finding.quote) quoted(`finding ${i + 1} (${finding.page ?? 'no page'})`, finding.source, finding.quote);
  });
  for (const entry of ledger.confirm ?? []) if (!entry.what || !entry.why) problems.push('a "confirm" entry needs what and why');
  if (Object.keys(open).length && !(ledger.confirm ?? []).length) problems.push('a conflict or an inferred claim needs an entry in "confirm"');
  return { problems, claims: ledger.claims?.length ?? 0, confirm: ledger.confirm?.length ?? 0, open };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const flag = process.argv.indexOf('--project');
  const { problems, claims, confirm, open = {} } = checkClaims(resolve(flag === -1 ? '.' : process.argv[flag + 1]));
  const kinds = Object.entries(open).map(([verdict, count]) => `${count} ${verdict}`);
  console.log(`claims: ${claims} claims${kinds.length ? ` (${kinds.join(', ')})` : ''}, ${confirm} to confirm`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(problems.length ? 1 : 0);
}
