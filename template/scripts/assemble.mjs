#!/usr/bin/env node
/**
 * Brings the plan and the capture into the site, so nothing is copied by hand:
 *
 *   - src/content/redirects.json is written from plan.json's redirects, and from every address of a group the plan
 *     leaves out (its `redirectTo`);
 *   - a preview's stubs (plan.json pages with "stub": true) are each written as a page that says it isn't built yet
 *     and lists the built pages closest to it, never a link to the original site
 *     (src/content/pages/stub-*.md, rewritten on every run);
 *   - every image and document the site names (/images/x.webp, /resources/y.pdf) is copied from capture/ into
 *     public/, unless public/ already has it.
 *
 * A name with no file in public/ or in the capture is reported, and the run fails.
 *
 *   node scripts/assemble.mjs [--project <folder>]
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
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

export function assemble(project) {
  const at = (...parts) => join(project, ...parts);
  const done = { redirects: 0, stubs: 0, copied: [], missing: [] };

  if (existsSync(at('plan.json'))) {
    const plan = JSON.parse(readFileSync(at('plan.json'), 'utf8'));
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

    // A preview's stubs, written fresh each run so a page the plan now builds leaves no stub behind.
    const pagesDir = at('src/content/pages');
    for (const name of existsSync(pagesDir) ? readdirSync(pagesDir) : []) if (/^stub-.*\.md$/.test(name)) rmSync(join(pagesDir, name));
    const titles = new Map((map.pages ?? []).map((entry) => [entry.url, entry.title]));
    const pages = builtPages(project, plan);
    for (const page of (plan.pages ?? []).filter((entry) => entry.stub)) {
      mkdirSync(pagesDir, { recursive: true });
      writeFileSync(join(pagesDir, stubFile(page.path)), stubPage(page, titles, closest(page, pages, plan)));
      done.stubs++;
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
  for (const [path, namedIn] of wanted) {
    if (existsSync(at('public', path))) continue;
    if (!existsSync(at('capture', path))) {
      done.missing.push(`/${path} (named in ${namedIn})`);
      continue;
    }
    mkdirSync(dirname(at('public', path)), { recursive: true });
    copyFileSync(at('capture', path), at('public', path));
    done.copied.push(path);
  }
  return done;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log('usage: node scripts/assemble.mjs [--project <folder>]   writes the redirects and copies photos and documents in');
    process.exit(0);
  }
  const flag = process.argv.indexOf('--project');
  const project = resolve(flag === -1 ? '.' : process.argv[flag + 1]);
  const { redirects, stubs, copied, missing } = assemble(project);
  const count = (kind) => copied.filter((path) => path.startsWith(`${kind}/`)).length;
  console.log(`assemble: ${redirects} redirects written, ${stubs ? `${stubs} stub pages written, ` : ''}${count('images')} images and ${count('resources')} documents copied into public/`);
  if (missing.length) {
    console.error(`assemble: ${missing.length} named but not in public/ or the capture:\n${missing.map((line) => `  - ${line}`).join('\n')}`);
    process.exit(1);
  }
}
