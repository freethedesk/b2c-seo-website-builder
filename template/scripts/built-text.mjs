#!/usr/bin/env node
/**
 * Writes what a visitor reads on the built site, page by page, so the fact check reads words and not markup. The
 * pages are read by the same reader as the capture, so both sides of a comparison are in one format.
 *
 *   node scripts/built-text.mjs [--root <build>]     default out/. Writes .built/
 *
 *   .built/index.json         each page's path and its text file
 *   .built/pages/<name>.txt   what the page says that most pages do not, and its structured data
 *   .built/shared.txt         the lines most pages carry (header, footer, panels), once
 *   .built/pairs/<name>.txt   a page of the plan beside the original pages its words come from (its `from`), so a
 *                             claim and its source are read in one file. An original page is printed once, in the
 *                             first pair that names it; `pairs/index.txt` gives the order
 *   .built/pairs/copies.txt   the pages carried mostly word for word (three in five of their body words in sentences
 *                             their sources hold), left out of the index, each with only its sentences that are not
 *   .built/figures.txt        every phone, email, price, percentage, year and duration on the plan's pages that no
 *                             captured page holds as written: each is for the fact check to settle
 *
 * A preview's stubs (plan.json pages with "stub": true) say nothing of the business and are left out.
 *
 *   --new          only the new and changed pages: a page carried from a preview (`carried`) with nothing to change
 *                  (no `revise`) and the same words as at the last check was checked then, so it leaves the index, the
 *                  copies and figures.txt. One whose words changed since is read again
 *   --changed      only the pages whose words changed since the last check: after a change to a site already checked,
 *                  such as the build's look or the legal pass. It says whether the shared lines changed
 *   --checked      records these words as the last check's (.built/checked.json), for a later --new or --changed to
 *                  compare with. No other run moves them: without a record, the last run's .built/pages/ stand in
 *   --parts <n>    more than n pages to check: split them into parts of n at most, each read by its own fact check.
 *                  .built/pairs/part-<k>.txt lists a part's pairs, its copies' sentences and its pages' figures
 *   --project <folder>   the project (default: the folder this script is in)
 *
 * A page's words are the same when it has the same lines, in any order, leaving aside the lines every page shares
 * (as checked or now): a shared part that moved, or a line that came to be shared, changes no page.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as cheerio from 'cheerio';

import { readPage, renderShared, renderText, sharedLines } from './capture/read.mjs';
import { namedSources, sourceName } from './capture/sources.mjs';

const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const project = resolve(option('--project') ?? fileURLToPath(new URL('..', import.meta.url)));
if (process.argv.includes('--help')) {
  console.log('usage: node scripts/built-text.mjs [--root <build>] [--new | --changed] [--checked] [--parts <n>]   writes .built/ from the built site (default out/)');
  process.exit(0);
}
const root = resolve(project, option('--root') ?? 'out');
const onlyNew = process.argv.includes('--new');
const onlyChanged = process.argv.includes('--changed');
const record = process.argv.includes('--checked');
const partSize = Number(option('--parts')) || 0;
if (!existsSync(root)) {
  console.error(`built-text: no build at ${root} (run: npm run build)`);
  process.exit(2);
}
const walk = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]));
const SKIP = /^(404|_not-found)(\/|\.html|$)/;
const planFile = join(project, 'plan.json');
const plan = existsSync(planFile) ? JSON.parse(readFileSync(planFile, 'utf8')) : null;
const key = (path) => decodeURI(path).replace(/\/+$/, '') || '/';
const stubs = new Set((plan?.pages ?? []).filter((page) => page.stub).map((page) => key(page.path)));
const pathOfFile = (file) => `/${relative(root, file).split('\\').join('/')}`.replace(/\/index\.html$/, '/');
const files = walk(root).filter((file) => file.endsWith('.html') && !relative(root, file).startsWith('_next') && !SKIP.test(relative(root, file)) && !stubs.has(key(pathOfFile(file))));

const base = 'https://built.invalid';
const pages = files.map((file) => {
  const path = pathOfFile(file);
  // A carousel's second run of cards is a copy for the loop, marked `inert`: a visitor reads each card once.
  const whole = cheerio.load(readFileSync(file, 'utf8'));
  whole('[inert]').remove();
  const html = whole.html();
  const { $, words, ...page } = readPage(html, `${base}${path}`);
  const data = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1].trim());
  return { path, url: `${base}${path}`, data, ...page };
}).sort((a, b) => a.path.localeCompare(b.path));

const out = join(project, '.built');
// Each page's words at the last check, and the shared lines: as recorded (--checked), else as the last run wrote them.
const CHECKED = join(out, 'checked.json');
const recorded = existsSync(CHECKED) ? readFileSync(CHECKED, 'utf8') : null;
const before = new Map();
let sharedBefore = '';
if (recorded) {
  const last = JSON.parse(recorded);
  for (const [path, text] of Object.entries(last.pages ?? {})) before.set(key(path), text);
  sharedBefore = last.shared ?? '';
} else {
  if (existsSync(join(out, 'index.json'))) {
    for (const [path, file] of Object.entries(JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')))) {
      if (existsSync(join(out, file))) before.set(key(path), readFileSync(join(out, file), 'utf8'));
    }
  }
  sharedBefore = existsSync(join(out, 'shared.txt')) ? readFileSync(join(out, 'shared.txt'), 'utf8') : '';
}
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'pages'), { recursive: true });
const shared = sharedLines(pages);
const index = {};
const texts = new Map(); // path -> the page's text, for the pairs
const tidy = (text) => text.replaceAll(base, '').replace(/^url: $/m, 'url: /');
for (const page of pages) {
  const name = page.path === '/' ? 'home' : page.path.replace(/^\/|\/$/g, '').replace(/[^A-Za-z0-9._-]+/g, '-');
  const data = page.data.length ? `\n## Structured data\n${page.data.join('\n')}\n` : '';
  const text = tidy(renderText(page, page.url, shared)) + data;
  writeFileSync(join(out, 'pages', `${name}.txt`), text);
  index[page.path] = `pages/${name}.txt`;
  texts.set(key(page.path), { name, text });
}
const sharedText = shared.size ? tidy(renderShared(pages, shared, 'the built site')) : '';
if (sharedText) writeFileSync(join(out, 'shared.txt'), sharedText);
// The plan's pages the fact check reads: not a stub; with --new not a carried page left as it was; with --changed
// not a page whose words are as they were at the last check.
const furniture = new Set([...sharedBefore.split('\n'), ...sharedText.split('\n')]);
const sharedNote = /^The lines most of the site's pages share/;
const linesOf = (text, leave = new Set()) => {
  const counts = new Map();
  for (const line of text.split('\n')) {
    if (!line.trim() || /^--- .* ---$/.test(line) || sharedNote.test(line) || leave.has(line)) continue;
    counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  return counts;
};
const sameLines = (a, b, leave) => {
  const [x, y] = [linesOf(a, leave), linesOf(b, leave)];
  return x.size === y.size && [...x].every(([line, n]) => y.get(line) === n);
};
const same = (page) => {
  const [was, now] = [before.get(key(page.path)), texts.get(key(page.path))?.text];
  return was === undefined || now === undefined ? was === now : sameLines(was, now, furniture);
};
const unchanged = (page) => page.carried && !page.revise && same(page);
const checked = (plan?.pages ?? []).filter((page) => !page.stub && !(onlyNew && unchanged(page)) && !(onlyChanged && same(page)));
const changed = onlyNew ? checked.filter((page) => page.carried && !page.revise && texts.has(key(page.path))).length : 0;
if (record || recorded) {
  const pagesNow = Object.fromEntries(pages.map((page) => [page.path, texts.get(key(page.path)).text]));
  const note = 'Each page\'s words and the shared lines as the last fact check had them (npm run built-text -- --checked): --new and --changed compare with these.';
  writeFileSync(CHECKED, record ? `${JSON.stringify({ note, pages: pagesNow, shared: sharedText }, null, 1)}\n` : recorded);
}
writeFileSync(join(out, 'index.json'), `${JSON.stringify(index, null, 1)}\n`);
// Each page of the plan beside its sources. With --parts, an original is printed once in each part that names it.
const partOf = new Map(checked.filter((page) => texts.has(key(page.path))).map((page, at) => [page.path, partSize ? Math.floor(at / partSize) + 1 : 1]));
let pairs = 0;
const captureIndex = join(project, 'capture', 'index.json');
if (plan && existsSync(captureIndex)) {
  const captured = JSON.parse(readFileSync(captureIndex, 'utf8')).pages ?? {};
  // A source with no address (the owner's answers, the Google profile) is capture/<name>.txt.
  const named = namedSources(join(project, 'capture'));
  mkdirSync(join(out, 'pairs'), { recursive: true });
  const printed = new Map(); // a part and an original's address -> the pair that printed it
  const order = [];
  const copies = [];
  for (const page of checked) {
    const built = texts.get(key(page.path));
    if (!built) continue;
    const part = partOf.get(page.path);
    const parts = [`# ${page.path}: the new page, then each original page its words come from\n`, '===== THE NEW PAGE =====', built.text.trim(), ''];
    let sources = '';
    for (const address of page.from ?? []) {
      const file = captured[address] ?? named.get(sourceName(address));
      if (file && existsSync(join(project, 'capture', file))) sources += `\n${readFileSync(join(project, 'capture', file), 'utf8')}`;
      if (!file || !existsSync(join(project, 'capture', file))) parts.push(`===== THE ORIGINAL: ${address} (not in the capture) =====`, '');
      else if (printed.has(`${part} ${address}`)) parts.push(`===== THE ORIGINAL: ${address}: printed in pairs/${printed.get(`${part} ${address}`)}.txt (capture/${file}) =====`, '');
      else {
        printed.set(`${part} ${address}`, built.name);
        parts.push(`===== THE ORIGINAL: ${address} (capture/${file}) =====`, readFileSync(join(project, 'capture', file), 'utf8').trim(), '');
      }
    }
    if (!(page.from ?? []).length) parts.push('===== NO ORIGINAL PAGE: the plan gives this page no source =====', '');
    writeFileSync(join(out, 'pairs', `${built.name}.txt`), `${parts.join('\n')}\n`);
    const copy = sources && copied(built.text, sources);
    if (copy) copies.push({ path: page.path, lines: [`## ${page.path} (pairs/${built.name}.txt): ${copy.same} of ${copy.lines} sentences word for word. The rest:`, ...copy.rest.map((line) => `  ${line}`), ''] });
    else order.push({ path: page.path, line: `pairs/${built.name}.txt   ${page.path}` });
    pairs++;
  }
  writeFileSync(join(out, 'pairs', 'index.txt'), `${order.map((entry) => entry.line).join('\n')}\n`);
  if (copies.length) writeFileSync(join(out, 'pairs', 'copies.txt'), `# Pages carried word for word: read only the sentences listed under each\n\n${copies.flatMap((entry) => entry.lines).join('\n')}\n`);
  pairs = { order, copies, text: `${order.length} pairs in .built/pairs/${copies.length ? `, ${copies.length} copies in pairs/copies.txt` : ''}` };
}
const figures = writeFigures();
const partCount = pairs && partSize ? writeParts(pairs, figures ?? []) : 0;
console.log(
  `built-text: ${pages.length} pages -> .built/${shared.size ? ' (shared lines in .built/shared.txt)' : ''}${pairs ? `, ${pairs.text}` : ''}` +
    `${figures === null ? '' : `, ${figures.length} figures not in the capture (.built/figures.txt)`}` +
    `${onlyNew ? `, ${(plan?.pages ?? []).filter((page) => !page.stub).length - checked.length} carried pages left out (--new)${changed ? `, ${changed} carried pages read again: their words changed` : ''}` : ''}` +
    `${onlyChanged ? `, ${checked.length} pages changed since the last check (--changed), ${sameLines(sharedText, sharedBefore) ? 'the shared lines as they were' : 'the shared lines changed'}` : ''}` +
    `${record ? ', recorded as checked' : ''}` +
    `${partSize ? (partCount > 1 ? `. ${partCount} parts: .built/pairs/part-1.txt to part-${partCount}.txt` : '. One part: no split') : ''}`,
);

/**
 * The pages to check in parts of `partSize` at most, in the plan's order: each part's pairs, its copies' sentences
 * and its pages' figures in .built/pairs/part-<k>.txt. Figures on the shared lines go with part 1.
 */
function writeParts({ order, copies }, found) {
  const count = Math.max(0, ...partOf.values());
  if (count < 2) return count;
  for (let part = 1; part <= count; part++) {
    const mine = new Set([...partOf].filter(([, at]) => at === part).map(([path]) => path));
    const lines = [
      `# Part ${part} of ${count}: read these pages, and nothing of the other parts${part === 1 ? '. Part 1 also reads what every page shares' : ''}`,
      '',
      '## Pairs: each new page beside its sources',
      ...order.filter((entry) => mine.has(entry.path)).map((entry) => entry.line),
      '',
      '## Copies: only the sentences their sources do not hold',
      '',
      ...copies.filter((entry) => mine.has(entry.path)).flatMap((entry) => entry.lines),
      '## Figures no captured page holds as written',
      ...found.filter((entry) => mine.has(entry.path) || (part === 1 && entry.path === '(shared lines)')).map((entry) => entry.line),
      '',
    ];
    writeFileSync(join(out, 'pairs', `part-${part}.txt`), lines.join('\n'));
  }
  return count;
}

/** Case, quotes, dashes and spacing never decide a match (as check-claims.mjs). */
function plain(text) {
  return text.toLowerCase().replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.;:!?)])/g, '$1').trim();
}

/** The lines of a page's `--- main ---` section (up to its links, alts and data), each without its tag. */
function bodyLines(text) {
  const main = (text.split('--- main ---')[1] ?? '').split(/^(?:--- |## )/m)[0];
  return main.split('\n').map((line) => line.replace(/^\[[a-z0-9]+\]\s*/, '').trim()).filter(Boolean);
}

/** A sentence as bare words: case, punctuation and spacing never decide a match. */
function bare(text) {
  return plain(text).replace(/[^a-z0-9$%']+/g, ' ').trim();
}

/**
 * Whether the sources hold a sentence: word for word once punctuation is set aside, or nearly (four in five of its
 * three-word runs) where the passage it matches has the same figures and the same number of negatives, so a typo or a
 * dash fixed is no change and a "not" dropped or a figure changed is.
 */
function held(sentence, source) {
  const words = bare(sentence);
  if (!words || source.text.includes(words)) return true;
  const list = words.split(' ');
  if (list.length < 6) return false;
  const runs = list.slice(2).map((word, i) => `${list[i]} ${list[i + 1]} ${word}`);
  const at = runs.map((run) => source.runs.get(run)).filter((position) => position !== undefined).sort((a, b) => a - b);
  if (at.length / runs.length < 0.8) return false;
  const middle = at[Math.floor(at.length / 2)];
  const near = at.filter((position) => Math.abs(position - middle) <= list.length * 2);
  // A few words either side, so a negative just before the first matched run ("do not | offer refunds") counts.
  const passage = source.list.slice(Math.max(0, near[0] - 3), near[near.length - 1] + 6).join(' ');
  const figures = (text) => text.match(/\d[\d.]*/g) ?? [];
  const negatives = (text) => (text.match(/\b(?:no|not|never|none|nothing|without|cannot|can't|won't|don't|doesn't|isn't|aren't)\b/g) ?? []).length;
  return figures(words).every((figure) => figures(passage).includes(figure)) && negatives(words) === negatives(passage);
}

/**
 * A page is a copy when most of its body words (three in five) sit in sentences its sources hold: the fact check
 * then reads only the sentences they do not.
 */
function copied(text, sources) {
  // A link line (a card, a related page) is the site's furniture, not the page's words.
  const lines = bodyLines(text).filter((line) => !line.includes(' -> '));
  const all = bare(sources);
  const list = all.split(' ');
  // Each three-word run of the sources at its first place, to find the passage a sentence matches.
  const runs = new Map();
  list.slice(2).forEach((word, i) => {
    const run = `${list[i]} ${list[i + 1]} ${word}`;
    if (!runs.has(run)) runs.set(run, i);
  });
  const source = { text: all, list, runs };
  const count = (words) => words.split(/\s+/).length;
  let total = 0;
  let same = 0;
  let sentences = 0;
  const rest = [];
  for (const line of lines) {
    for (const sentence of line.split(/(?<=[.!?])\s+(?=["'(A-Z0-9])/)) {
      sentences++;
      total += count(sentence);
      if (held(sentence, source)) same += count(sentence);
      else rest.push(sentence);
    }
  }
  return total >= 80 && same / total >= 0.6 ? { lines: sentences, same: sentences - rest.length, rest, share: same / total } : null;
}

/** Figures a customer could hold the business to that no captured page or named source holds as written: each { path, line }. */
function writeFigures() {
  const captureDir = join(project, 'capture');
  const pagesDir = join(captureDir, 'pages');
  if (!plan || !existsSync(captureDir)) return null;
  const captured = (existsSync(pagesDir) ? readdirSync(pagesDir).filter((name) => name.endsWith('.txt')).map((name) => join(pagesDir, name)) : [])
    .concat(readdirSync(captureDir).filter((name) => name.endsWith('.txt')).map((name) => join(captureDir, name)))
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');
  // A shop's saved feed (capture/shop/*.json) holds its prices as numbers and its lists' names.
  const shopDir = join(project, 'capture', 'shop');
  const feed = existsSync(shopDir) ? readdirSync(shopDir).filter((name) => name.endsWith('.json')).map((name) => readFileSync(join(shopDir, name), 'utf8')).join('\n') : '';
  const feedPrices = new Set([...feed.matchAll(/"(?:price\w*|compare\w*)"\s*:\s*"?(\d+(?:\.\d+)?)/gi)].map((match) => `$${Number(match[1])}`));
  const haystack = plain(`${captured}\n${feed}`);
  const digits = new Set([...captured.matchAll(/[+(\d][\d ()+-]{7,}\d/g)].map((match) => match[0].replace(/\D/g, '').replace(/^61/, '0')));
  const money = (text) => text.replace(/\$\s+/g, '$').replace(/(\d),(\d{3})/g, '$1$2').replace(/\.00\b/g, '');
  const moneyText = money(haystack);
  // A figure keeps the spaces and the "+" inside it: "4 + weeks", "4+ weeks" and "4+weeks" are one figure, as are
  // "10 %" and "10%".
  const tight = (text) => text.replace(/(\d)\s*\+\s*/g, '$1+').replace(/(\d\+?)\s+(?=[a-z%])/g, '$1');
  const tightText = tight(haystack);
  const KINDS = [
    ['phone', /(?:\+61\s?|\(?0)[2-478]\)?(?:[\s-]?\d){8}\b|\b1[38]00(?:[\s-]?\d){6}\b|\b13(?:[\s-]?\d){4}\b/g, (f) => digits.has(f.replace(/\D/g, '').replace(/^61/, '0'))],
    ['email', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, (f) => haystack.includes(plain(f))],
    ['price', /\$\s?\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\$\s?\d+(?:\.\d{2})?/g, (f) => moneyText.includes(money(plain(f))) || feedPrices.has(`$${Number(f.replace(/[$,\s]/g, ''))}`)],
    ['percentage', /\b\d+(?:\.\d+)?\s?%/g, (f) => tightText.includes(tight(plain(f))) || haystack.includes(plain(f).replace(/\s?%/, ' per cent'))],
    ['year', /\b(?:19[5-9]\d|20[0-4]\d)\b/g, (f) => haystack.includes(f)],
    ['duration', /\b\d+(?:\s?\+)?\s?(?:minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|yrs?)\b/gi, (f) => tightText.includes(tight(plain(f)))],
  ];
  const found = [];
  const pagesOfPlan = checked.map((entry) => [entry.path, texts.get(key(entry.path))?.text]).filter(([, text]) => text);
  if (existsSync(join(out, 'shared.txt'))) pagesOfPlan.push(['(shared lines)', readFileSync(join(out, 'shared.txt'), 'utf8')]);
  for (const [path, text] of pagesOfPlan) {
    const seen = new Set();
    for (const whole of bodyLines(text).concat(text.split('\n').filter((line) => /^description: /.test(line)))) {
      // A link's target and any address are no figures.
      const line = whole.replace(/ -> \S+$/, '').replace(/https?:\/\/\S+/g, '');
      for (const [kind, pattern, held] of KINDS) {
        for (const match of line.matchAll(pattern)) {
          const figure = match[0].trim();
          if (seen.has(`${kind}:${figure}`) || held(figure)) continue;
          seen.add(`${kind}:${figure}`);
          found.push({ path, line: `${path}   ${kind} "${figure}"   in: ${line.length > 160 ? `${line.slice(0, 157)}...` : line}` });
        }
      }
    }
  }
  writeFileSync(
    join(out, 'figures.txt'),
    `# Figures on the new pages that nothing in the capture holds as written (capture/pages, capture/*.txt)\n# Each is a finding, or a figure the source gives another way (settle it from the pair)\n\n${found.map((entry) => entry.line).join('\n')}\n`,
  );
  return found;
}
