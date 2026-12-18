#!/usr/bin/env node
/**
 * The business's services: one list, made once and used by both the website build (agents/plan.md, "The services")
 * and the profile audit (agents/profile.md, "6. The services, then the rivals"). This drafts the candidates from what
 * the run has read, each with the reasons it may be a main service, best first; the step that owns the list judges
 * them and finishes the file; `--check` checks it. Node's own modules only: the audit runs it from the plugin's copy,
 * with nothing installed. `--help` gives the rules.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SERVICES_FILE = 'services.json';
/** The services the audit searches on Maps, and the website's menu lists (navServices): the top five. */
export const SEARCHES = 5;
/** The website's pinned pages, first in every page's related cards: the top one or two services. */
export const PINNED_MOST = 2;
/** The most candidates a draft lists. */
export const CANDIDATES = 25;
/**
 * Google categories so broad that sharing one says nothing about the trade. Google gives some to businesses it can't
 * place ("Service establishment", "Corporate office"); others name no trade at all. The audit's other-trade rule
 * (scripts/gbp-checks.mjs byTrade) never counts one as a match, and a draft never makes one a service.
 */
export const CATCH_ALL = ['Service establishment', 'Corporate office', 'Establishment', 'Point of interest', 'Business', 'Company', 'Store', 'Business to business service'];
const CATCH = new Set(CATCH_ALL.map((name) => name.toLowerCase()));
export const isCatchAll = (category) => CATCH.has(String(category ?? '').replace(/\s+/g, ' ').trim().toLowerCase());

export const HELP = `usage: npm run -s services [-- --again]           the website build: drafts ${SERVICES_FILE} in the project
       npm run -s services -- --check                 checks it
       node <plugin>/template/scripts/services.mjs --audit <audit folder> [--again] [--check]
The business's services, one list for the website build and the profile audit. It drafts the candidates, best first,
each with the reasons it may be a main service, from four places:
  The site      the services its menus, headings and lists name (website: capture/inventory.json "named_services",
                and whether the home page names each; audit: the menu and headings of the pages site-nap saved in
                data/pages/, the home page first), and the page about each.
  The profile   its Google categories (the first is the primary) and its services (website: capture/gbp.txt's
                "category:"; audit: data/profile.json). Catch-all categories (${CATCH_ALL.join(', ')}) are left out.
  The reviews   what customers say they hired the business for: Google's review topics (reviews.json "topics", or the
                audit's data/reviews.json read.topics), else the words most repeated (audit), and each kept review's
                "about" (website).
  Emphasis      in the menu, on the home page, a page of its own, named on many pages.
It writes ${SERVICES_FILE} (website: the project folder; audit: data/) with "draft": true:
  { "draft", "made_by": "plan" | "profile", "made_at", "services": [{ "name", "search", "reasons", "page" }],
    "notes" }
"name" is the business's own name for it, "search" the phrase a customer would type: a Google category's or preset
service's words where one matched, else the name. "notes" lists what matched no candidate (a review topic, a
category) for the step to judge. A file that is no longer a draft is never overwritten without --again.
The step then judges it (keeps the real services, merges two names for one, sets "search", ranks by what the business
earns from and leads with, edits the reasons) and takes "draft" out.
--check fails: no "services" list; still a draft; a service with no "name", "search" or "reasons"; two with one name or
one search; "trade" not "own" or "other"; "tried" not a list; "trade_why" empty; "matched" not "N of M"; on the
website, a service with no "page". Then it prints the list: the top ${PINNED_MOST} are the website's pinned pages, the
top ${SEARCHES} its menu's services and the audit's searches (a service whose "search" the audit found another trade,
"trade": "other", is skipped).`;

const FILLER = new Set(['and', 'or', 'the', 'a', 'an', 'of', 'for', 'to', 'in', 'on', 'at', 'by', 'with', 'from', 'our', 'your', 'my', 'we', 'you', 'service', 'services', 'solution', 'solutions', 'specialist', 'specialists', 'expert', 'experts', 'professional', 'professionals', 'local', 'best', 'quality', 'affordable']);
/** A word as a match takes it: plurals and -er, -ers, -ing taken off where four letters or more are left. */
export function stem(word) {
  let out = word;
  if (out.length > 4 && out.endsWith('ies')) out = `${out.slice(0, -3)}y`;
  else if (out.length > 3 && /[^su]s$/.test(out)) out = out.slice(0, -1);
  for (const end of ['ing', 'er']) if (out.endsWith(end) && out.length - end.length >= 4) return out.slice(0, -end.length);
  return out;
}
/** The words that say what a service is, stemmed, filler left out. */
export function words(text) {
  return new Set(String(text ?? '').toLowerCase().replace(/&/g, ' ').split(/[^\p{L}\p{N}]+/u).filter((word) => word && !FILLER.has(word)).map(stem));
}
/** Two names for one service: one's words all among the other's, with two more at most ("seo audit", "local seo audit"). */
export function related(a, b) {
  const [x, y] = [words(a), words(b)];
  if (!x.size || !y.size) return false;
  const [small, large] = x.size <= y.size ? [x, y] : [y, x];
  return large.size - small.size <= 2 && [...small].every((word) => large.has(word));
}
/** How far a phrase's words are from a name's: the words one has and the other lacks. */
const distance = (a, b) => {
  const [x, y] = [words(a), words(b)];
  return [...x].filter((word) => !y.has(word)).length + [...y].filter((word) => !x.has(word)).length;
};
const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const nth = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/**
 * The candidates, best first, each with its reasons. `site`: [{ name, menu (its place in the menu from 1, or true),
 * home, heading, pages (how many name it), page }]; `categories`: the profile's, the primary first; `presets`: the
 * profile's services; `topics`: [{ topic, count }], Google's review topics or the words most repeated (`kind`:
 * "topic" or "word"); `about`: what each kept review says it was for. Returns { services, notes }.
 */
export function draftServices({ site = [], categories = [], presets = [], topics = [], about = [] }) {
  const entries = [];
  const find = (text) => entries.find((entry) => related(entry.name, text));
  // A category or a preset service joins a candidate only as wide or narrower: "Plumber" is not "Roof plumbing".
  const within = (text) => entries.find((entry) => related(entry.name, text) && [...words(entry.name)].every((word) => words(text).has(word)));
  const take = (name, match = find) => {
    const found = match(name);
    if (found) return found;
    const entry = { name: clean(name), reviews: 0, topics: [] };
    entries.push(entry);
    return entry;
  };
  for (const item of site) {
    if (!clean(item.name) || !words(item.name).size) continue;
    const entry = take(item.name);
    if (typeof item.menu === 'number') entry.menu = typeof entry.menu === 'number' ? Math.min(entry.menu, item.menu) : item.menu;
    else if (item.menu && !entry.menu) entry.menu = true;
    if (item.home) entry.home = true;
    if (item.heading) entry.heading = true;
    entry.pages = Math.max(entry.pages ?? 0, item.pages ?? 0);
    if (item.page && !entry.page) entry.page = item.page;
  }
  const notes = [];
  categories.map(clean).filter(Boolean).forEach((category, at) => {
    if (isCatchAll(category)) return;
    const entry = take(category, within);
    if (!entry.category || distance(category, entry.name) < distance(entry.category, entry.name)) entry.category = category;
    if (!at) entry.primary = true;
  });
  for (const preset of presets.map(clean).filter(Boolean)) {
    const entry = take(preset, within);
    if (!entry.preset || distance(preset, entry.name) < distance(entry.preset, entry.name)) entry.preset = preset;
  }
  const missed = [];
  for (const { topic, count, kind = 'topic' } of topics) {
    // A word repeated in one review says nothing; and a lone word that matches nothing is noise, not a missed service.
    if (kind === 'word' && !(count >= 2)) continue;
    const entry = clean(topic) && find(topic);
    if (entry) entry.topics.push({ topic: clean(topic), count, kind });
    else if (clean(topic) && kind === 'topic') missed.push(`${clean(topic)} (${count})`);
  }
  if (missed.length) notes.push(`Review topics no candidate matched: ${missed.join(', ')}. A service customers hire it for that the site doesn't name?`);
  const unsaid = [];
  for (const phrase of about.flatMap((text) => String(text ?? '').split(';')).map(clean).filter(Boolean)) {
    const entry = find(phrase);
    if (entry) entry.reviews += 1;
    else unsaid.push(phrase);
  }
  if (unsaid.length) notes.push(`What kept reviews were for that no candidate matched: ${[...new Set(unsaid)].join('; ')}.`);

  const scored = entries.map((entry, order) => {
    const reasons = [];
    let score = 0;
    const add = (reason, points) => {
      reasons.push(reason);
      score += points;
    };
    if (entry.primary) add("the profile's primary Google category", 5);
    else if (entry.category) add('a Google category on the profile', 2.5);
    if (entry.preset) add('a service on the Google profile', 1.5);
    if (typeof entry.menu === 'number') add(entry.menu === 1 ? 'first in the menu' : `in the menu (${nth(entry.menu)})`, 3 + Math.max(0, 1.5 - (entry.menu - 1) * 0.25));
    else if (entry.menu) add('in the menu', 3);
    if (entry.home) add('on the home page', 2);
    if (entry.page) add('a page of its own', 2);
    if (entry.heading && !entry.home) add('a heading on the site', 1);
    if ((entry.pages ?? 0) >= 3) add(`named on ${entry.pages} pages`, 0.5);
    for (const { topic, count, kind } of entry.topics) add(kind === 'word' ? `"${topic}" in ${plural(count, 'review')}` : `a Google review topic, "${topic}" (${plural(count, 'review')})`, Math.min(count, 10) * 0.3);
    if (entry.reviews) add(`named in ${plural(entry.reviews, 'kept review')}`, Math.min(entry.reviews, 10) * 0.4);
    const search = clean(entry.category ?? entry.preset ?? entry.name).toLowerCase();
    return { score, order, service: { name: entry.name, search, reasons: reasons.length ? reasons : ['named on the site'], page: entry.page ?? null } };
  });
  const services = scored.sort((a, b) => b.score - a.score || a.order - b.order).slice(0, CANDIDATES).map((entry) => entry.service);
  return { services, notes };
}

/** The problems with a finished list; `pages`: the website's, where every service has a page. */
export function validate(file, { pages = false } = {}) {
  if (!file || typeof file !== 'object' || !Array.isArray(file.services)) return ['it has no "services" list'];
  const problems = [];
  if (file.draft) problems.push('it is still the draft: judge each candidate, then take "draft" out');
  if (!file.services.length && !(Array.isArray(file.notes) && file.notes.length)) problems.push('it lists no service: list them, or say in "notes" why the business has none');
  const names = new Map();
  const searches = new Map();
  file.services.forEach((service, at) => {
    const label = `services[${at}]${clean(service?.name) ? ` "${clean(service.name)}"` : ''}`;
    if (!service || typeof service !== 'object') return problems.push(`${label} is not an object`);
    if (!clean(service.name)) problems.push(`${label} has no "name": the business's own name for it`);
    if (!clean(service.search)) problems.push(`${label} has no "search": the phrase a customer would type`);
    if (!Array.isArray(service.reasons) || !service.reasons.length || service.reasons.some((reason) => !clean(reason))) problems.push(`${label} has no "reasons": why it ranks where it does`);
    if (pages && !(typeof service.page === 'string' && service.page.trim())) problems.push(`${label} has no "page": every service the business offers has a page of its own`);
    if (service.page !== undefined && service.page !== null && typeof service.page !== 'string') problems.push(`${label}: "page" is a path or an address, or null`);
    if (service.trade !== undefined && service.trade !== null && !['own', 'other'].includes(service.trade)) problems.push(`${label}: "trade" is "own" or "other" (the audit's Maps check of its search)`);
    if (service.tried !== undefined && !(Array.isArray(service.tried) && service.tried.every((phrase) => clean(phrase)))) problems.push(`${label}: "tried" lists the search phrases found another trade`);
    if (service.trade_why !== undefined && service.trade_why !== null && !clean(service.trade_why)) problems.push(`${label}: "trade_why" is the audit's reason for its trade call, in a line`);
    if (service.matched !== undefined && service.matched !== null && !/^\d+ of \d+$/.test(clean(service.matched))) problems.push(`${label}: "matched" is how many of its search's top rows share a category with the profile, as "2 of 5"`);
    const name = clean(service.name).toLowerCase();
    const search = clean(service.search).toLowerCase();
    if (name && names.has(name)) problems.push(`${label} has the name of services[${names.get(name)}]: one entry a service`);
    if (search && searches.has(search)) problems.push(`${label} has the search of services[${searches.get(search)}]: give each its own`);
    if (name) names.set(name, at);
    if (search) searches.set(search, at);
  });
  return problems;
}

/** The audit's searches: the top five services whose search the audit hasn't found another trade. */
export const searchesOf = (file, most = SEARCHES) => (file?.services ?? []).filter((service) => service?.trade !== 'other').slice(0, most);
/** The website's menu services: the top five. Its pinned pages are the top one or two (PINNED_MOST). */
export const navOf = (file) => (file?.services ?? []).slice(0, SEARCHES);

/** A page's visible text, tags dropped and entities put back, enough for a menu's words or a heading's. */
export function plain(html) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘' };
  return clean(
    String(html ?? '')
      .replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name) => (name[0] === '#' ? String.fromCodePoint(name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1))) : (named[name.toLowerCase()] ?? whole))),
  );
}
/** Menu words that name a page, not a service. */
const NOT_A_SERVICE = /^(home|about( us)?|contact( us)?|blog|news|faqs?|gallery|reviews|testimonials|book( now| online)?|get a quote|(free )?quote|shop|cart|log ?in|sign ?in|account|privacy( policy)?|terms.*|careers|jobs|our work|projects|portfolio|(our )?services|what we do|team|our team|meet the team|menu|locations?|areas?( we service| served)?|service areas?|resources|links|specials|offers|pricing|prices|why us|why choose us|enquire( now)?|call( us)?( now)?|more|read more|learn more|see more|view all|search|skip to content)$/i;

/**
 * The site's candidates from the pages the audit saved (site-nap's data/pages/), the home page first: each link in a
 * <nav> or <header> to the site's own pages, numbered in the home page's menu order, and each short h2 or h3 heading.
 */
export function siteFromPages(pages, site) {
  let host = null;
  try {
    host = new URL(site).hostname.replace(/^www\./, '');
  } catch {
    /* No address: every link is taken. */
  }
  const found = new Map();
  let place = 0;
  const note = (name, { link = null, home = false, heading = false }) => {
    const text = clean(String(name ?? '').replace(/[→›»>←‹«]+/g, ' '));
    if (!text || text.length > 60 || text.split(' ').length > 6 || /[?!:.]$/.test(text) || NOT_A_SERVICE.test(text) || !/\p{L}{3}/u.test(text)) return null;
    const key = text.toLowerCase();
    if (!found.has(key)) found.set(key, { name: text, pages: 0, home: false, heading: false, menu: null, page: null });
    const entry = found.get(key);
    if (link && home && entry.menu === null) entry.menu = (place += 1);
    if (link && !entry.page) entry.page = link;
    if (home) entry.home = true;
    if (heading) entry.heading = true;
    return entry;
  };
  pages.forEach(({ url, html }, index) => {
    const home = index === 0;
    const here = new Set();
    const mark = (entry) => entry && here.add(entry);
    for (const [block] of String(html ?? '').matchAll(/<(nav|header)\b[\s\S]*?<\/\1\s*>/gi)) {
      for (const [, href, inner] of block.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
        let link;
        try {
          link = new URL(href.replace(/&amp;/g, '&'), url ?? site);
        } catch {
          continue;
        }
        if (!/^https?:$/.test(link.protocol) || (host && link.hostname.replace(/^www\./, '') !== host)) continue;
        if (link.pathname === '/' || /\.(pdf|jpe?g|png|webp|svg)$/i.test(link.pathname)) continue;
        mark(note(plain(inner), { link: link.href, home }));
      }
    }
    for (const [, inner] of String(html ?? '').matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]\s*>/gi)) mark(note(plain(inner), { home, heading: true }));
    for (const entry of here) entry.pages += 1;
  });
  return [...found.values()].map((entry) => ({ ...entry, menu: entry.menu ?? false }));
}

/** gbp.txt's categories: "category: A" or "categories: A, B", the primary first. */
export function gbpCategories(text) {
  const line = String(text ?? '').split('\n').find((row) => /^categor(y|ies):/i.test(row.trim()));
  if (!line) return [];
  return line.trim().replace(/^categor(y|ies):/i, '').split(/,|·|\|/).map(clean).filter((value) => value && !/^\(none/i.test(value));
}

const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);

/** The website's draft, from the project's capture, gbp.txt and reviews.json. */
export function websiteInputs(project) {
  const capture = join(project, 'capture');
  const inventory = readJson(join(capture, 'inventory.json'));
  const index = readJson(join(capture, 'index.json'));
  const homeFile = Object.entries(index?.pages ?? {}).find(([url]) => {
    try {
      return new URL(url).pathname.replace(/\/+$/, '') === '';
    } catch {
      return false;
    }
  })?.[1];
  const homeText = homeFile && existsSync(join(capture, homeFile)) ? readFileSync(join(capture, homeFile), 'utf8').toLowerCase() : '';
  const site = (inventory?.named_services ?? []).map((entry) => ({
    name: entry.name,
    menu: (entry.where ?? []).includes('menu'),
    heading: (entry.where ?? []).includes('heading'),
    home: Boolean(homeText && clean(entry.name) && homeText.includes(clean(entry.name).toLowerCase())),
    pages: Number(entry.mentioned_on) || 0,
    page: entry.page ?? null,
  }));
  const gbp = existsSync(join(capture, 'gbp.txt')) ? readFileSync(join(capture, 'gbp.txt'), 'utf8') : '';
  const reviews = readJson(join(project, 'reviews.json'));
  return {
    site,
    categories: gbpCategories(gbp),
    presets: [],
    topics: (reviews?.topics ?? []).map((entry) => (Array.isArray(entry) ? { topic: entry[0], count: entry[1] } : entry)).map((entry) => ({ topic: entry.topic, count: entry.count, kind: 'topic' })),
    about: (reviews?.fiveStar ?? []).map((review) => review.about).filter(Boolean),
  };
}

/** The audit's draft, from data/site.json and the pages site-nap saved, data/profile.json and data/reviews.json. */
export function auditInputs(dir) {
  const data = join(dir, 'data');
  const site = readJson(join(data, 'site.json'));
  const slug = (url) => (new URL(url).pathname.replace(/^\/|\/$/g, '').replace(/[^a-z0-9]+/gi, '-') || 'home').slice(0, 60);
  const saved = existsSync(join(data, 'pages')) ? new Set(readdirSync(join(data, 'pages'))) : new Set();
  const pages = (site?.pages ?? [])
    .map((page) => {
      try {
        const file = `${slug(page.url)}.html`;
        return saved.has(file) ? { url: page.url, html: readFileSync(join(data, 'pages', file), 'utf8') } : null;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  const place = readJson(join(data, 'profile.json'))?.place ?? {};
  const read = readJson(join(data, 'reviews.json'))?.read ?? {};
  const topics = Array.isArray(read.topics) && read.topics.length
    ? read.topics.map((entry) => (Array.isArray(entry) ? { topic: entry[0], count: entry[1] } : entry)).map((entry) => ({ ...entry, kind: 'topic' }))
    : (read.words_repeated ?? []).map(([topic, count]) => ({ topic, count, kind: 'word' }));
  return {
    site: siteFromPages(pages, site?.servedAt ?? site?.site),
    categories: place.categories ?? [],
    presets: (place.services ?? []).flatMap((group) => group?.services ?? []).filter(Boolean),
    topics,
    about: [],
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log(HELP);
    process.exit(0);
  }
  const at = args.indexOf('--audit');
  const audit = at === -1 ? null : resolve(args[at + 1] ?? '.');
  const file = audit ? join(audit, 'data', SERVICES_FILE) : resolve(SERVICES_FILE);
  if (args.includes('--check')) {
    if (!existsSync(file)) {
      console.error(`services: no ${file}: draft it first (${audit ? `--audit ${args[at + 1]}` : 'npm run -s services'})`);
      process.exit(2);
    }
    let list;
    try {
      list = JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      console.error(`services: ${file} is not valid JSON (${error.message})`);
      process.exit(2);
    }
    const problems = validate(list, { pages: !audit });
    if (problems.length) {
      console.error(`services: ${problems.length} problem${problems.length === 1 ? '' : 's'}\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
      process.exit(1);
    }
    const searched = new Set(searchesOf(list));
    console.log(`services: ok, ${plural(list.services.length, 'service')}.`);
    list.services.forEach((service, index) => {
      const roles = audit ? (searched.has(service) ? ['searched'] : service.trade === 'other' ? ['another trade'] : []) : [...(index < PINNED_MOST ? ['may be pinned'] : []), ...(index < SEARCHES ? ['in the menu'] : [])];
      console.log(`  ${index + 1}. ${service.name}: "${service.search}"${roles.length ? ` [${roles.join(', ')}]` : ''}`);
    });
    process.exit(0);
  }
  if (existsSync(file) && !args.includes('--again')) {
    let finished = true;
    try {
      finished = !JSON.parse(readFileSync(file, 'utf8')).draft;
    } catch {
      finished = false;
    }
    if (finished) {
      console.error(`services: ${file} is finished already; --again drafts it afresh, losing its judgement`);
      process.exit(2);
    }
  }
  const inputs = audit ? auditInputs(audit) : websiteInputs(process.cwd());
  const { services, notes } = draftServices(inputs);
  writeFileSync(file, `${JSON.stringify({ draft: true, made_by: audit ? 'profile' : 'plan', made_at: new Date().toISOString().slice(0, 10), services, notes }, null, 1)}\n`);
  console.log(`services: drafted ${plural(services.length, 'candidate')} in ${file}, best first. Judge each: keep the real services, merge two names for one, set "search", rank by what the business earns from and leads with, then take "draft" out and run it again with --check.`);
  services.forEach((service, index) => console.log(`  ${index + 1}. ${service.name}: "${service.search}" (${service.reasons.join('; ')})`));
  for (const line of notes) console.log(`  note: ${line}`);
}
