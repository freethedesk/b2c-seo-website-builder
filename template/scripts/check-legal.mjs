#!/usr/bin/env node
/**
 * The mechanical half of the legal pass. Each issue in legal/report.json rests on rules quoted word for word from
 * sources saved under legal/sources/ (`npm run legal:source`): this makes sure every quote is really in the source it
 * names, that each source was read for this pass, and that the report has the shape the person replies to.
 *
 *   legal/report.json  { "checked": "2026-12-09", "country": "Australia (Western Australia)",
 *                        "scope": [ { "law", "decision": "read" | "set aside", "why" } ],
 *                        "issues": [ { "n": 1, "issue", "pages": ["/a/", "every page"], "site"?,
 *                                      "why", "rules": [ { "source": "<file in legal/sources>", "cite", "kind": "law" | "guidance", "quote" } ],
 *                                      "recommendation", "wording"? } ],
 *                        "notVerified": [ { "concern", "why" } ] }
 *   legal/report.md    the same for the person: a first line that it is not legal advice, a heading for each issue
 *                      by its number ("## 1. ..."), and "Not verified" at the end where there is any
 *
 *   node scripts/check-legal.mjs [--project <folder>]
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { normalise } from './check-claims.mjs';

const KINDS = ['law', 'guidance'];
const DECISIONS = ['read', 'set aside'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A quote is one to three sentences: long enough to carry a rule, short enough to be the rule's own words. */
const QUOTE = { min: 20, max: 800 };
/** The report raises concerns. It never says the site complies, or decides that it breaks the law. */
const VERDICT = /\b(complies with|compliant|in compliance|in breach|is (?:unlawful|illegal))\b/i;

/** A source's header (address, read, title, via) and its text, or null where the file is not there. */
export function readSource(file) {
  if (!existsSync(file)) return null;
  const whole = readFileSync(file, 'utf8');
  const split = whole.indexOf('\n\n');
  const head = split === -1 ? whole : whole.slice(0, split);
  const header = Object.fromEntries(head.split('\n').map((line) => /^(\w+): (.*)$/.exec(line)).filter(Boolean).map(([, key, value]) => [key, value.trim()]));
  return { header, text: split === -1 ? '' : whole.slice(split + 2) };
}

/** As the fact check matches, with the soft hyphens and zero-width spaces registers scatter through their text. */
const plain = (text) => normalise(String(text).replace(/[\u00ad\u200b\u200c\u200d\ufeff]/g, '').replace(/[\u2010\u2011\u2212]/g, '-'));

const daysBetween = (from, to) => (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
const pathKey = (path) => decodeURI(path.split('#')[0]).replace(/\/+$/, '') || '/';

export function checkLegal(project) {
  const legal = join(project, 'legal');
  const problems = [];
  const empty = { problems, issues: 0, sources: 0, notVerified: 0, pages: 0 };
  if (!existsSync(join(legal, 'report.json'))) return (problems.push('no legal/report.json: the legal pass writes it'), empty);
  let report;
  try {
    report = JSON.parse(readFileSync(join(legal, 'report.json'), 'utf8'));
  } catch (error) {
    return (problems.push(`legal/report.json is not valid JSON (${error.message})`), empty);
  }
  const list = (key) => (Array.isArray(report[key]) ? report[key] : (problems.push(`"${key}" must be a list`), []));
  if (!DATE.test(report.checked ?? '')) problems.push('"checked" is the date of the pass, as YYYY-MM-DD');
  if (typeof report.country !== 'string' || !report.country.trim()) problems.push('"country" names the country (and state) whose law was read');

  const scope = list('scope');
  if (!scope.length && Array.isArray(report.scope)) problems.push('"scope" lists each law considered, read or set aside: it cannot be empty');
  scope.forEach((entry, i) => {
    if (!entry.law || !entry.why || !DECISIONS.includes(entry.decision)) problems.push(`scope ${i + 1}: needs "law", "why" and "decision" (${DECISIONS.join(' or ')})`);
  });

  // The pages of the site, where the plan is there to say.
  const planFile = join(project, 'plan.json');
  const plan = existsSync(planFile) ? JSON.parse(readFileSync(planFile, 'utf8')) : null;
  const sitePages = plan ? new Set((plan.pages ?? []).filter((page) => !page.stub && typeof page.path === 'string').map((page) => pathKey(page.path))) : null;

  const sources = new Map();
  const source = (cited) => {
    const name = cited.replace(/\.txt$/, '');
    if (!sources.has(name)) {
      const read = readSource(join(legal, 'sources', `${name}.txt`));
      sources.set(name, read && { ...read, plain: plain(read.text) });
    }
    return sources.get(name);
  };
  const touched = new Set();
  const issues = list('issues');
  issues.forEach((issue, i) => {
    const where = `issue ${issue.n ?? i + 1}`;
    if (issue.n !== i + 1) problems.push(`${where}: "n" counts from 1 in order: this is number ${i + 1}`);
    for (const key of ['issue', 'why', 'recommendation']) if (typeof issue[key] !== 'string' || !issue[key].trim()) problems.push(`${where}: "${key}" is missing`);
    const pages = Array.isArray(issue.pages) && issue.pages.length ? issue.pages : (problems.push(`${where}: "pages" lists the page or pages, or "every page" for a shared part`), []);
    for (const page of pages) {
      if (page === 'every page') continue;
      if (typeof page !== 'string' || !page.startsWith('/')) problems.push(`${where}: a page is a path starting with /, or "every page": ${page}`);
      else if (sitePages && !sitePages.has(pathKey(page))) problems.push(`${where}: ${page} is not a built page of the plan`);
      else touched.add(pathKey(page));
    }
    const rules = Array.isArray(issue.rules) && issue.rules.length ? issue.rules : (problems.push(`${where}: "rules" lists the rule or rules it rests on, each quoted from a saved source`), []);
    rules.forEach((rule, j) => {
      const label = `${where}, rule ${j + 1}`;
      if (!rule.cite) problems.push(`${label}: "cite" names the instrument and section, or the guidance`);
      if (!KINDS.includes(rule.kind)) problems.push(`${label}: "kind" is "law" or "guidance"`);
      if (typeof rule.source !== 'string' || !rule.source) return problems.push(`${label}: "source" names a file in legal/sources/`);
      if (typeof rule.quote !== 'string' || !rule.quote.trim()) return problems.push(`${label}: "quote" is missing`);
      const quote = rule.quote.trim();
      if (quote.length < QUOTE.min) problems.push(`${label}: the quote is too short to carry a rule: "${quote}"`);
      if (quote.length > QUOTE.max) problems.push(`${label}: the quote is longer than three sentences: quote the words the rule rests on`);
      const saved = source(rule.source);
      if (!saved) return problems.push(`${label}: no legal/sources/${rule.source.replace(/\.txt$/, '')}.txt (save it with npm run legal:source)`);
      if (!saved.header.address || !DATE.test(saved.header.read ?? '')) return problems.push(`${label}: legal/sources/${rule.source} has no address and date: save it with npm run legal:source`);
      if (DATE.test(report.checked ?? '')) {
        const age = daysBetween(saved.header.read, report.checked);
        if (age < 0 || age > 1) problems.push(`${label}: ${rule.source} was read ${saved.header.read}, not for this pass (${report.checked}): fetch it again`);
      }
      if (!saved.plain.includes(plain(quote))) problems.push(`${label}: quote not found in ${rule.source}: "${quote.length > 120 ? `${quote.slice(0, 117)}...` : quote}"`);
    });
  });

  const notVerified = list('notVerified');
  notVerified.forEach((entry, i) => {
    if (!entry.concern || !entry.why) problems.push(`not verified ${i + 1}: needs "concern" and "why" (what a source would need to say, or why none was found)`);
  });

  // The person reads report.md and replies by number: it has to say what report.json says.
  const mdFile = join(legal, 'report.md');
  if (!existsSync(mdFile)) problems.push('no legal/report.md: the person reads the issues there');
  else {
    const lines = readFileSync(mdFile, 'utf8').split('\n');
    const first = lines.find((line) => line.trim());
    if (!/not legal advice/i.test(first ?? '')) problems.push('report.md: its first line says plainly that it is not legal advice and raises concerns only');
    for (let n = 1; n <= issues.length; n++) if (!lines.some((line) => new RegExp(`^#{2,3} ${n}\\.\\s`).test(line))) problems.push(`report.md: no heading for issue ${n} ("## ${n}. ...")`);
    if (lines.some((line) => /^#{2,3} \d+\.\s/.test(line) && Number(/(\d+)\./.exec(line)[1]) > issues.length)) problems.push(`report.md has more numbered issues than report.json (${issues.length})`);
    if (notVerified.length && !lines.some((line) => /^#{2,3} not verified/i.test(line))) problems.push('report.md: the concerns that could not be sourced go under a "## Not verified" heading at the end');
    lines.forEach((line, i) => {
      // The first line, and a source's title beside its address, may say these words.
      if (line === first || line.includes('://')) return;
      const said = line.replace(/"[^"]*"|“[^”]*”/g, '');
      const verdict = VERDICT.exec(said);
      if (verdict) problems.push(`report.md line ${i + 1}: "${verdict[0]}": the report raises concerns, and never says the site complies or breaks the law`);
    });
  }
  return { problems, issues: issues.length, sources: [...sources.values()].filter(Boolean).length, notVerified: notVerified.length, pages: touched.size };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log('usage: node scripts/check-legal.mjs [--project <folder>]   every quote in legal/report.json is in its saved source, and the report has its shape');
    process.exit(0);
  }
  const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
  const { problems, issues, sources, notVerified, pages } = checkLegal(resolve(option('--project') ?? '.'));
  if (problems.length) {
    console.error(`check-legal: ${problems.length} problem${problems.length === 1 ? '' : 's'}\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`check-legal: ok. ${issues} issue${issues === 1 ? '' : 's'} on ${pages} page${pages === 1 ? '' : 's'}, ${sources} source${sources === 1 ? '' : 's'} quoted, ${notVerified} not verified.`);
}
