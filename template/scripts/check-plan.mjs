#!/usr/bin/env node
/**
 * Checks plan.json against the capture, so a plan can't quietly lose a page or a job. `--help` lists what fails;
 * agents/plan.md has the plan's shape.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { capturedLinks, linkKey } from './capture/links.mjs';
import { namedSources, sourceName } from './capture/sources.mjs';
import { PINNED_MOST, SEARCHES, SERVICES_FILE, navOf, validate } from './services.mjs';

/** The pictures a service page's body shows at most (src/lib/site-content.ts SERVICE_PICTURES). */
const SERVICE_PICTURES = 3;

export const BLOCKS = ['split', 'video', 'picker', 'cards', 'reviews', 'key-facts', 'steps', 'photos', 'area', 'faqs', 'contact', 'map', 'cart', 'wishlist', 'account', 'people', 'badges', 'service-area', 'articles', 'custom'];
const KINDS = ['home', 'page', 'service', 'article'];
/** The blocks an article may plan: its questions only. Its layout draws the rest. */
const ARTICLE_BLOCKS = ['faqs'];
const JOB_LISTS = ['forms', 'booking', 'downloads', 'logins', 'maps', 'addons'];
const HEX = /^#[0-9a-f]{6}$/i;
const REGION = /^[a-z]{2}$/;
/** The reasons that let a page give up its original's opening photo (agents/plan.md); a small one binds nothing. */
const LETS_GO = /^\s*(words|not theirs|off subject|poor|no subject|better fit)\b/i;
const PRIVACY = /privac/i;
const FAQ_PAGE = /^(faqs?|frequently-asked-questions|questions)$/i;
/** The preview page cap's default, the plugin's `preview_pages` setting unfilled. */
export const PREVIEW_PAGES = 10;
/** The suburbs the home page's map sentence names at most (scripts/nearest-areas.mjs). */
export const NAMED = 10;
const STATES = ['suburbs', 'region', 'projects', 'nothing'];
/** An illustration the art step draws (agents/art.md), as a page's "photo" or "photos" names it. */
const ART = /^art\/[a-z0-9][a-z0-9-]*\.svg$/;
const isArt = (name) => typeof name === 'string' && name.startsWith('art/');
/** The illustrations a site gets at most. */
/** The illustrations a preview's plan marks at most, besides service pages' body pictures; a full build has no cap. */
export const ART_MOST = 15;

export const HELP = `usage: npm run check:plan -- [--capture capture] [--plan plan.json] [--preview-pages <n>]
Checks plan.json against the capture, photos.txt, the references and plan-preview.json. It fails:
  The plan  "site", "industry", "regulatedHealth" (true or false), "pages", "jobs", "writerBatches" and "redirects"
            (a preview may leave it out) missing; "region" not two lower-case letters (uk, not gb; eu for a member
            state); "legal" missing where the region has a reference, naming a section it lacks, or leaving out
            every-business; "legal" set where the region has none; brand.logo not a file; brand.action or accent not
            #rrggbb; brand.headingFont, bodyFont or why missing.
  A page    a path not starting with /, or two pages at one path; "kind" not home, page, service or article; not one home, at
            /, or a home that is a stub; no "purpose" (a stub: no "name"); "from" not a list (a stub may leave it out)
            or naming an address the capture lacks (capture/<name>.txt by its name is fine); a check the catalogue
            lacks (npm run -s checks); a block not below; reviews in a regulated-health plan; a "faqs" block on an
            FAQ page; "photo" or "photos" not in capture/images/ (art excepted); a photo opening two pages, or another page's opening
            photo among "photos"; a page not opening with its original's opening photo (from photos.txt's opens:,
            unless small, no, or the banner of more than three pages) where "photoWhy" does not begin with words,
            not theirs, off subject, poor, no subject or better fit.
  Articles  an article planning a block other than faqs; an article, but no page of kind page with the "articles"
            block (the list its trail leads back to), or that block on two pages or on a page not of kind page.
            Blocks: ${BLOCKS.join(', ')}.
  A stub    in a plan that is not a preview, or in a writer batch.
  The cap   a preview building more pages (not stubs) than --preview-pages <n>, its page cap (10 when not given).
  Carried   "carried" in a preview or on a stub; "revise" not a sentence, or on a page not carried; a page of
            plan-preview.json neither a page nor a redirect; one it built not "carried"; one it left a stub "carried".
  Redirects with no "from" path, "to" or "why"; listed twice; also a page; to a redirected address (a chain), or to
            neither a page of the plan nor a file the site serves (in public/, or in capture/images/ or
            capture/resources/, which npm run assemble copies there).
  Nothing lost  a saved one-off address (or a page of a group rebuilt whole) that is no page, source or redirect; an
            address folded into another page (a "from") with no redirect to it (not in a preview); in a full build, an
            address that failed or was over the limit, not redirected or named in "risks" or "owner"; a listed address
            not saved yet.
  Groups    a group of the capture not in "groups", or with another "decision"; outside a preview, no "plan", or a
            group left out ("none") whose "redirectTo" is no page.
  Jobs      no "job"; "covers" not a list of inventory entries that exist (forms[0], booking[1], downloads, logins,
            maps, addons); "new" neither a place nor null with a "dropped" reason; an inventory entry no job covers
            (an add-on with "visitor": false needs none).
  Lists     "pinned" or "navServices" naming no page, or a stub; more than five "navServices"; in a redesign's
            preview, no "serviceGap" ([] where every service has a page); a gap entry with no "page", or one that is
            not a page of the plan.
  Services  ${SERVICES_FILE} (beside plan.json) missing, or failing "npm run services -- --check"; a service whose "page"
            is no page of the plan, or two services on one page; "pinned" not the first one or two services' pages,
            or "navServices" not the first ${SEARCHES}' (a preview may list fewer, the pinned at least), in the list's
            order; a "serviceGap" page that is no service's.
  Custom    "name" not PascalCase; no "why", "id" or "title"; "pages" empty, naming no page, or a stub; a page with a
            custom block that no entry lists.
  Art       an "art" entry not { "file": "art/<name>.svg", "subject" }, or not the page's "photo" or among its
            "photos"; an art/ name there with no entry; one file on two pages; art on a stub; a page opening on art
            with no "photoWhy"; in a preview, more than ${ART_MOST} in the plan, besides each service page's body pictures.
  Body      a service page (not a stub) with no picture in "photos" for its body (a photo of its subject, else art),
            or more than three (a before-and-after pair counts as one).
  Privacy   no page marked "privacy", or two; not "kept" or "written"; not of kind page; in a preview, not a stub;
            "kept" with no "from"; a saved address with "privacy" in its path that is not the "from" of a "kept" page.
  Action    on a page not of kind page or a stub; not { "label", "href" }; an href that is not a page of the plan
            (not a stub) or a link the capture holds; with the check enquiry-step-on-page.
  Batches   a page in no writer batch or in two; a path no page has; a carried page with no "revise" in one.
  Areas     no "serviceArea" where the home page plans a map or area block; "states" not suburbs, region, projects
            or nothing; a "claimed" or "region" entry with no "name" (or "claim") and "source"; suburbs claimed but
            no capture/areas.json (npm run areas); "named" over ${NAMED}, or naming a suburb that is neither the base
            nor claimed, unless fewer than ${NAMED} are claimed and capture/areas.json names it as one of the nearest
            (never where "states" is projects); "areasPage" not a
            page of the plan at an address the original had, or a page that keeps its words; a "service-area" block on
            any other page (a suburb list belongs on the original's own areas page only).
On success it prints the counts: pages, kept and new addresses, merged, redirects; a preview's built and stubs;
carried, revised and to write; and a region with no reference yet.`;

export function pathOf(address) {
  try {
    const url = new URL(address, 'https://site.invalid');
    return (decodeURI(url.pathname).replace(/\/+$/, '') || '/') + url.search;
  } catch {
    return address.replace(/\/+$/, '') || '/';
  }
}

/** From photos.txt: path -> { file, use }. A photo opening over three pages is the site's banner: it binds none. */
export function openingPhotos(text) {
  const openers = new Map();
  for (const line of (text ?? '').split('\n')) {
    const fields = line.split(' | ').map((field) => field.trim());
    const opens = fields.find((field) => field.startsWith('opens: '));
    if (!opens || /^opens: every page/.test(opens) || / more pages$/.test(opens)) continue;
    const paths = opens.slice('opens: '.length).split(/\s+/).filter((path) => path.startsWith('/'));
    if (paths.length > 3) continue;
    for (const path of paths) openers.set(pathOf(path), { file: fields[0], use: fields[3] });
  }
  return openers;
}

export function checkPlan({ plan, map, inventory, checkIds, fileExists = () => true, served = () => false, photosText = null, previewPlan = null, named = new Set(), regions = null, links = null, previewPages = PREVIEW_PAGES, areas = null, services = undefined }) {
  const problems = [];
  const list = (key) => (Array.isArray(plan[key]) ? plan[key] : (problems.push(`"${key}" is missing or is not a list`), []));
  const pages = list('pages');
  const redirects = plan.preview && plan.redirects === undefined ? [] : list('redirects');
  const jobs = list('jobs');
  const batches = list('writerBatches');
  const planGroups = Array.isArray(plan.groups) ? plan.groups : [];
  const paths = new Set();

  for (const key of ['site', 'industry']) if (typeof plan[key] !== 'string' || !plan[key]) problems.push(`"${key}" is missing`);
  if (typeof plan.regulatedHealth !== 'boolean') problems.push('"regulatedHealth" must be true or false');
  if (!REGION.test(plan.region ?? '')) problems.push('"region" is the business\'s country as two letters in lower case: au, us, uk (the United Kingdom, not gb), eu (a member state of the EU), or another (nz, ca)');
  const sections = regions?.get(plan.region);
  if (sections) {
    const names = [...sections].sort().join(', ');
    if (!Array.isArray(plan.legal) || !plan.legal.length) problems.push(`"legal" is missing: the sections of references/legal/${plan.region}/ that apply to the business (${names})`);
    else {
      for (const name of plan.legal) if (!sections.has(name)) problems.push(`"legal" names "${name}", no section of references/legal/${plan.region}/ (${names})`);
      if (sections.has('every-business') && !plan.legal.includes('every-business')) problems.push('"legal" leaves out "every-business": it applies to every business');
    }
  } else if (regions && plan.legal?.length) problems.push(`"legal" names sections, but region "${plan.region}" has no reference yet: leave it empty`);
  const brand = plan.brand ?? {};
  if (!brand.logo || !fileExists(brand.logo)) problems.push(`brand.logo ${brand.logo ? `names a file that is not there: ${brand.logo}` : 'is missing'}`);
  for (const key of ['action', 'accent']) if (!HEX.test(brand[key] ?? '')) problems.push(`brand.${key} must be a colour like #1a2b3c`);
  for (const key of ['headingFont', 'bodyFont', 'why']) if (!brand[key]) problems.push(`brand.${key} is missing`);

  const captured = new Map();
  for (const record of map.pages) for (const address of [record.url, record.servedAt].filter(Boolean)) captured.set(pathOf(address), record);
  const usedAsSource = new Set();
  const photos = new Map();
  for (const page of pages) {
    const label = `page ${page.path ?? '(no path)'}`;
    if (typeof page.path !== 'string' || !page.path.startsWith('/')) {
      problems.push(`${label}: "path" must start with /`);
      continue;
    }
    const path = pathOf(page.path);
    if (paths.has(path)) problems.push(`${label}: two pages share this path`);
    paths.add(path);
    if (!KINDS.includes(page.kind)) problems.push(`${label}: "kind" must be one of ${KINDS.join(', ')}`);
    if (page.stub && !plan.preview) problems.push(`${label}: a stub belongs to a preview's plan ("preview": true)`);
    if (page.carried && (plan.preview || page.stub)) problems.push(`${label}: "carried" marks a page a preview built, in the full build's plan`);
    if (page.revise !== undefined && (!page.carried || typeof page.revise !== 'string' || !page.revise.trim())) problems.push(`${label}: "revise" says what to change in a carried page`);
    if (page.stub ? !page.name : !page.purpose) problems.push(`${label}: ${page.stub ? '"name" is missing (what a menu would call the page)' : '"purpose" is missing'}`);
    // A new page's stub may have no source at all.
    const from = Array.isArray(page.from) ? page.from : page.stub && page.from === undefined ? [] : (problems.push(`${label}: "from" must be a list (empty where no page of the original has its words)`), []);
    for (const address of from) {
      // A named source (capture/<name>.txt: the owner's answers, the Google profile) is no address of the site.
      if (!captured.has(pathOf(address)) && named.has(sourceName(address))) continue;
      if (!captured.has(pathOf(address))) problems.push(`${label}: "from" names an address the capture does not have: ${address}`);
      usedAsSource.add(pathOf(address));
    }
    for (const id of page.checks ?? []) if (!checkIds.has(id)) problems.push(`${label}: no check is called "${id}"`);
    for (const block of page.blocks ?? []) if (!BLOCKS.includes(block)) problems.push(`${label}: no block is called "${block}"`);
    if (page.blocks?.includes('reviews') && plan.regulatedHealth) problems.push(`${label}: plans reviews, which a regulated health business may not show`);
    if (page.blocks?.includes('faqs') && FAQ_PAGE.test(path.split('/').pop().replace(/\.\w+$/, ''))) problems.push(`${label}: a page whose subject is its questions has them as its headings, not a "faqs" block`);
    if (page.photo) {
      if (!isArt(page.photo) && !fileExists(`capture/images/${page.photo}`)) problems.push(`${label}: "photo" names a file that is not in capture/images/: ${page.photo}`);
      else if (photos.has(page.photo)) problems.push(`${label}: "photo" ${page.photo} already opens ${photos.get(page.photo)}`);
      photos.set(page.photo, page.path);
    }
  }
  for (const page of pages.filter((entry) => typeof entry.path === 'string' && entry.photos !== undefined)) {
    for (const file of Array.isArray(page.photos) ? page.photos : (problems.push(`page ${page.path}: "photos" is a list of files in capture/images/`), [])) {
      if (!isArt(file) && !fileExists(`capture/images/${file}`)) problems.push(`page ${page.path}: "photos" names a file that is not in capture/images/: ${file}`);
      else if (photos.has(file)) problems.push(`page ${page.path}: "photos" names ${file}, which opens ${photos.get(file)}`);
    }
  }
  const homes = pages.filter((page) => page.kind === 'home');
  // A page keeps the photo its original opened with, unless it is small or `no`, or "photoWhy" names a reason that
  // lets it go (agents/plan.md). The hero's frame is not one: the photo is framed instead.
  const openers = openingPhotos(photosText);
  for (const page of pages) {
    if (page.stub || typeof page.path !== 'string') continue;
    const original = captured.has(pathOf(page.path)) ? pathOf(page.path) : (page.from ?? []).map(pathOf).find((path) => openers.has(path));
    const opener = original && openers.get(original);
    if (!opener || ['small', 'no'].includes(opener.use) || page.photo === opener.file || LETS_GO.test(page.photoWhy ?? '')) continue;
    if (photos.has(opener.file)) continue; // It opens another page of the plan.
    problems.push(`page ${page.path}: the original opened with ${opener.file}; open with it too, or begin "photoWhy" with why not: words, not theirs, off subject, poor, no subject or better fit`);
  }
  if (homes.length !== 1 || pathOf(homes[0].path ?? '') !== '/') problems.push('there must be one page of kind "home", at /');
  const lists = pages.filter((page) => page.blocks?.includes('articles'));
  for (const page of lists) if (page.kind !== 'page') problems.push(`page ${page.path}: the "articles" block goes on a page of kind page, the list of the articles`);
  if (lists.length > 1) problems.push(`the "articles" block is on ${lists.map((page) => page.path).join(' and ')}: one page lists the articles`);
  const articles = pages.filter((page) => page.kind === 'article');
  if (articles.length && !lists.length) problems.push('the plan has articles, but no page lists them: give the blog or news page the "articles" block');
  for (const page of articles) {
    for (const block of page.blocks ?? []) if (!ARTICLE_BLOCKS.includes(block)) problems.push(`page ${page.path}: an article plans no "${block}" block: its layout draws its words, photos, author and related cards`);
  }
  const stubs = new Set(pages.filter((page) => page.stub && typeof page.path === 'string').map((page) => pathOf(page.path)));
  if (stubs.has('/')) problems.push('the home page cannot be a stub');
  const builds = pages.filter((page) => !page.stub).length;
  if (plan.preview && builds > previewPages) problems.push(`a preview builds ${previewPages} page${previewPages === 1 ? '' : 's'} at most; this one builds ${builds}, ${builds - previewPages} over: make the rest stubs, keeping the pages a customer opens first`);

  const redirected = new Set();
  const inRebuiltGroup = (path) => planGroups.some((group) => group.decision === 'all' && captured.get(path)?.group === group.id);
  for (const redirect of redirects) {
    const label = `redirect ${redirect.from ?? '(no from)'}`;
    if (typeof redirect.from !== 'string' || !redirect.from.startsWith('/') || typeof redirect.to !== 'string') {
      problems.push(`${label}: needs "from" (a path) and "to"`);
      continue;
    }
    const from = pathOf(redirect.from);
    if (redirected.has(from)) problems.push(`${label}: listed twice`);
    redirected.add(from);
    if (paths.has(from)) problems.push(`${label}: is also a page. It is one or the other`);
    if (!redirect.why) problems.push(`${label}: "why" is missing`);
  }
  for (const redirect of redirects) {
    if (typeof redirect.to !== 'string' || /^https?:\/\//i.test(redirect.to)) continue;
    const to = pathOf(redirect.to.split('#')[0] || '/');
    if (redirected.has(to)) problems.push(`redirect ${redirect.from}: goes to ${redirect.to}, which is itself redirected (a chain)`);
    else if (!paths.has(to) && !inRebuiltGroup(to) && !served(to.split('?')[0])) problems.push(`redirect ${redirect.from}: goes to ${redirect.to}, which is not a page of the plan or a file the site serves`);
  }

  // Nothing disappears: every one-off address, and every page of a group rebuilt whole, is a page, a page's source
  // or a redirect.
  const notes = [...(plan.risks ?? []), ...(plan.owner ?? [])].join('\n');
  const rebuilt = new Set(planGroups.filter((group) => group.decision === 'all').map((group) => group.id));
  let merged = 0;
  for (const record of map.pages.filter((entry) => !entry.group || rebuilt.has(entry.group))) {
    const path = pathOf(record.url);
    if (record.state === 'listed') {
      problems.push(`${record.url} is listed but not saved yet: run "npm run capture -- download" first`);
      continue;
    }
    const covered = paths.has(path) || usedAsSource.has(path) || redirected.has(path) || (record.servedAt && (paths.has(pathOf(record.servedAt)) || usedAsSource.has(pathOf(record.servedAt))));
    if (usedAsSource.has(path) && !paths.has(path)) merged++;
    if (covered) continue;
    if (record.state === 'saved') problems.push(`${record.url} is in the capture but not in the plan: make it ${plan.preview ? 'a page, a stub or a source ("from")' : 'a page, a source ("from") or a redirect'}`);
    else if (!plan.preview && !notes.includes(path) && !notes.includes(record.url)) problems.push(`${record.url} (${record.state}${record.why ? `: ${record.why}` : ''}) is not in the plan: redirect it, or name it in "risks" or "owner"`);
  }
  for (const path of plan.preview ? [] : usedAsSource) {
    const group = captured.get(path)?.group;
    if (!paths.has(path) && !redirected.has(path) && (!group || rebuilt.has(group))) problems.push(`${path} is folded into another page, so it needs a redirect to that page`);
  }

  // A full build after a preview: the preview's pages are all still here, and what it built is carried.
  const carried = new Set(pages.filter((page) => page.carried && typeof page.path === 'string').map((page) => pathOf(page.path)));
  if (previewPlan) {
    for (const page of (previewPlan.pages ?? []).filter((entry) => typeof entry.path === 'string')) {
      const path = pathOf(page.path);
      if (!paths.has(path) && !redirected.has(path)) problems.push(`${page.path} was a page of the preview (plan-preview.json): keep it as a page, or redirect it`);
      else if (!page.stub && paths.has(path) && !carried.has(path)) problems.push(`${page.path} was built in the preview, so it is "carried": true`);
      else if (page.stub && carried.has(path)) problems.push(`${page.path} was a stub in the preview, so it is not "carried": write it`);
    }
  }

  for (const group of map.groups ?? []) {
    const planned = planGroups.find((entry) => entry.id === group.id);
    if (!planned) problems.push(`group "${group.id}" (${group.count} pages) is not in "groups"`);
    else if (planned.decision !== group.decision) problems.push(`group "${group.id}": the capture says "${group.decision}", the plan says "${planned.decision}"`);
    else if (plan.preview) continue; // What a full build does with the group is the full build's to plan.
    else if (!planned.plan) problems.push(`group "${group.id}": "plan" is missing`);
    else if (group.decision === 'none' && !paths.has(pathOf(planned.redirectTo ?? ''))) problems.push(`group "${group.id}" is left out, so "redirectTo" must name the page its addresses go to`);
  }

  const covers = new Set();
  for (const job of jobs) {
    const label = `job "${job.job ?? '(unnamed)'}"`;
    if (!job.job) problems.push('a job has no "job" description');
    for (const ref of Array.isArray(job.covers) ? job.covers : (problems.push(`${label}: "covers" must list the inventory entries it is, such as forms[0]`), [])) {
      const [, key, index] = /^(\w+)\[(\d+)\]$/.exec(ref) ?? [];
      if (!JOB_LISTS.includes(key) || !inventory[key]?.[Number(index)]) problems.push(`${label}: the inventory has no ${ref}`);
      covers.add(ref);
    }
    if (job.new === null ? !job.dropped : typeof job.new !== 'string' || !job.new) problems.push(`${label}: say where the new site does it ("new"), or set "new" to null and give "dropped" a reason`);
  }
  for (const key of JOB_LISTS) {
    (inventory[key] ?? []).forEach((entry, index) => {
      // An add-on a visitor never uses (tracking, a cookie banner) needs no place.
      if (covers.has(`${key}[${index}]`) || (key === 'addons' && entry.visitor === false)) return;
      const what = entry.name ?? entry.url ?? entry.system ?? `${entry.kind ?? 'form'}: ${(entry.fields ?? []).map((field) => field.label || field.name).join(', ')}`;
      problems.push(`${key}[${index}] (${what}) is in the inventory but no job covers it`);
    });
  }

  const known = (path, label) => typeof path === 'string' && paths.has(pathOf(path)) ? true : (problems.push(`${label} names ${path}, which is not a page of the plan`), false);
  const built = (path, label) => known(path, label) && stubs.has(pathOf(path)) && problems.push(`${label} names ${path}, which is a stub: a preview builds the pages its menu and its related blocks lead with`);
  for (const path of plan.pinned ?? []) built(path, '"pinned"');
  for (const path of plan.navServices ?? []) built(path, '"navServices"');
  if ((plan.navServices ?? []).length > 5) problems.push('"navServices" lists more than five pages');
  if (plan.preview && !plan.fromScratch && !Array.isArray(plan.serviceGap)) problems.push('"serviceGap" is missing: a preview plans the service gap too, each new page built or a stub ([] where every service has a page)');
  for (const gap of Array.isArray(plan.serviceGap) ? plan.serviceGap : []) {
    const label = `serviceGap "${gap.service}"`;
    if (typeof gap.page !== 'string' || !gap.page) problems.push(`${label}: "page" is missing: the path of its new page`);
    else if (!paths.has(pathOf(gap.page))) problems.push(`${label} names ${gap.page}, which is not a page of the plan${plan.preview ? ': build it, or make it a stub' : ''}`);
  }
  if (services !== undefined) problems.push(...checkServices({ plan, services, paths }));
  // Each custom component names the pages that place it and its block's id and title, so the writers place the block
  // while the components step writes the component.
  const placed = new Set();
  for (const entry of Array.isArray(plan.custom) ? plan.custom : []) {
    const label = `custom "${entry.name ?? '(no name)'}"`;
    if (!/^[A-Z][A-Za-z0-9]*$/.test(entry.name ?? '')) problems.push(`${label}: "name" is the component's name, in PascalCase (ClassTimetable)`);
    for (const key of ['why', 'id', 'title']) if (typeof entry[key] !== 'string' || !entry[key].trim()) problems.push(`${label}: "${key}" is missing`);
    if (!Array.isArray(entry.pages) || !entry.pages.length) problems.push(`${label}: "pages" lists the pages whose custom block places it`);
    for (const path of Array.isArray(entry.pages) ? entry.pages : []) {
      if (!known(path, `${label} "pages"`)) continue;
      if (stubs.has(pathOf(path))) problems.push(`${label} "pages" names ${path}, which is a stub: no block of it is built`);
      placed.add(pathOf(path));
    }
  }
  for (const page of pages) {
    if (page.blocks?.includes('custom') && !page.stub && typeof page.path === 'string' && !placed.has(pathOf(page.path))) problems.push(`page ${page.path}: plans a custom block, but no "custom" entry lists the page in "pages"`);
  }
  // Art fills a slot no image of the site fits: the page's photo, or one of its photos, each with its subject.
  const drawn = new Map();
  const bodyArt = new Set();
  for (const page of pages.filter((entry) => typeof entry.path === 'string')) {
    const label = `page ${page.path}`;
    const shown = [page.photo, ...(Array.isArray(page.photos) ? page.photos : [])].filter(isArt);
    const art = page.art === undefined ? [] : Array.isArray(page.art) ? page.art : (problems.push(`${label}: "art" is a list of { "file", "subject" }`), []);
    if (page.stub && (shown.length || art.length)) {
      problems.push(`${label}: a stub is not built, so it has no art`);
      continue;
    }
    for (const entry of art) {
      const file = entry?.file;
      if (!ART.test(file ?? '')) problems.push(`${label}: an "art" entry's "file" is art/<name>.svg, in lower case: ${file ?? '(none)'}`);
      if (typeof entry?.subject !== 'string' || !entry.subject.trim()) problems.push(`${label}: art ${file}: "subject" says what it shows`);
      if (drawn.has(file)) problems.push(`${label}: art ${file} is ${drawn.get(file)}'s too: one file, one page`);
      else drawn.set(file, page.path);
      if (!shown.includes(file)) problems.push(`${label}: art ${file} is neither its "photo" nor among its "photos"`);
    }
    for (const file of shown) if (!art.some((entry) => entry?.file === file)) problems.push(`${label}: ${file} has no "art" entry with its subject`);
    if (isArt(page.photo) && !String(page.photoWhy ?? '').trim()) problems.push(`${label}: opens on art, so "photoWhy" says why no photo of photos.txt fits`);
    // A service page shows one to three pictures in its body, each of its section's subject: a photo, else art.
    if (page.kind === 'service' && !page.stub && !(Array.isArray(page.photos) && page.photos.length)) {
      problems.push(`${label}: a service page shows one picture in its body besides the hero: name it in "photos", or art (art/<name>.svg) where no photo shows its subject`);
    }
    // A before-and-after pair is one picture, so its files are one more than the pictures.
    if (page.kind === 'service' && Array.isArray(page.photos) && page.photos.length > SERVICE_PICTURES + 1) {
      problems.push(`${label}: a service page shows ${SERVICE_PICTURES} pictures in its body at most (a before-and-after pair counts as one), beside its most important sections; "photos" names ${page.photos.length}`);
    }
    if (page.kind === 'service') for (const file of (Array.isArray(page.photos) ? page.photos : []).filter(isArt).slice(0, SERVICE_PICTURES + 1)) bodyArt.add(file);
  }
  // A service page's body picture is art only where no photo fits; it does not count against the cap.
  const capped = [...drawn.keys()].filter((file) => !bodyArt.has(file));
  if (plan.preview && capped.length > ART_MOST) problems.push(`the preview's plan marks ${capped.length} illustrations besides service pages' body pictures, ${ART_MOST} at most: keep the slots a customer sees first`);
  for (const page of pages.filter((entry) => entry.action !== undefined && typeof entry.path === 'string')) {
    const label = `page ${page.path}`;
    const { label: words, href } = page.action ?? {};
    if (page.kind !== 'page' || page.stub) problems.push(`${label}: "action" is for a built page of kind "page" whose job is not the site's booking`);
    if (typeof words !== 'string' || !words.trim() || typeof href !== 'string' || !href.trim()) {
      problems.push(`${label}: "action" is { "label", "href" }`);
      continue;
    }
    if (/^https?:\/\//i.test(href)) {
      if (links && !links.has(linkKey(href))) problems.push(`${label}: "action" goes to ${href}, which the capture does not hold: use the business's own link, as the capture has it`);
    } else if (!href.startsWith('/')) problems.push(`${label}: "action" goes to a page of the plan (/path/) or the business's own link (https://...)`);
    else if (known(href.split('#')[0], `${label} "action"`) && stubs.has(pathOf(href.split('#')[0]))) problems.push(`${label}: "action" goes to ${href}, which is a stub`);
    if ((page.checks ?? []).includes('enquiry-step-on-page')) problems.push(`${label}: its job is its "action", not an enquiry: drop "enquiry-step-on-page"`);
  }
  const privacy = pages.filter((page) => page.privacy !== undefined && typeof page.path === 'string');
  const policies = map.pages.filter((record) => !record.group && record.state === 'saved' && PRIVACY.test(pathOf(record.url))).map((record) => pathOf(record.url));
  if (!privacy.length) problems.push(`no page is the privacy page: mark one "privacy": ${policies.length ? `"kept" (the original's, ${policies[0]}, in its "from")` : '"written" (the original has none: a new page, written from the business\'s facts)'}`);
  if (privacy.length > 1) problems.push(`"privacy" marks ${privacy.map((page) => page.path).join(' and ')}: one page is the privacy page`);
  for (const page of privacy.slice(0, 1)) {
    const label = `page ${page.path}`;
    const from = (Array.isArray(page.from) ? page.from : []).map(pathOf);
    if (!['kept', 'written'].includes(page.privacy)) problems.push(`${label}: "privacy" is "kept" (the original's own policy) or "written" (a plain one, the original having none)`);
    if (page.kind !== 'page') problems.push(`${label}: the privacy page is of kind "page"`);
    if (plan.preview && !page.stub) problems.push(`${label}: in a preview the privacy page is a stub`);
    if (page.privacy === 'kept' && !from.length) problems.push(`${label}: "kept" keeps the original's policy, so "from" names its page`);
    if (policies.length && (page.privacy !== 'kept' || !policies.some((path) => from.includes(path)))) problems.push(`${label}: the original has a privacy policy (${policies.join(', ')}): keep it, "privacy": "kept" with it in "from"`);
  }
  problems.push(...checkServiceArea({ plan, pages, captured, areas }));
  const batched = new Map();
  for (const path of batches.flat()) if (known(path, '"writerBatches"')) batched.set(pathOf(path), (batched.get(pathOf(path)) ?? 0) + 1);
  const revised = new Set(pages.filter((page) => page.carried && page.revise && typeof page.path === 'string').map((page) => pathOf(page.path)));
  for (const path of paths) {
    if (stubs.has(path)) {
      if (batched.has(path)) problems.push(`${path} is a stub, so it belongs in no writer batch`);
      continue;
    }
    if (carried.has(path) && !revised.has(path)) {
      if (batched.has(path)) problems.push(`${path} is carried from the preview with nothing to change, so it belongs in no writer batch (or say what to change in "revise")`);
      continue;
    }
    if (!batched.has(path)) problems.push(`${path} is in no writer batch`);
    else if (batched.get(path) > 1) problems.push(`${path} is in more than one writer batch`);
  }

  // Kept: at an address the original has. New: at an address it does not have (a new page, or one that moved).
  const kept = pages.filter((page) => typeof page.path === 'string' && captured.has(pathOf(page.path))).length;
  return {
    problems,
    counts: { pages: pages.length, kept, new: pages.length - kept, merged, redirected: redirects.length, stubs: stubs.size, preview: plan.preview === true, carried: carried.size, revised: revised.size, reference: regions && REGION.test(plan.region ?? '') ? regions.has(plan.region) : null },
  };
}

/**
 * services.json against the plan (agents/plan.md, "The services"): every service has a page of the plan, a page of
 * its own; "pinned" is the first one or two services' pages and "navServices" the first five's, in the list's order;
 * each new page of the service gap is a service's. `services` null: the file is missing.
 */
export function checkServices({ plan, services, paths }) {
  if (services === null) return [`${SERVICES_FILE} is missing: the services, ranked, which the plan's pinned and menu pages and the service gap follow. "npm run -s services" drafts it (agents/plan.md, "The services")`];
  const problems = validate(services, { pages: true }).map((problem) => `${SERVICES_FILE}: ${problem}`);
  if (problems.length) return problems;
  const pages = services.services.map((service) => pathOf(service.page));
  const owner = new Map();
  services.services.forEach((service, at) => {
    const path = pages[at];
    if (!paths.has(path)) problems.push(`${SERVICES_FILE}: "${service.name}" names ${service.page}, which is not a page of the plan: every service has a page of its own`);
    else if (owner.has(path)) problems.push(`${SERVICES_FILE}: "${service.name}" and "${owner.get(path)}" share ${service.page}: one page a service, none merged away (or one entry, where they are one service)`);
    else owner.set(path, service.name);
  });
  const pinned = (plan.pinned ?? []).map(pathOf);
  const top = pages.slice(0, PINNED_MOST);
  if (pages.length && (!pinned.length || pinned.length > PINNED_MOST || pinned.some((path, at) => path !== top[at]))) {
    problems.push(`"pinned" is the first service's page in ${SERVICES_FILE}, or the first two's, in its order: ${JSON.stringify(top.slice(0, 1))} or ${JSON.stringify(top)}; it has ${JSON.stringify(plan.pinned ?? [])}. Reorder the list, or the pins`);
  }
  // The menu: the top five services' pages, in order; fewer only where the list is shorter, or a preview's page cap
  // can't build them all (then the top ones, the pinned at least).
  const nav = navOf(services).map((service) => pathOf(service.page));
  const listed = (plan.navServices ?? []).map(pathOf);
  const fewest = plan.preview ? Math.max(1, pinned.length) : nav.length;
  if (nav.length && (listed.length < Math.min(fewest, nav.length) || listed.some((path, at) => path !== nav[at]))) {
    problems.push(`"navServices" is the first ${SEARCHES} services' pages in ${SERVICES_FILE}, in its order${plan.preview ? ' (a preview may stop short, keeping the pinned)' : ''}: ${JSON.stringify(nav)}; it has ${JSON.stringify(plan.navServices ?? [])}`);
  }
  for (const gap of Array.isArray(plan.serviceGap) ? plan.serviceGap : []) {
    if (typeof gap.page === 'string' && gap.page && !owner.has(pathOf(gap.page))) problems.push(`serviceGap "${gap.service}" names ${gap.page}, which is no service's page in ${SERVICES_FILE}: list the service there`);
  }
  return problems;
}

/**
 * The service area: one sentence in the home page's map section names the base and the nearest suburbs the business
 * claims, ten at most, filled with the nearest others where it claims fewer than ten; a list of suburbs only on the
 * original's own areas page (agents/plan.md, "The service area").
 */
function checkServiceArea({ plan, pages, captured, areas }) {
  const problems = [];
  const area = plan.serviceArea;
  const home = pages.find((page) => page.kind === 'home');
  const lists = pages.filter((page) => typeof page.path === 'string' && page.blocks?.includes('service-area'));
  if (!area) {
    if (home?.blocks?.some((block) => block === 'map' || block === 'area')) problems.push('"serviceArea" is missing: the home page\'s map section names the areas the business serves (npm run areas)');
    for (const page of lists) problems.push(`page ${page.path}: a "service-area" block lists suburbs on the original's own areas page only, named in "serviceArea.areasPage"`);
    return problems;
  }
  const label = '"serviceArea"';
  if (!STATES.includes(area.states)) problems.push(`${label}: "states" is what the business says of where it works: ${STATES.join(', ')}`);
  const claimed = Array.isArray(area.claimed) ? area.claimed : (problems.push(`${label}: "claimed" is a list of { name, source } ([] where it names no suburb)`), []);
  for (const entry of claimed) if (!entry?.name || !entry?.source) problems.push(`${label}: a "claimed" entry needs "name" and "source": ${JSON.stringify(entry)}`);
  for (const entry of Array.isArray(area.region) ? area.region : []) if (!entry?.claim || !entry?.source) problems.push(`${label}: a "region" entry needs "claim" (its words) and "source": ${JSON.stringify(entry)}`);
  const named = Array.isArray(area.named) ? area.named : (problems.push(`${label}: "named" lists the suburbs the map sentence names, base first ([] for none)`), []);
  if (named.length > NAMED) problems.push(`${label}: "named" has ${named.length}; ${NAMED} at most`);
  const lower = (name) => String(name).toLowerCase();
  const known = new Set([area.base, ...claimed.map((entry) => entry?.name)].filter(Boolean).map(lower));
  const unstated = named.filter((name) => !known.has(lower(name)));
  if ((claimed.length || unstated.length) && !areas) problems.push(`${label}: ${claimed.length ? 'suburbs are claimed' : '"named" has suburbs not claimed'}, but there is no capture/areas.json: run npm run areas`);
  // Fewer than ten claimed: the nearest others fill the ten, as npm run areas chose them. Never for project places.
  const nearest = new Set((claimed.length < NAMED && area.states !== 'projects' && Array.isArray(areas?.named) ? areas.named : []).map(lower));
  for (const name of unstated) {
    if (nearest.has(lower(name))) continue;
    if (claimed.length >= NAMED || area.states === 'projects') problems.push(`${label}: "named" has ${name}, which the business does not claim: name only the base and suburbs in "claimed"${area.states === 'projects' ? ' (project places only)' : ` (it claims ${NAMED} or more)`}`);
    else if (areas) problems.push(`${label}: "named" has ${name}, which the business does not claim and capture/areas.json does not name: under ${NAMED} claimed, only the nearest it chose fill the rest`);
  }
  const areasPage = area.areasPage ? pages.find((page) => typeof page.path === 'string' && pathOf(page.path) === pathOf(area.areasPage)) : null;
  if (area.areasPage) {
    const original = areasPage && (captured.has(pathOf(areasPage.path)) || (areasPage.from ?? []).some((address) => captured.has(pathOf(address))));
    if (!areasPage) problems.push(`${label}: "areasPage" names ${area.areasPage}, which is not a page of the plan`);
    else if (!original) problems.push(`${label}: "areasPage" is the original's own areas page: ${area.areasPage} is at no address the original had, and keeps no page's words`);
  }
  for (const page of lists) if (!areasPage || pathOf(page.path) !== pathOf(areasPage.path)) problems.push(`page ${page.path}: a "service-area" block lists suburbs on the original's own areas page only${area.areasPage ? ` (${area.areasPage})` : ', named in "serviceArea.areasPage"'}: the home page's map sentence names the rest`);
  return problems;
}

/** The --preview-pages value: a whole number from 1, else (unfilled, as the setting's raw text) the default. */
export function previewCap(value) {
  const cap = Number(value);
  return Number.isInteger(cap) && cap >= 1 ? cap : PREVIEW_PAGES;
}

/** A file at this path once npm run assemble has run: in public/, or a document or photo it copies from capture/. */
export function servedFile(project, path) {
  const file = path.replace(/^\/+/, '');
  const at = (dir) => existsSync(resolve(project, dir, file)) && statSync(resolve(project, dir, file)).isFile();
  return Boolean(file) && (at('public') || (/^(images|resources)\//.test(file) && at('capture')));
}

export function legalSections(folder) {
  const regions = new Map();
  if (!folder || !existsSync(folder)) return regions;
  for (const index of readdirSync(folder).filter((name) => name.endsWith('.md'))) {
    const region = index.slice(0, -3);
    const dir = resolve(folder, region);
    regions.set(region, new Set(existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith('.md')).map((name) => name.slice(0, -3)) : []));
  }
  return regions;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log(HELP);
    process.exit(0);
  }
  const option = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
  const capture = resolve(option('--capture', 'capture'));
  const planFile = resolve(option('--plan', 'plan.json'));
  const read = (file, hint) => {
    if (!existsSync(file)) {
      console.error(`check-plan: ${file} is missing${hint ? `: ${hint}` : ''}`);
      process.exit(2);
    }
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      console.error(`check-plan: ${file} is not valid JSON (${error.message})`);
      process.exit(2);
    }
  };
  const here = dirname(fileURLToPath(import.meta.url));
  const catalogue = ['../references/catalogue.json', '../../references/catalogue.json'].map((path) => resolve(here, path)).find(existsSync);
  const legal = ['../references/legal', '../../references/legal'].map((path) => resolve(here, path)).find(existsSync);
  const plan = read(planFile);
  const { problems, counts } = checkPlan({
    plan,
    map: read(resolve(capture, 'site-map.json'), 'run the capture first'),
    inventory: read(resolve(capture, 'inventory.json'), 'run "npm run inventory" first'),
    checkIds: new Set(read(catalogue ?? resolve(here, '../references/catalogue.json')).checks.map((check) => check.id)),
    fileExists: (file) => existsSync(resolve(dirname(planFile), file)),
    served: (path) => servedFile(dirname(planFile), path),
    photosText: existsSync(resolve(dirname(planFile), 'photos.txt')) ? readFileSync(resolve(dirname(planFile), 'photos.txt'), 'utf8') : null,
    previewPlan: existsSync(resolve(dirname(planFile), 'plan-preview.json')) ? read(resolve(dirname(planFile), 'plan-preview.json')) : null,
    named: new Set(namedSources(capture).keys()),
    regions: legalSections(legal),
    links: capturedLinks(capture),
    previewPages: previewCap(option('--preview-pages', '')),
    areas: existsSync(resolve(capture, 'areas.json')) ? read(resolve(capture, 'areas.json')) : null,
    services: existsSync(resolve(dirname(planFile), SERVICES_FILE)) ? read(resolve(dirname(planFile), SERVICES_FILE)) : null,
  });
  if (problems.length) {
    console.error(`check-plan: ${problems.length} problem${problems.length === 1 ? '' : 's'}\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
    process.exit(1);
  }
  const preview = counts.preview ? ` A preview: ${counts.pages - counts.stubs} built, ${counts.stubs ? `${counts.stubs} left as stubs` : 'no stubs (the preview is the whole site)'}.` : '';
  const after = counts.carried ? ` Carried from the preview: ${counts.carried} (${counts.revised} to revise); ${counts.pages - counts.carried} new; ${counts.pages - counts.carried + counts.revised} to write.` : '';
  const reference = counts.reference === false ? ` No reference for region "${plan.region}" yet (references/legal/${plan.region}/): the agents try not to invent claims, and the finish says so.` : '';
  console.log(`check-plan: ok. ${counts.pages} pages (${counts.kept} at their own address, ${counts.new} at a new one), ${counts.merged} merged into another page, ${counts.redirected} redirects.${preview}${after}${reference}`);
}
