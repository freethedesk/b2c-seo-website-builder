#!/usr/bin/env node
/**
 * Brings the plan and the capture into the site: redirects.json from the plan's redirects and left-out groups, a page
 * for each preview stub (never linking the original site), and every image and document the site names, copied from
 * capture/ into public/.
 *
 * A rerun rewrites each stub as the plan now has it, except one changed since assemble wrote it (recorded in
 * .look/assembled.json): that is kept and named, unless `--force`. A stub the plan no longer has is removed. A file in
 * public/ but not in the capture is listed: a fresh public/ would lose it.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HELP = `usage: npm run assemble -- [--project <folder>] [--force]
Brings the plan and the capture into the site, so nothing is copied by hand. Writes, and copies:
  redirects  src/content/redirects.json, from plan.json's "redirects" and every address of a group the plan leaves out
             (its "redirectTo"; an address a page was written from goes to that page). Written whole each run.
  stubs      a preview's stubs ("stub": true) as src/content/pages/stub-<path>.md: a page that says it isn't built
             yet, with the built pages closest to it. A rerun rewrites each, but keeps one changed since it wrote it
             (.look/assembled.json records what it wrote), unless --force. A stub the plan no longer has is removed.
  files      every /images/<name> and /resources/<name> named in a .md, .ts, .tsx, .css or .json file under
             src/content/ or src/app/ is copied from capture/images/ or capture/resources/ to the same path in
             public/. A bare image name is /images/<name>, as the site reads it: as an image field's value (a
             badge's file: badge.webp), or in quotes in a custom component where capture/images/ has it. A file already in public/ with the same bytes is left; one changed in capture/ is copied again.
             The plan's logo from outside capture/images/ is the foundation's copy, and an illustration in
             public/images/art/ the art step's: both are left as they are.
  Fails a name with no file in public/ or capture/. Lists a name in public/ but not capture/: a fresh public/
  would lose it, so keep a copy in capture/.`;

const KINDS = ['images', 'resources'];
const NAMED = /(?<![\w.-])\/(images|resources)\/([^\s"'`()<>#?,\\]+)/g;
// The site reads an image named by its bare file name as /images/<name> (imageFile in src/lib/site-helpers.ts).
const PICTURE = String.raw`[\w][\w.%-]*\.(?:webp|png|jpe?g|gif|avif)`;
/** Bare, as an image field's value (a badge's `file`, a photo's `image`): named, as /images/<name> is. */
const KEYED = new RegExp(String.raw`\b(?:file|image|photo)["']?\s*[:=]\s*["'\`]?(${PICTURE})(?=["'\`]|\s*$|\s*[,}\]])`, 'gim');
/** Bare, in quotes anywhere else (a custom component's list of photos): copied where the capture has it. */
const QUOTED = new RegExp(String.raw`["'\`](${PICTURE})["'\`]`, 'gi');
const READ = /\.(md|ts|tsx|css|json)$/;

const walk = (dir) => (existsSync(dir) ? readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)])) : []);

function stubName(page, titles) {
  if (page.name) return String(page.name);
  const title = (page.from ?? []).map((address) => titles.get(address)).find(Boolean);
  if (title) return title.split(/\s[|\u2013\u2014-]\s/)[0].trim();
  const last = page.path.replace(/\/+$/, '').split('/').pop().replace(/\.\w+$/, '');
  return last.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase()) || 'This page';
}

const bare = (path) => path.replace(/\/+$/, '') || '/';
const words = (text) => new Set(String(text ?? '').toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);

function front(head, key) {
  const raw = head.match(new RegExp(`^${key}:[ \\t]*(.+)$`, 'm'))?.[1].trim() ?? '';
  try {
    return raw.startsWith('"') ? String(JSON.parse(raw)) : raw.replace(/^'(.*)'$/, '$1');
  } catch {
    return raw;
  }
}

export function builtPages(project, plan) {
  const order = (plan.pages ?? []).filter((page) => !page.stub).map((page) => bare(page.path));
  const pages = [];
  for (const file of walk(join(project, 'src/content')).filter((name) => name.endsWith('.md') && !/(^|[\\/])stub-[^\\/]*$/.test(name))) {
    const text = readFileSync(file, 'utf8');
    const head = text.split(/^---[ \t]*$/m)[1] ?? '';
    const path = front(head, 'path');
    if (!path || !order.includes(bare(path))) continue;
    const planned = (plan.pages ?? []).find((page) => bare(page.path) === bare(path));
    pages.push({ path, title: front(head, 'title') || front(head, 'h1'), summary: front(head, 'summary'), text, kind: planned.kind, from: planned.from ?? [] });
  }
  return pages.sort((a, b) => order.indexOf(bare(a.path)) - order.indexOf(bare(b.path)));
}

/**
 * Best first: a page that links it, was written from its original, is the same kind of page or shares its words. With
 * none, `alike` is false and the pages are the menu's.
 */
export function closest(stub, pages, plan, most = 3) {
  const others = pages.filter((page) => bare(page.path) !== '/');
  const mine = words(`${stub.name ?? ''} ${stub.path}`);
  const sources = new Set(stub.from ?? []);
  const folder = (path) => (bare(path).split('/').length > 2 ? bare(path).split('/')[1] : '');
  // A word most pages carry (the business's name, its trade) tells nothing.
  const carried = new Map();
  for (const page of others) for (const word of words(`${page.title} ${page.path}`)) carried.set(word, (carried.get(word) ?? 0) + 1);
  const linked = new RegExp(`(^|[\\s("'\`])${bare(stub.path).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?($|[\\s)"'\`#?])`, 'm');
  const scored = others.map((page, at) => {
    const shared = [...words(`${page.title} ${page.path}`)].filter((word) => mine.has(word) && carried.get(word) <= Math.max(2, others.length / 2));
    let score = Math.min(shared.length, 3) * 2;
    if (linked.test(page.text)) score += 5;
    if (page.from.some((source) => sources.has(source))) score += 4;
    if (folder(stub.path) && folder(stub.path) === folder(page.path)) score += 2;
    if (stub.kind && stub.kind !== 'page' && stub.kind === page.kind) score += 2;
    return { page, score, at };
  });
  const near = scored.filter((entry) => entry.score >= 2).sort((a, b) => b.score - a.score || a.at - b.at).slice(0, most).map((entry) => entry.page);
  if (near.length) return { near, alike: true };
  const menu = (plan.nav ?? []).map((item) => others.find((page) => bare(page.path) === bare(String(item.href ?? '')))).filter(Boolean);
  return { near: [...new Set([...menu, ...others])].slice(0, most), alike: false };
}

/** It never links the original site: a click stays in the preview. */
export function stubPage(page, titles = new Map(), { near = [], alike = false } = {}) {
  const name = stubName(page, titles);
  const short = name.length > 34 ? `${name.slice(0, 33).trim()}\u2026` : name;
  const front = {
    title: name,
    path: page.path,
    metaTitle: `${short}: not built yet`,
    metaDescription: "This page isn't built yet.",
    h1: name,
    lead: "This page isn't built yet.",
    summary: 'Not built yet.',
    buttons: false,
    panel: false,
    enquiry: false,
  };
  const lines = Object.entries(front).map(([key, value]) => `${key}: ${typeof value === 'string' ? JSON.stringify(value) : value}`);
  const item = (built) => `- [${(built.title || built.path).replace(/[[\]]/g, '')}](${built.path})${built.summary && built.summary.length <= 140 ? `: ${built.summary}` : ''}`;
  const body = [
    ...(near.length ? [alike ? 'The closest pages:' : 'Other pages:', '', ...near.map(item), ''] : []),
    near.length ? 'Or go [back to the home page](/).' : 'Go [back to the home page](/).',
  ];
  return `---\n${lines.join('\n')}\n---\n\n${body.join('\n')}\n`;
}

const stubFile = (path) => `stub-${path.replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'page'}.md`;

export const RECORD = '.look/assembled.json';
const digest = (text) => createHash('sha256').update(text).digest('hex');
const sameFile = (a, b) => statSync(a).size === statSync(b).size && readFileSync(a).equals(readFileSync(b));

export function assemble(project, { force = false } = {}) {
  const at = (...parts) => join(project, ...parts);
  const done = { redirects: 0, stubs: 0, kept: [], removedChanged: [], copied: [], updated: [], missing: [], onlyPublic: [] };

  const plan = existsSync(at('plan.json')) ? JSON.parse(readFileSync(at('plan.json'), 'utf8')) : null;
  if (plan) {
    const redirects = (plan.redirects ?? []).map(({ from, to, why }) => ({ from, to, ...(why ? { why } : {}) }));
    // A group left out names one page for all its addresses (`redirectTo`): each address is a redirect of its own.
    const map = existsSync(at('capture/site-map.json')) ? JSON.parse(readFileSync(at('capture/site-map.json'), 'utf8')) : { pages: [] };
    const listed = new Set(redirects.map((entry) => entry.from.replace(/\/$/, '')));
    // A page of the plan stays at its address, and an address a page was moved from goes to that page.
    const pathOf = (address) => {
      const { pathname, search } = new URL(address, 'https://site.invalid');
      return `${pathname}${search}`;
    };
    const built = new Set((plan.pages ?? []).map((page) => bare(page.path)));
    const moved = new Map();
    for (const page of plan.pages ?? []) {
      for (const source of page.from ?? []) if (!built.has(bare(pathOf(source))) && !moved.has(bare(pathOf(source)))) moved.set(bare(pathOf(source)), page.path);
    }
    for (const group of plan.groups ?? []) {
      if (!group.redirectTo) continue;
      for (const page of (map.pages ?? []).filter((entry) => entry.group === group.id)) {
        const from = pathOf(page.url);
        if (listed.has(bare(from)) || built.has(bare(from))) continue;
        listed.add(bare(from));
        const to = moved.get(bare(from));
        redirects.push({ from, to: to ?? group.redirectTo, why: to ? `One of the "${group.id}" pages, now at this address.` : `One of the "${group.id}" pages, which are left out.` });
      }
    }
    mkdirSync(at('src/content'), { recursive: true });
    writeFileSync(
      at('src/content/redirects.json'),
      `${JSON.stringify({ note: "The original site's addresses that are not pages of this site, and where each goes. Written from plan.json: change the plan, then run npm run assemble. The host serves them as permanent redirects.", redirects }, null, 1)}\n`,
    );
    done.redirects = redirects.length;

    const pagesDir = at('src/content/pages');
    const recordFile = at(RECORD);
    const hadRecord = existsSync(recordFile);
    let written = {};
    try {
      written = hadRecord ? (JSON.parse(readFileSync(recordFile, 'utf8')).stubs ?? {}) : {};
    } catch {
      /* An unreadable record is no record. */
    }
    const titles = new Map((map.pages ?? []).map((entry) => [entry.url, entry.title]));
    const pages = builtPages(project, plan);
    const stubs = new Map((plan.pages ?? []).filter((entry) => entry.stub).map((page) => [stubFile(page.path), stubPage(page, titles, closest(page, pages, plan))]));
    for (const name of existsSync(pagesDir) ? readdirSync(pagesDir) : []) {
      if (!/^stub-.*\.md$/.test(name) || stubs.has(name)) continue;
      if (written[name] && digest(readFileSync(join(pagesDir, name), 'utf8')) !== written[name]) done.removedChanged.push(name);
      rmSync(join(pagesDir, name));
      delete written[name];
    }
    for (const [name, text] of stubs) {
      const file = join(pagesDir, name);
      const now = existsSync(file) ? readFileSync(file, 'utf8') : null;
      if (now !== null && now !== text && digest(now) !== written[name] && !force) {
        done.kept.push(name);
        continue;
      }
      mkdirSync(pagesDir, { recursive: true });
      writeFileSync(file, text);
      written[name] = digest(text);
      done.stubs++;
    }
    if (hadRecord || Object.keys(written).length) {
      mkdirSync(dirname(recordFile), { recursive: true });
      writeFileSync(recordFile, `${JSON.stringify({ note: 'The stub pages npm run assemble wrote, by a digest of their text: one that differs was changed since, and a rerun keeps it.', stubs: written }, null, 1)}\n`);
    }
  }

  const wanted = new Map();
  const decoded = (raw) => {
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw; // Used as written.
    }
  };
  for (const file of [...walk(at('src/content')), ...walk(at('src/app'))].filter((name) => READ.test(name))) {
    const text = readFileSync(file, 'utf8');
    const namedIn = file.slice(project.length + 1);
    const want = (path) => wanted.has(path) || wanted.set(path, namedIn);
    for (const [, kind, raw] of text.matchAll(NAMED)) want(`${kind}/${decoded(raw.replace(/[.:;]+$/, ''))}`);
    for (const [, raw] of text.matchAll(KEYED)) want(`images/${decoded(raw)}`);
    for (const [, raw] of text.matchAll(QUOTED)) {
      const name = decoded(raw);
      if (existsSync(at('capture/images', name)) || existsSync(at('public/images', name))) want(`images/${name}`);
    }
  }
  // The plan's logo from outside capture/images/ is copied in by `npm run foundation`: its copy is not the capture's.
  const logo = typeof plan?.brand?.logo === 'string' ? plan.brand.logo.replace(/^\.\//, '') : '';
  const foundations = logo && !logo.startsWith('capture/images/') ? `images/${basename(logo)}` : null;
  for (const [path, namedIn] of wanted) {
    const inPublic = existsSync(at('public', path));
    if (inPublic && path === foundations) continue;
    // The art step draws its illustrations into public/images/art/: they have no copy in the capture.
    if (inPublic && path.startsWith('images/art/')) continue;
    if (!existsSync(at('capture', path))) {
      if (!inPublic) done.missing.push(`/${path} (named in ${namedIn})`);
      else if (existsSync(at('capture'))) done.onlyPublic.push(path);
      continue;
    }
    // The capture's copy is the one kept: one changed or replaced there since it was copied is copied again.
    if (inPublic && sameFile(at('capture', path), at('public', path))) continue;
    mkdirSync(dirname(at('public', path)), { recursive: true });
    copyFileSync(at('capture', path), at('public', path));
    (inPublic ? done.updated : done.copied).push(path);
  }
  return done;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log(HELP);
    process.exit(0);
  }
  const flag = process.argv.indexOf('--project');
  const project = resolve(flag === -1 ? '.' : process.argv[flag + 1]);
  const { redirects, stubs, kept, removedChanged, copied, updated, missing, onlyPublic } = assemble(project, { force: process.argv.includes('--force') });
  const count = (kind) => copied.filter((path) => path.startsWith(`${kind}/`)).length;
  console.log(`assemble: ${redirects} redirects written, ${stubs ? `${stubs} stub page${stubs === 1 ? '' : 's'} written, ` : ''}${count('images')} images and ${count('resources')} documents copied into public/`);
  if (updated.length) console.log(`assemble: copied again, changed in capture/ since: ${updated.join(', ')}`);
  if (kept.length) console.log(`assemble: kept ${kept.length} stub page${kept.length === 1 ? '' : 's'} changed since assemble wrote ${kept.length === 1 ? 'it' : 'them'} (--force rewrites): ${kept.join(', ')}`);
  if (removedChanged.length) console.log(`assemble: removed changed stub pages the plan no longer has: ${removedChanged.join(', ')}`);
  if (onlyPublic.length) console.log(`assemble: named, in public/ but not in capture/, so a fresh public/ would lose ${onlyPublic.length === 1 ? 'it' : 'them'}: ${onlyPublic.join(', ')}. Keep a copy in capture/ at the same path.`);
  if (missing.length) {
    console.error(`assemble: ${missing.length} named but not in public/ or the capture:\n${missing.map((line) => `  - ${line}`).join('\n')}`);
    process.exit(1);
  }
}
