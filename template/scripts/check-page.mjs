#!/usr/bin/env node
/**
 * Checks page files on their own, without a build, so a writer can check a page while others are still writing. The
 * build checks the whole site after (docs/components.md, "What fails the build").
 */
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import matter from 'gray-matter';
import { marked } from 'marked';

import { capturedLinks, linkKey } from './capture/links.mjs';

/** The suburbs one paragraph, list or line may name: the home page's map sentence names ten at most. */
export const MOST_AREAS = 10;
/** A service page's main body: at least this many words (write.md, "Length"); no upper limit is checked. */
export const SERVICE_FLOOR = 200;
/** The check a plan gives a shop's listing pages: the products straight under the hero, the text under them. */
export const LISTING = 'listing-intro-above-grid';
export const HELP = `usage: npm run check:page -- <file.md> [<file.md> ...]
Checks page files without building, so a writer can check a page while others write theirs. Several files at once.
A file that is not a page (data.ts) is skipped: npm run typecheck checks it. For each page:
  - a page of kind service is in src/content/services/, an article in src/content/articles/, any other in
    src/content/pages/;
  - its frontmatter passes the content contract (npm run -s docs -- "The content contract"): a key it does not list fails;
  - every body h2 has an id, and \`sections\` lists them in the body's order; each photo's \`section\` and each block's
    \`after\` names a body h2 (or \`after: hero\`);
  - a listing page (its plan checks list ${LISTING}) shows its products straight under the hero: its first block
    \`after: hero\` is the custom block that lists them, and its text goes under them;
  - every photo, badge and person's image has an alt; each file is named /images/<file> or /resources/<file>, and is in
    public/ or the capture;
  - every link to a page goes to a page of the plan, not to an address the plan redirects;
  - its path is a page of the plan;
  - its \`action\` is the plan's: to a page that is not a stub, or a link the capture holds;
  - metaTitle is 60 characters at most, metaDescription 155; the h1 is not empty;
  - every body section has an h2: no words before the first;
  - a service page's main body (the sections under its headings; not its questions, blocks or form) has
    ${SERVICE_FLOOR} words at least, and one picture besides the hero; its first section, the headline, holds a price
    or a list (what's included);
  - no list of suburbs: no paragraph, list or line names more than ${MOST_AREAS} of the suburbs plan.json's serviceArea
    claims, and no service-area block, except on the original's own areas page (serviceArea.areasPage). Google's
    spam policies name blocks of text listing the places a page tries to rank for as keyword stuffing;
  - the map or area sentence names each of plan.json's serviceArea places once;
  - no fact only in a folded answer: a price, fee, time, warranty or claimed suburb in an FAQ answer is on the page
    too (the hero, the body or a block), since the answers are folded;
  - no dangerous HTML in its text (a script, a frame, code run on a click, hidden content, a meta or form tag): it is
    most likely from a hacked original site, so remove it and append a line to .handoff/site-findings.md. Ordinary
    formatting passes, but write links, bold, line breaks and tables in Markdown.
The build checks the whole site afterwards (npm run -s docs -- "What fails the build").`;
export const WRITE_TO = { metaTitle: 60, metaDescription: 155 };
const key = (path) => path.split('#')[0].split('?')[0].replace(/(.)\/$/, '$1');
const FILE = /^\/(images|resources)\//;
/** Where each kind's file lives under src/content/; any other kind is in pages/. */
const FOLDER = { service: 'services', article: 'articles' };

/**
 * `plan` may be null; `links` are the capture's web addresses (capture/links.mjs), null with no capture; `rawHtml`,
 * src/lib/raw-html.ts, finds the dangerous tags the build refuses.
 */
export function checkPage({ file, raw, schemas, plan, fileExists, links = null, rawHtml = null }) {
  const problems = [];
  const folder = basename(dirname(file));
  const { data, content } = matter(raw);
  // The folder first: a service checked as a fixed page would only report keys that are right.
  const pages = new Map((plan?.pages ?? []).map((page) => [key(page.path), page]));
  const planned = typeof data.path === 'string' ? pages.get(key(data.path)) : undefined;
  // A preview's stub is a plain page wherever its real page will live.
  if (planned && !planned.stub && (FOLDER[planned.kind] ?? 'pages') !== folder) {
    return [`a page of kind "${planned.kind}" belongs in src/content/${FOLDER[planned.kind] ?? 'pages'}/`];
  }
  const schema = { services: schemas.serviceSchema, articles: schemas.articleSchema }[folder] ?? schemas.pageSchema;
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const at = issue.path.join('.');
      const keys = issue.keys?.length ? `: ${issue.keys.join(', ')}` : '';
      problems.push(`frontmatter${at ? ` "${at}"` : ''}: ${issue.message}${keys}`);
    }
    return problems;
  }
  const d = parsed.data;
  const html = marked.parse(content, { async: false });

  const ids = [...html.matchAll(/<h([23])[^>]*\sid="([^"]+)"/g)].map((match) => ({ level: match[1], id: match[2] }));
  const h2 = new Set(ids.filter((heading) => heading.level === '2').map((heading) => heading.id));
  const bare = [...html.matchAll(/<h2(?![^>]*\sid=)[^>]*>(.*?)<\/h2>/g)].map((match) => match[1].replace(/<[^>]+>/g, ''));
  for (const heading of bare) problems.push(`body: the heading "${heading}" has no id: write it as <h2 id="...">`);
  if (d.sections) {
    for (const heading of ids) if (heading.level === '2' && !d.sections.includes(heading.id)) problems.push(`sections: the body's h2 #${heading.id} is not listed`);
    const order = ids.map((heading) => heading.id).filter((id) => d.sections.includes(id));
    if (order.join() !== d.sections.join()) problems.push(`sections: the body has ${order.join(', ') || 'none of them'}; the frontmatter lists ${d.sections.join(', ')}`);
  } else if (h2.size) {
    problems.push(`sections: list the body's section ids in order (${[...h2].join(', ')})`);
  }
  for (const photo of d.photos) if (!h2.has(photo.section)) problems.push(`photos: ${photo.file} names no body section "${photo.section}"`);
  // `after: hero` is the place straight under the hero, before the body.
  for (const block of d.blocks) if (block.after && block.after !== 'hero' && !h2.has(block.after)) problems.push(`blocks: no body section "${block.after}" to put the ${block.type} block after`);
  // A listing page shows its products first: the text under them, never a wall of it above (catalogue.json).
  if (planned?.checks?.includes(LISTING) && d.blocks.some((block) => block.type === 'custom') && d.blocks.find((block) => block.after === 'hero')?.type !== 'custom') {
    problems.push("blocks: a listing page shows its products straight under the hero: give the custom block that lists them `after: hero`, first, and put the page's text under it");
  }

  const photos = [];
  if (d.image) photos.push([d.image, d.imageAlt]);
  for (const photo of d.photos) photos.push([photo.file, photo.alt]);
  for (const block of d.blocks) {
    if (block.type === 'split') photos.push([block.image, block.imageAlt]);
    if (block.type === 'people') for (const person of block.people) if (person.image) photos.push([person.image, person.imageAlt]);
    if (block.type === 'badges') for (const badge of block.items) photos.push([badge.file, badge.alt]);
    if (block.type === 'badges' && block.image) photos.push([block.image, block.imageAlt]);
    if (block.type === 'photos') for (const photo of block.photos) photos.push(typeof photo === 'string' ? [photo, d.alts?.[photo]] : [photo.file, photo.alt ?? d.alts?.[photo.file]]);
  }
  const named = new Set(photos.map(([name]) => name));
  for (const [, , name] of raw.matchAll(/(\]\(|src="|href=")(\/(?:images|resources)\/[^)"\s]+)/g)) named.add(name);
  for (const [name, alt] of photos) if (!alt?.trim()) problems.push(`${name}: no alt text`);
  // The author's face sits beside their name, so it needs no alt; it needs the file.
  if (d.author?.image) named.add(d.author.image);
  for (const name of named) {
    if (!FILE.test(name)) problems.push(`${name}: a photo is named as /images/<file>`);
    else if (!fileExists(decodeURIComponent(name))) problems.push(`${name}: no such file in public/ or the capture`);
  }

  if (plan) {
    const moved = new Map((plan.redirects ?? []).map((redirect) => [key(redirect.from), redirect.to]));
    const links = [...raw.matchAll(/\]\((\/[^)\s]*)\)/g), ...raw.matchAll(/href="(\/[^"]*)"/g), ...raw.matchAll(/^\s*(?:-\s+|href:\s*|link:\s*)["']?(\/[^\s"']*)["']?\s*$/gm)].map((match) => match[1]);
    for (const link of new Set(links)) {
      if (FILE.test(link)) continue;
      if (pages.has(key(link))) continue;
      problems.push(moved.has(key(link)) ? `link ${link}: the plan redirects that address: link to ${moved.get(key(link))}` : `link ${link}: not a page of the plan`);
    }
    if (!planned) problems.push(`path ${d.path}: not a page of the plan`);
  }

  const action = d.action?.href;
  const same = (a, b) => (a && b ? (linkKey(a) ?? key(a)) === (linkKey(b) ?? key(b)) : !a === !b);
  if (planned && !same(planned.action?.href, action)) {
    problems.push(planned.action?.href ? `action: the plan gives the page its own main button ("${planned.action.label}", to ${planned.action.href}): set it as the plan has it` : 'action: the plan gives the page none');
  }
  if (action && /^https?:/.test(action) && links && !links.has(linkKey(action))) problems.push(`action: ${action} is not in the capture: use the business's own link, as the capture has it`);
  if (action?.startsWith('/') && plan && pages.get(key(action))?.stub) problems.push(`action: ${action} is a stub`);

  for (const [field, limit] of Object.entries(WRITE_TO)) if (d[field].length > limit) problems.push(`${field}: ${d[field].length} characters; write to ${limit}`);
  if (!d.h1.trim()) problems.push('h1: empty');
  const [opening, ...sections] = html.replace(/<!--[\s\S]*?-->/g, '').split(/<h2[\s>]/);
  if (opening.replace(/<[^>]+>/g, '').trim()) problems.push('body: words before the first heading, a section without one: give every section an h2');
  if (folder === 'services' && sections.length && !headline(sections[0])) {
    problems.push("body: the first section is the page's headline: its price and what it covers, or what's included as a list and how the price works");
  }
  if (folder === 'services') {
    if (!d.photos.length && !/<img\s/i.test(html)) problems.push('photos: a service page shows one picture in its body besides the hero, of its section\'s subject: the plan\'s photo, or its art');
    const count = bodyWords(html);
    if (count < SERVICE_FLOOR) problems.push(`body: ${count} words under the headings; a service page's main body has ${SERVICE_FLOOR} at least (aim under 600): add plain answers a customer would ask, in general terms`);
  }
  const area = plan?.serviceArea;
  const areasPage = Boolean(area?.areasPage && planned && key(area.areasPage) === key(planned.path));
  if (!areasPage) {
    if (d.blocks.some((block) => block.type === 'service-area')) problems.push('blocks: a service-area block lists suburbs on the original\'s own areas page only (plan.json serviceArea.areasPage): name the areas in the home page\'s map sentence instead');
    const names = [area?.base, ...(area?.claimed ?? []).map((entry) => entry?.name), ...(area?.named ?? [])];
    for (const block of d.blocks) {
      if ((block.type === 'map' || block.type === 'area') && block.text) {
        const twice = placesTwice(block.text, names);
        if (twice.length) problems.push(`blocks: the ${block.type} sentence names ${twice.join(', ')} twice: name each place once, leaving out of "including" any the base or the region's words name`);
      }
    }
    for (const run of suburbRuns(data, content, names)) problems.push(`${run.length} suburbs in one place (${run.slice(0, 4).join(', ')}, ...): ${MOST_AREAS} at most, and those only in the home page's map sentence. A list of places a page tries to rank for is keyword stuffing to Google`);
  }
  for (const { q, facts } of foldedFacts(d, content, [area?.base, ...(area?.claimed ?? []).map((entry) => entry?.name)])) {
    problems.push(`faqs: "${q}" says ${facts.join(', ')}, which the page shows nowhere else: say it on the page too, as a folded answer hides it`);
  }
  if (rawHtml) {
    const above = raw.slice(0, content ? raw.lastIndexOf(content) : raw.length).split('\n').length - 1;
    for (const { line, html, why } of [...rawHtml.rawHtmlInData(data, raw), ...rawHtml.rawHtmlIn(content, above)]) {
      problems.push(`line ${line}: ${html}, ${why}: most likely from a hacked original site. Remove it (a genuine embed is a block, its site in data.ts loads), and append a line to .handoff/site-findings.md for the owner's hand-over, "- <the original page's address>: <what it held>". The build refuses it`);
    }
  }
  return problems;
}

/** A service page's first section sells the job: a price, or a list of what's included. */
export function headline(section) {
  return /<(ul|ol)[\s>]/.test(section) || /[$£€]\s?\d/.test(section.replace(/<[^>]+>/g, ' '));
}

/** The words of a body's sections, its headings left out. `html` is the body as Markdown makes it. */
export function bodyWords(html) {
  const text = html.replace(/<h[1-6][^>]*>[\s\S]*?<\/h[1-6]>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
  return (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’.,-]*/gu) ?? []).length;
}

const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** A fact a buyer decides on, as words: a price, a time, a fee, a warranty. Numbers in words are read as digits. */
const FACT_WORDS = [
  [/\$\s?\d[\d,]*(?:\.\d+)?/g, (m) => m.replace(/[\s,]/g, '')],
  [/\b(\d+(?:\.\d+)?)[\s-]*(minute|min|hour|hr|day|week|month|year)s?\b/g, (m, n, unit) => `${n} ${{ min: 'minute', hr: 'hour' }[unit] ?? unit}${n === '1' ? '' : 's'}`],
  [/\b(\d+(?:\.\d+)?)\s*(?:%|per\s?cent\b)/g, (m, n) => `${n}%`],
  [/\b24\/7\b/g, () => '24/7'],
  [/\bsame[\s-]day\b/g, () => 'same day'],
  [/\bcall[\s-]?out fees?\b/g, () => 'call-out fee'],
  [/\bfree quotes?\b/g, () => 'free quote'],
  [/\bwarrant(?:y|ies)\b/g, () => 'warranty'],
  [/\bguarantee[ds]?\b/g, () => 'guarantee'],
];
const plainWords = (text) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, ' ')
    .replace(new RegExp(`\\b(${NUMBERS.join('|')})\\b`, 'g'), (word) => String(NUMBERS.indexOf(word) + 1));
const factsIn = (text) => {
  const plain = plainWords(text);
  return new Set(FACT_WORDS.flatMap(([pattern, as]) => [...plain.matchAll(pattern)].map((match) => as(...match))));
};
/** What the page shows unfolded: the hero, the body and every block's words but a faqs block's. */
function shownText(d, content) {
  const words = [d.h1, d.lead, d.kicker ?? '', content];
  const skip = new Set(['type', 'id', 'band', 'after', 'image', 'imageAlt', 'alt', 'file', 'href', 'focus', 'shape', 'icon']);
  const walk = (value, key) => {
    if (skip.has(key)) return;
    if (typeof value === 'string') words.push(value);
    else if (Array.isArray(value)) value.forEach((item) => walk(item));
    else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, k);
  };
  for (const block of d.blocks) if (block.type !== 'faqs') walk(block);
  for (const photo of d.photos ?? []) words.push(photo.caption ?? '');
  return words.join('\n');
}

/**
 * Each FAQ answer's facts (a price, fee, time, warranty or one of the given suburbs) that the page shows nowhere but
 * the answer, which is folded: `{ q, facts }`. `d` is the parsed frontmatter, its questions `{ question, answer }`.
 */
export function foldedFacts(d, content, suburbs = []) {
  const answers = [...(d.faqs ?? []), ...d.blocks.flatMap((block) => (block.type === 'faqs' && block.items) || [])];
  if (!answers.length) return [];
  const shown = shownText(d, content);
  const seen = factsIn(shown);
  const places = [...new Set(suburbs.filter((name) => typeof name === 'string' && name.trim()))];
  const named = (text, name) => new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(text);
  return answers
    .map((faq) => ({
      q: faq.question,
      facts: [...[...factsIn(faq.answer)].filter((fact) => !seen.has(fact)), ...places.filter((name) => named(faq.answer, name) && !named(shown, name))],
    }))
    .filter((found) => found.facts.length);
}

/** The given places a text names more than once. */
export function placesTwice(text, names) {
  const wanted = [...new Set(names.filter((name) => typeof name === 'string' && name.trim()).map((name) => name.trim()))];
  const escape = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return wanted.filter((name) => (text.match(new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, 'giu')) ?? []).length > 1);
}

/**
 * Each paragraph, list, line or frontmatter text (a list of names counted as one) that names more than MOST_AREAS of
 * the given suburbs: the names it holds, in order.
 */
export function suburbRuns(data, content, names) {
  const wanted = [...new Set(names.filter((name) => typeof name === 'string' && name.trim()).map((name) => name.trim()))];
  if (wanted.length <= MOST_AREAS) return [];
  const texts = content.split(/\n\s*\n/);
  const walk = (value) => {
    if (typeof value === 'string') texts.push(value);
    else if (Array.isArray(value) && value.every((item) => typeof item === 'string')) texts.push(value.join(', '));
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  walk(data);
  const escape = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const patterns = wanted.map((name) => [name, new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, 'u')]);
  return texts.map((text) => patterns.filter(([, pattern]) => pattern.test(text)).map(([name]) => name)).filter((found) => found.length > MOST_AREAS);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const project = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const files = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
  if (process.argv.includes('--help')) {
    console.log(HELP);
    process.exit(0);
  }
  if (!files.length) {
    console.error('usage: node scripts/check-page.mjs <file.md> [<file.md> ...]');
    process.exit(2);
  }
  // The contract is TypeScript with the site's "@/" paths: jiti loads it as the build would.
  const { createJiti } = await import('jiti');
  const jiti = createJiti(import.meta.url, { alias: { '@': join(project, 'src') } });
  const schemas = await jiti.import(join(project, 'src/lib/site-content.ts'));
  const rawHtml = await jiti.import(join(project, 'src/lib/raw-html.ts'));
  const plan = existsSync(join(project, 'plan.json')) ? JSON.parse(readFileSync(join(project, 'plan.json'), 'utf8')) : null;
  const fileExists = (name) => existsSync(join(project, 'public', name)) || existsSync(join(project, 'capture', name));
  const links = capturedLinks(join(project, 'capture'));
  let failed = 0;
  for (const file of files) {
    if (!file.endsWith('.md')) {
      console.log(`skip ${file}: not a page file (.md); npm run typecheck checks it`);
      continue;
    }
    const problems = existsSync(file) ? checkPage({ file: resolve(file), raw: readFileSync(file, 'utf8'), schemas, plan, fileExists, links, rawHtml }) : ['no such file'];
    if (problems.length) failed += 1;
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${file}${problems.map((line) => `\n       - ${line}`).join('')}`);
  }
  process.exit(failed ? 1 : 0);
}
