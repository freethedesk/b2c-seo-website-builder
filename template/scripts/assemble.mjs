#!/usr/bin/env node
/**
 * Brings the plan and the capture into the site, so nothing is copied by hand:
 *
 *   - src/content/redirects.json is written from plan.json's redirects, and from every address of a group the plan
 *     leaves out (its `redirectTo`);
 *   - a preview's stubs (plan.json pages with "stub": true) are each written as a page that says it isn't built yet
 *     and lists the built pages closest to it, never a link to the original site (src/content/pages/stub-*.md);
 *   - every image and document the site names (/images/x.webp, /resources/y.pdf) is copied from capture/ into
 *     public/, unless public/ already has the same file: one changed or replaced in capture/ is copied again.
 *
 * A rerun rewrites each stub page as the plan now has it, except one changed since assemble wrote it: that is kept,
 * and named. What it wrote is recorded in .look/assembled.json; a stub page with no record is kept if it differs from
 * what assemble would write. `--force` rewrites them all. A stub the plan no longer has is removed, changed or not,
 * so a page the plan now builds leaves no stub behind.
 *
 * A name with no file in public/ or in the capture is reported, and the run fails. A name whose file is in public/
 * but not in the capture (a cropped copy, say) is listed: a fresh public/ would lose it, so keep a copy in capture/.
 *
 *   node scripts/assemble.mjs [--project <folder>] [--force]
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KINDS = ['images', 'resources'];
const NAMED = /(?<![\w.-])\/(images|resources)\/([^\s"'`()<>#?,\\]+)/g;
const READ = /\.(md|ts|tsx|css|json)$/;

const walk = (dir) => (existsSync(dir) ? readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)])) : []);

/** A name for a stub the plan did not name: the original page's own title, else the last part of its path. */
function stubName(page, titles) {
  if (page.name) return String(page.name);
  const title = (page.from ?? []).map((address) => titles.get(address)).find(Boolean);
  if (title) return title.split(/\s[|\u2013\u2014-]\s/)[0].trim();
  const last = page.path.replace(/\/+$/, '').split('/').pop().replace(/\.\w+$/, '');
  return last.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase()) || 'This page';
}

const bare = (path) => path.replace(/\/+$/, '') || '/';
const words = (text) => new Set(String(text ?? '').toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);

/** A top-level front matter value as written, quoted or not. */
function front(head, key) {
  const raw = head.match(new RegExp(`^${key}:[ \\t]*(.+)$`, 'm'))?.[1].trim() ?? '';
  try {
    return raw.startsWith('"') ? String(JSON.parse(raw)) : raw.replace(/^'(.*)'$/, '$1');
  } catch {
    return raw;
  }
}

/** The pages a preview builds, in the plan's order, each as its own file tells it: address, name, a line about it, its text. */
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
 * The built pages closest to a stub, best first: a page that links it, was written from its original, is the same
 * kind of page or shares its words. With none, `alike` is false and the pages are the menu's.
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

/** The page a preview shows at an address it does not build. It never links the original site: a click stays in the preview. */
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

/** Where assemble records the stub pages it wrote, to tell a page changed since from one it may rewrite. */
export const RECORD = '.look/assembled.json';
const digest = (text) => createHash('sha256').update(text).digest('hex');
const sameFile = (a, b) => statSync(a).size === statSync(b).size && readFileSync(a).equals(readFileSync(b));

/** `force` rewrites stub pages changed since assemble wrote them, which a run otherwise keeps. */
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

    // A preview's stubs: each written as the plan now has it, unless changed since assemble wrote it.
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
    // A stub the plan no longer has goes, so a page the plan now builds leaves no stub behind.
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

  const wanted = new Map(); // "images/x.webp" -> the first file that names it
  for (const file of [...walk(at('src/content')), ...walk(at('src/app'))].filter((name) => READ.test(name))) {
    for (const [, kind, raw] of readFileSync(file, 'utf8').matchAll(NAMED)) {
      let name = raw.replace(/[.:;]+$/, '');
      try {
        name = decodeURIComponent(name);
      } catch {
        /* Used as written. */
      }
      if (!wanted.has(`${kind}/${name}`)) wanted.set(`${kind}/${name}`, file.slice(project.length + 1));
    }
  }
  // The plan's logo from outside capture/images/ is copied in by `npm run foundation`: its copy is not the capture's.
  const logo = typeof plan?.brand?.logo === 'string' ? plan.brand.logo.replace(/^\.\//, '') : '';
  const foundations = logo && !logo.startsWith('capture/images/') ? `images/${basename(logo)}` : null;
  for (const [path, namedIn] of wanted) {
    const inPublic = existsSync(at('public', path));
    if (inPublic && path === foundations) continue;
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
    console.log('usage: node scripts/assemble.mjs [--project <folder>] [--force]   writes the redirects and the stub pages, and copies photos and documents in; a stub page changed since it was written is kept, unless --force');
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
