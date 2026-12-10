#!/usr/bin/env node
/**
 * One section of the template's docs, by its heading, so an agent reads the section it needs rather than a whole doc,
 * or greps for a line number and prints a range. A type the library declares (SiteSettings, Business) prints as
 * declared, with its comments: the shape data.ts, related.ts and business.ts follow, without the source around it.
 *
 *   node scripts/docs.mjs [<heading> | <doc> | <doc>: <heading> | <Type>] ...
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const PROJECT = resolve(here, '..');

export const HELP = `usage: npm run -s docs -- [<heading> | <doc> | "<doc>: <heading>" | <Type>] ...
Prints each section named, from its heading to the next heading of its level or above (its sub-sections with it), from
docs/components.md, docs/capture.md and docs/token-contract.md. Several names print in turn.
  <heading>  matched whole, then as a heading's start, then anywhere in one; case and leading #s don't matter. A heading
             several docs have prints from each; a name several headings start with lists them: name one.
  <doc>      components, capture or token-contract: its opening, then its headings.
  <doc>: <heading>  that doc's heading only ("components: Rules").
  <Type>     a type the library declares (SiteSettings, RelatedSettings, Business, EnquiryFormSettings, NavItem): its
             declaration and comments, from src/lib/ or src/components/.
  none       every doc's headings.`;

/** Each doc: name -> { file, lines }. */
export function readDocs(folder = join(PROJECT, 'docs')) {
  const docs = new Map();
  if (!existsSync(folder)) return docs;
  for (const name of readdirSync(folder).filter((file) => file.endsWith('.md')).sort()) {
    docs.set(name.slice(0, -3), { file: join(folder, name), lines: readFileSync(join(folder, name), 'utf8').split('\n') });
  }
  return docs;
}

/** A doc's headings, outside code blocks: { at, level, text }. */
export function headingsOf(lines) {
  const found = [];
  let fenced = false;
  lines.forEach((line, at) => {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const match = !fenced && /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (match) found.push({ at, level: match[1].length, text: match[2] });
  });
  return found;
}

/** The section under a heading: to the next heading of its level or above. */
function sectionAt(lines, heads, head) {
  const next = heads.find((other) => other.at > head.at && other.level <= head.level);
  return lines.slice(head.at, next ? next.at : undefined).join('\n').trimEnd();
}

const plain = (text) => text.replace(/^#+\s*/, '').trim().toLowerCase();

/** The headings a name matches, in each doc: whole first, then as a start, then anywhere. */
export function match(name, docs) {
  const [, docName, rest] = /^([\w-]+):\s*(.+)$/.exec(name) ?? [];
  const pool = [...docs].filter(([doc]) => !docName || doc === docName.toLowerCase());
  const want = plain(docName && pool.length ? rest : name);
  const all = pool.flatMap(([doc, { lines }]) => {
    const heads = headingsOf(lines);
    return heads.map((head) => ({ doc, head, heads, lines }));
  });
  const tiers = [(text) => text === want, (text) => text.startsWith(want), (text) => text.includes(want)];
  for (const [tier, test] of tiers.entries()) {
    const hits = all.filter(({ head }) => test(plain(head.text)));
    if (hits.length) return { exact: tier === 0, hits };
  }
  return { exact: false, hits: [] };
}

/** A doc's opening (before its first second-level heading) and its headings. */
export function outline(doc, { lines }) {
  const heads = headingsOf(lines);
  const first = heads.find((head) => head.level > 1);
  const opening = lines.slice(0, first ? first.at : undefined).join('\n').trimEnd();
  const list = heads.filter((head) => head.level > 1).map((head) => `${'  '.repeat(head.level - 2)}- ${head.text}`);
  return `${opening}\n\nIts headings (npm run -s docs -- "${doc}: <heading>"):\n${list.join('\n')}`;
}

function filesUnder(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return filesUnder(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

/** A type's declaration and the comment above it, from the library's source: { file, text }, or null. */
export function typeOf(name, folders = [join(PROJECT, 'src/lib'), join(PROJECT, 'src/components')]) {
  if (!/^[A-Z]\w*$/.test(name)) return null;
  const opening = new RegExp(`^(export\\s+)?(interface|type)\\s+${name}\\b`);
  for (const file of folders.flatMap(filesUnder)) {
    const lines = readFileSync(file, 'utf8').split('\n');
    const at = lines.findIndex((line) => opening.test(line));
    if (at === -1) continue;
    let start = at;
    if (/\*\/\s*$/.test(lines[at - 1] ?? '')) {
      start = at - 1;
      while (start > 0 && !/^\s*\/\*\*?/.test(lines[start])) start--;
    }
    let end = at;
    if (/\{\s*$/.test(lines[at])) {
      while (end < lines.length - 1 && !/^[}\]]/.test(lines[end])) end++;
    } else {
      while (end < lines.length - 1 && !/;\s*$/.test(lines[end])) end++;
    }
    return { file, text: lines.slice(start, end + 1).join('\n') };
  }
  return null;
}

/** What `docs` prints for each name: { out, failed }. */
export function lookUp(names, { docs = readDocs(), folders } = {}) {
  const out = [];
  let failed = false;
  if (!names.length) {
    for (const [doc, { lines }] of docs) out.push(`==== ${doc} ====\n${headingsOf(lines).filter((head) => head.level > 1).map((head) => `${'  '.repeat(head.level - 2)}- ${head.text}`).join('\n')}`);
    return { out: out.join('\n\n'), failed };
  }
  for (const name of names) {
    const doc = name.toLowerCase().replace(/\.md$/, '');
    if (docs.has(doc)) {
      out.push(`==== docs/${doc}.md ====\n\n${outline(doc, docs.get(doc))}`);
      continue;
    }
    const found = match(name, docs);
    if (!found.exact) {
      const type = folders ? typeOf(name, folders) : typeOf(name);
      if (type) {
        out.push(`==== ${name} (${relative(PROJECT, type.file)}) ====\n\n${type.text}`);
        continue;
      }
    }
    if (!found.hits.length) {
      out.push(`docs: no heading or type "${name}". npm run -s docs lists the headings.`);
      failed = true;
    } else if (!found.exact && found.hits.length > 1) {
      out.push(`docs: "${name}" starts or is in ${found.hits.length} headings; name one:\n${found.hits.map(({ doc, head }) => `  ${doc}: ${head.text}`).join('\n')}`);
      failed = true;
    } else {
      for (const { doc, head, heads, lines } of found.hits) out.push(`==== docs/${doc}.md ====\n\n${sectionAt(lines, heads, head)}`);
    }
  }
  return { out: out.join('\n\n'), failed };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const names = process.argv.slice(2);
  if (names.includes('--help') || names.includes('-h')) {
    console.log(HELP);
    process.exit(0);
  }
  const { out, failed } = lookUp(names);
  console.log(out);
  process.exit(failed ? 1 : 0);
}
