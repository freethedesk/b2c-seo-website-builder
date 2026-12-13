#!/usr/bin/env node
/**
 * The hand-over of a full build. From the run's own files it writes handover/ in the project, a short Markdown file
 * for each thing the person may want to look at (written for the business's owner: plain words, numbered items, each
 * with its pages and what to do), and prints what the chat says: the site, a line on what was built, how many things
 * need the person's answer before it goes live, the next steps, and a numbered menu of the files that have something.
 * Nothing in it is made up: every item comes from a file the run wrote (plan.json, claims.json, fact-check.json, the
 * capture, the content, reviews.json, LAUNCH.md, legal/report.json, .handoff/).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import matter from 'gray-matter';

import { legalSections, pathOf } from './check-plan.mjs';

export const HELP = `usage: npm run -s handover [-- --legal offer|always|never] [-- --at <address>] [-- --project <folder>]
The hand-over of a full build (not a preview). Writes handover/ in the project folder from the run's own files, then
prints the chat's summary and its numbered menu. Run it again after a change: it rewrites handover/.
  --legal    the legal_pass setting. offer: the menu offers the legal check until legal/report.json exists; always or
             offer, once the report exists: its concerns are handover/legal.md; never: neither. Unfilled: offer.
  --at       the address the site is served at, for the first line.
Reads: plan.json, claims.json, fact-check.json, capture/site-map.json, capture/inventory.json, reviews.json,
src/content/ (the pages and business.ts), LAUNCH.md, legal/report.json, run.json, .handoff/problems.md,
.handoff/site-findings.md (signs the old site was hacked, a line each: "- <its page>: <what it held>"), and
.handoff/finish.json: { "factCheck": <the workflow's factCheck>, "reviews": "<why the site has no reviews>" }.
Writes: handover/README.md, and each of confirm.md, wording.md, seo.md, left-out.md, choices.md, problems.md,
going-live.md, legal.md that has something; tokens.md, what the run used beside its estimate.`;

/** A Google profile with fewer reviews than this is worth more. */
export const FEW_REVIEWS = 20;
const MOST_SERVICES = 8;
const LEGAL = ['offer', 'always', 'never'];

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const quote = (text) => `"${clean(text).replace(/"/g, "'")}"`;
const slug = (text) => clean(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Each plan page's path, as the plan has it, by its key (pathOf). */
function pathsOf(plan) {
  return new Map((plan.pages ?? []).filter((page) => typeof page.path === 'string').map((page) => [pathOf(page.path), page.path]));
}

/** The plan's pages a line of text names: `(/about/)`, `/services/gas/,` and the like. The home page only as `/` on its own. */
export function pagesNamed(text, paths) {
  const found = [];
  for (const [, path] of String(text ?? '').matchAll(/(?:^|[\s(,'"`[])(\/[A-Za-z0-9\-._~%/]*)/g)) {
    const known = paths.get(pathOf(path.replace(/[.,;:]+$/, '')));
    if (known && !found.includes(known)) found.push(known);
  }
  return found;
}

/** Where an entry lists its pages, those; else the plan's pages its words name. */
const pagesOf = (entry, paths) => (Array.isArray(entry.pages) && entry.pages.length ? entry.pages : pagesNamed([entry.what, entry.was, entry.why, entry.issue].join(' '), paths));

/** One numbered item: a bold line (a plain one for a long note), then its fields, each a line. */
function item(n, title, fields, { plain = false } = {}) {
  const lines = [`${n}. ${plain ? clean(title) : `**${clean(title)}**`}`];
  for (const [label, value] of fields) if (value && (!Array.isArray(value) || value.length)) lines.push(`   ${label}: ${Array.isArray(value) ? value.join(', ') : clean(value)}`);
  return lines.join('\n');
}

const file = (title, intro, items, end = []) => `${[`# ${title}`, '', ...[...intro, ...items].flatMap((entry) => [entry, '']), ...end].join('\n').trim()}\n`;

// The services the business names that have no page of their own.

const STOP = new Set(['and', 'the', 'for', 'our', 'your', 'with', 'service', 'services', 'including', 'new', 'all', 'from', 'are']);
const words = (text) => clean(text).toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length >= 3 && !STOP.has(word));
const stem = (word) => word.slice(0, 5);

/** A name is covered by a page whose path, title or heading holds half its words or more. */
export function coveredBy(name, pages) {
  const wanted = [...new Set(words(name).map(stem))];
  if (!wanted.length) return true;
  return pages.some((page) => {
    const have = new Set(words(page).map(stem));
    return wanted.filter((word) => have.has(word)).length * 2 >= wanted.length;
  });
}

/** The page text a service's name is matched against: each page's path, title, menu label and heading. */
function pageNames(run) {
  return (run.plan.pages ?? []).map((page) => {
    const content = run.pages.get(pathOf(page.path ?? ''))?.data ?? {};
    return [page.path, content.title, content.menuLabel, content.h1].join(' ');
  });
}

// The plan's own lines that say what it had nothing to go on for, by what the business would supply.

const NOTES = [
  { id: 'team', test: (line) => /\b(team|staff)\b/i.test(line) && /\b(no|none|names no|left out|leaves out|waits|would)\b/i.test(line) },
  { id: 'hours', test: (line) => /\bhours\b/i.test(line) && /\b(no hours|none|states no|gives none|gives no|only)\b/i.test(line) },
  { id: 'years', test: (line) => /\b(years? trading|years in (business|trade)|founding|start year|started)\b/i.test(line) && /\b(no|none|gives no|states no)\b/i.test(line) },
  { id: 'licences', test: (line) => /\b(licen[cs]es?|registration|insurance|warranty|accredit\w*)\b/i.test(line) && /\b(no|none|states no|shows no|names no|unless)\b/i.test(line) },
  { id: 'prices', test: (line) => /\b(no prices?|from-price|price range|pricing)\b/i.test(line) },
  { id: 'photos', test: (line) => /\bphotos?\b/i.test(line) && /\b(no|none|only|generic|lacks?|would)\b/i.test(line) },
  { id: 'areas', test: (line) => /\b(service area|area served|areas? (you|we) (serve|cover|work|build))\b/i.test(line) && /\b(no|none|states no)\b/i.test(line) },
];

function planNotes(plan) {
  const found = new Map();
  for (const line of [...(plan.owner ?? []), ...(plan.risks ?? [])]) {
    const note = NOTES.find((entry) => entry.test(line));
    if (note) found.set(note.id, [...(found.get(note.id) ?? []), line]);
  }
  return found;
}

const isService = (page) => page.kind === 'service' && !page.stub;
const contentOf = (run, page) => run.pages.get(pathOf(page.path));
const textOf = (content) => `${JSON.stringify(content.data)}\n${content.body ?? ''}`;
const fromPlan = (lines) => lines.map((line) => `the plan: ${quote(line)}`);

/**
 * The SEO opportunities: each ties to something in the run's files, and says what it is, why it helps search or
 * customers, and what the business would need to supply. Nothing is made up.
 */
export function opportunities(run) {
  const { plan } = run;
  const paths = pathsOf(plan);
  const notes = planNotes(plan);
  const out = [];
  const add = (entry) => out.push({ pages: [], ...entry });
  const withNotes = (id) => fromPlan(notes.get(id) ?? []);
  const notePages = (id) => (notes.get(id) ?? []).flatMap((line) => pagesNamed(line, paths));

  // Services the old site names, in its menu or a list on three pages or more, with no page of their own.
  const names = pageNames(run);
  const gap = (plan.serviceGap ?? []).map((entry) => entry.service);
  const services = (run.inventory?.named_services ?? [])
    .filter((entry) => !entry.page && (entry.where ?? []).some((where) => where === 'menu' || where === 'list') && (entry.mentioned_on ?? 0) >= 3)
    .filter((entry) => clean(entry.name).length >= 3 && clean(entry.name).length <= 60 && !/^\d/.test(clean(entry.name)))
    .filter((entry) => !coveredBy(entry.name, [...names, ...gap]))
    .slice(0, MOST_SERVICES);
  for (const entry of services) {
    add({
      title: `A page of its own for "${clean(entry.name)}"`,
      why: 'A page about one service can come up when someone searches for it by name, and answers what that customer wants to know. Today it is only mentioned.',
      need: 'What the job involves, who it suits, a typical price or range, and a photo or two of your own work.',
      from: [`capture/inventory.json: your old site names it on ${plural(entry.mentioned_on, 'page')} (${list(entry.where)}), with no page of its own`],
    });
  }

  // Reviews: none on the site, or few on Google. Never for regulated health, which shows none.
  const kept = run.reviews?.fiveStar?.length ?? 0;
  const noProfile = /no (google )?profile|not found|no match|could ?n[o']t find/i.test(run.finish?.reviews ?? '');
  if (!plan.regulatedHealth) {
    if (noProfile) {
      add({
        title: 'A Google Business Profile',
        why: 'The profile is what puts a local business on Google Maps and in the map results for searches near you, with its hours, phone and reviews.',
        need: 'Set it up, or claim it, at business.google.com, with the same name, phone and address as the site.',
        from: [`the reviews step: ${quote(run.finish.reviews)}`],
      });
    }
    if (!kept && !noProfile) {
      add({
        title: 'Google reviews on the site',
        why: 'Reviews are one of the main things that decide who shows in Google\'s map results, and the first thing many customers read. The site has a place for them, now empty.',
        need: 'Your Google review link, to send to happy customers after a job. The next build can show the five-star ones.',
        from: [run.reviews ? 'reviews.json: no five-star review with words to show' : `no reviews.json${run.finish?.reviews ? `: ${quote(run.finish.reviews)}` : ': the reviews step kept none'}`],
      });
    } else if (run.reviews?.count && run.reviews.count < FEW_REVIEWS) {
      add({
        title: 'More Google reviews',
        why: `Your Google profile has ${plural(run.reviews.count, 'review')}. More, and recent ones, help you show in the map results, and reassure customers comparing you with others.`,
        need: 'Your Google review link, to send to each happy customer after a job.',
        from: [`reviews.json: ${run.reviews.count} on Google, rated ${run.reviews.rating}`],
      });
    }
  }

  // Prices: service pages that show none.
  const servicePages = (plan.pages ?? []).filter(isService);
  const unpriced = servicePages.filter((page) => contentOf(run, page) && !/[$£€]\s?\d/.test(textOf(contentOf(run, page)))).map((page) => page.path);
  if (unpriced.length || notes.has('prices')) {
    add({
      title: 'Prices, or a typical range',
      pages: unpriced.length ? unpriced : notePages('prices'),
      why: '"How much?" is the question most customers have first. A starting price or a typical range keeps them reading, and helps a page come up for searches with "cost" or "price" in them.',
      need: 'A starting price or a typical range you are happy to publish for each, and what changes it.',
      from: [...(unpriced.length ? [`src/content/: no price on ${plural(unpriced.length, 'service page')}`] : []), ...withNotes('prices')],
    });
  }

  // Pages written from very little.
  const thin = (plan.pages ?? []).filter((page) => page.thin && !page.stub).map((page) => page.path);
  if (thin.length) {
    add({
      title: 'More on the pages written from very little',
      pages: thin,
      why: 'Your old site said little about these. A page that answers a customer\'s real questions ranks better, and wins more enquiries, than a short one.',
      need: 'A few lines on each: what the job involves, how long it takes, what it costs, what customers ask, and photos of the work.',
      from: ['plan.json: marked thin, its sources too short to fill the page'],
    });
  }

  // Questions and answers.
  const noFaqs = servicePages.filter((page) => contentOf(run, page) && !(contentOf(run, page).data.faqs ?? []).length).map((page) => page.path);
  if (noFaqs.length) {
    add({
      title: 'Answers to the questions customers ask',
      pages: noFaqs,
      why: 'A page that answers the questions people type into Google can come up for them, and saves you phone calls.',
      need: 'The questions customers ask you most about each service, and your answers.',
      from: [`src/content/: no questions on ${plural(noFaqs.length, 'service page')}`],
    });
  }

  // Photos of the business's own work.
  const unphotographed = servicePages.filter((page) => contentOf(run, page) && !contentOf(run, page).data.image && !(contentOf(run, page).data.photos ?? []).length).map((page) => page.path);
  if (unphotographed.length || notes.has('photos')) {
    add({
      title: 'Photos of your own work',
      pages: [...new Set([...unphotographed, ...notePages('photos')])],
      why: 'A real photo shows customers who they will get, which a stock photo cannot, and gives Google an image to show beside the page.',
      need: 'Sharp photos of real jobs, your team or your premises, 1200 pixels wide or more.',
      from: [...(unphotographed.length ? [`src/content/: no photo on ${plural(unphotographed.length, 'service page')}`] : []), ...withNotes('photos')],
    });
  }

  const fromNotes = [
    ['team', 'Your team, by name', 'People choose a business they can put a face to. Names, roles and a photo build trust, and give the about page substance.', 'Each person\'s name, role, a line about them, and a photo.'],
    ['hours', 'Your opening hours', 'Google shows a business\'s hours in its results and on Maps, and customers check them before they call.', 'Your hours for each day, and any times by appointment only.'],
    ['years', 'When the business started', 'How long you have traded is a strong reason to trust you, and a year never goes out of date the way "over 20 years" does.', 'The year the business started.'],
    ['licences', 'Your licence or registration', 'A licence or registration number is proof customers look for, and some trades must show it.', 'Your licence or registration numbers, and any trade memberships, as your certificates give them.'],
  ];
  const noHours = Array.isArray(run.business?.hours) && !run.business.hours.length;
  for (const [id, title, why, need] of fromNotes) {
    const found = id === 'hours' && noHours ? ['src/content/business.ts: no opening hours'] : [];
    if (!notes.has(id) && !found.length) continue;
    add({ title, pages: notePages(id), why, need, from: [...found, ...withNotes(id)] });
  }

  // The areas served: a page for each suburb the site lists, where none has one; or the area, where the site names none.
  const areas = [...run.pages.values()].flatMap((content) => (content.data.blocks ?? []).filter((block) => block?.type === 'service-area').flatMap((block) => [...(block.areas ?? []), ...(block.groups ?? []).flatMap((group) => group.areas ?? [])]));
  // The suburbs the business claims (plan.json serviceArea), where the site names them in a sentence, not a list.
  for (const entry of plan.serviceArea?.claimed ?? []) areas.push(entry?.name);
  const areaNames = [...new Set(areas.map((area) => clean(typeof area === 'string' ? area : area?.name)).filter(Boolean))];
  const withoutPage = areaNames.filter((name) => ![...paths.values()].some((path) => path.toLowerCase().includes(slug(name))));
  if (areaNames.length >= 3 && withoutPage.length === areaNames.length) {
    add({
      title: 'Pages for the areas you serve',
      why: 'Many people search for a service with their suburb\'s name. A page for an area you really work in, with jobs you have done there, can come up for those searches. A page with nothing local on it does not.',
      need: `For each area worth a page (the site lists ${list(areaNames.slice(0, 6))}${areaNames.length > 6 ? ' and more' : ''}): jobs you have done there, with photos.`,
      from: [`src/content/ and plan.json: the business names ${plural(areaNames.length, 'area')} served, and none has a page`],
    });
  } else if (notes.has('areas')) {
    add({
      title: 'The area you serve',
      pages: notePages('areas'),
      why: 'Saying which suburbs or towns you cover helps Google show you to people there, and tells a customer at once whether you come to them.',
      need: 'The suburbs or towns you cover.',
      from: withNotes('areas'),
    });
  }

  const stubs = (plan.pages ?? []).filter((page) => page.stub).map((page) => page.path);
  if (stubs.length) {
    add({
      title: 'Pages not written yet',
      pages: stubs,
      why: 'A page that says "coming soon" ranks for nothing, and a customer who lands on it leaves.',
      need: 'What each page should say, or the word to leave it out.',
      from: ['plan.json: still stubs'],
    });
  }
  return out;
}

// The other files.

export function confirmations(run) {
  const confirm = run.claims?.confirm ?? [];
  return { facts: confirm.filter((entry) => !clean(entry.safer)), wording: confirm.filter((entry) => clean(entry.safer)) };
}

export function leftOut(run) {
  const { plan } = run;
  const out = [];
  for (const job of (plan.jobs ?? []).filter((job) => job.new === null || job.dropped)) {
    out.push({ title: `Left out: ${clean(job.job)}`, why: job.dropped, what: 'Nothing, unless you want it back: say so.' });
  }
  for (const group of (plan.groups ?? []).filter((group) => group.decision === 'none')) {
    out.push({ title: `The old "${group.id}" pages now lead to ${group.redirectTo ?? 'another page'}`, why: group.plan, what: 'Nothing, unless you want them back: say so.' });
  }
  if (plan.redirects?.length) {
    out.push({
      title: `${plural(plan.redirects.length, 'old page')} folded into others, each old address leading to its new page`,
      list: plan.redirects.map((entry) => `${entry.from} → ${entry.to}${entry.why ? `: ${clean(entry.why)}` : ''}`),
      what: 'Nothing: visitors and Google follow each old address to its new page.',
    });
  }
  const unsaved = (run.siteMap?.pages ?? []).filter((record) => !record.group && ['failed', 'over-limit'].includes(record.state));
  if (unsaved.length) {
    out.push({
      title: `${plural(unsaved.length, 'page')} of the old site could not be saved`,
      list: unsaved.map((record) => `${record.url}: ${record.state === 'over-limit' ? 'past the page limit' : clean(record.why) || 'it failed to load'}`),
      what: 'Check none of them matters. Any that does: say which, and what it should say.',
    });
  }
  if (!run.reviews?.fiveStar?.length) {
    const why = plan.regulatedHealth
      ? 'A regulated health business may not show testimonials, so the site shows none.'
      : clean(run.finish?.reviews) || 'The reviews step kept none: no browser was connected, Google blocked it, or no profile matched the site.';
    out.push({ title: 'The site shows no Google reviews', why, what: plan.regulatedHealth ? 'Nothing.' : 'See "More SEO opportunities".' });
  }
  return out;
}

export function choices(run) {
  const { plan } = run;
  return {
    learned: plan.learned ?? [],
    made: [...(plan.brand?.why ? [`The look: ${plan.brand.why}`] : []), ...(plan.owner ?? [])],
    noted: plan.risks ?? [],
    carried: (plan.pages ?? []).some((page) => page.carried),
  };
}

/** .handoff/problems.md: each list item, under the step it names. */
export function agentProblems(text) {
  const out = [];
  let step = '';
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const heading = /^#+\s*(.+)$/.exec(line);
    if (heading) {
      step = heading[1].trim();
      continue;
    }
    const entry = /^(?:[-*]|\d+[.)])\s+(.+)$/.exec(line);
    if (entry || !out.length) out.push({ step, text: entry ? entry[1] : line });
    else out.at(-1).text += ` ${line}`;
  }
  return out;
}

/** .handoff/site-findings.md: each line "- <the old site's page>: <what it held>", once. */
export function siteFindings(text) {
  const out = [];
  for (const raw of String(text ?? '').split('\n')) {
    const entry = /^\s*(?:[-*]|\d+[.)])\s+(.+)$/.exec(raw);
    if (!entry) continue;
    const line = clean(entry[1]);
    const split = line.indexOf(': ');
    const finding = split > 0 ? { page: line.slice(0, split), what: line.slice(split + 2) } : { page: null, what: line };
    if (!out.some((seen) => seen.page === finding.page && seen.what === finding.what)) out.push(finding);
  }
  return out;
}

export function problems(run) {
  const out = [];
  for (const finding of siteFindings(run.siteFindingsText)) {
    out.push({
      title: `Your current site's ${finding.page ? `page ${finding.page}` : 'pages'} may have been hacked`,
      why: `It holds ${finding.what.replace(/\.$/, '')}. The new site leaves it out.`,
      what: 'Ask your host or web developer to check your current site and clean it: until the new site goes live, it is the one people and Google see.',
    });
  }
  const fact = run.finish?.factCheck;
  if (fact && typeof fact === 'object') {
    if (fact.claimsPass === false) out.push({ title: 'The fact check\'s own checks did not pass', why: fact.failing, what: 'Ask me to look into it before the site goes live.' });
    if (fact.checksPass === false) out.push({ title: 'The last checks of the site did not all pass', why: fact.failing, what: 'Ask me to fix what failed before the site goes live.' });
  }
  if (!run.claims) out.push({ title: 'The fact check wrote no claims.json', why: 'Nothing on the site has been checked against the old site\'s words.', what: 'Ask me to run the fact check again.' });
  for (const finding of (run.factCheck?.findings ?? []).filter((entry) => /^none:/i.test(clean(entry.fix)))) {
    out.push({ title: `A fix the content could not take, on ${finding.page ?? 'a page'}`, why: clean(finding.fix).replace(/^none:\s*/i, ''), pages: finding.page ? [finding.page] : [], what: 'Ask me to make it by hand, or leave it.' });
  }
  if (run.regions && run.plan.region && !run.regions.has(run.plan.region)) {
    out.push({ title: `No rules reference for "${run.plan.region}" yet`, why: 'The site was held to inventing no claims, but not checked against that country\'s advertising rules.', what: 'The optional legal check reads them, if you want it.' });
  }
  for (const entry of agentProblems(run.problemsText)) {
    out.push({ title: `${entry.step ? `${entry.step}: ` : ''}a problem with the plugin's own instructions or tools`, why: entry.text, what: 'Nothing on the site. Worth passing on to the plugin\'s makers.' });
  }
  return out;
}

export function launchSteps(text) {
  return [...String(text ?? '').matchAll(/^## (\d+)\. (.+)$/gm)].map((match) => `${match[1]}. ${match[2]}`);
}

// The summary, the menu and the files.

function siteLine(run) {
  const { plan } = run;
  const pages = (plan.pages ?? []).length;
  const fresh = (plan.serviceGap ?? []).length;
  const redirects = (plan.redirects ?? []).length;
  if (plan.fromScratch) return `${plural(pages, 'page')}, every fact on them one the business gave or has published.`;
  const carried = (plan.pages ?? []).filter((page) => page.carried).length;
  const captured = new Set((run.siteMap?.pages ?? []).flatMap((record) => [record.url, record.servedAt].filter(Boolean).map(pathOf)));
  const kept = (plan.pages ?? []).filter((page) => typeof page.path === 'string' && captured.has(pathOf(page.path))).length;
  const made = carried ? `${carried} from the preview, ${pages - carried} built since` : `${kept} at their old address, ${pages - kept} new`;
  return `${plural(pages, 'page')}: ${made}${fresh ? ` (${plural(fresh, 'new service page')} among them)` : ''}${redirects ? `; ${plural(redirects, 'old address', 'old addresses')} redirected` : ''}. Every claim was checked against the old site's own words.`;
}

/**
 * Everything the hand-over writes and prints, from the run's files as readRun reads them. `legal` is the legal_pass
 * setting; `at`, the address the site is served at.
 */
export function handover(run, { legal = 'offer', at = null } = {}) {
  const setting = LEGAL.includes(legal) ? legal : 'offer';
  const paths = pathsOf(run.plan);
  const { facts, wording } = confirmations(run);
  const seo = opportunities(run);
  const gone = leftOut(run);
  const choice = choices(run);
  const trouble = problems(run);
  const issues = run.legalReport?.issues ?? [];
  const notVerified = run.legalReport?.notVerified ?? [];
  const files = {};

  files['confirm.md'] = facts.length && file('Facts to confirm', [
    'The new site keeps your old site\'s words. These are the facts it could not be sure of. Check each one, and tell me what is right: say the number and the answer.',
  ], facts.map((entry, index) => item(index + 1, entry.what, [['Pages', pagesOf(entry, paths)], ['Why I ask', entry.why], ['What the site said before', entry.was], ['What to do', 'Tell me if it is right, or what it should say.']])));

  files['wording.md'] = wording.length && file('Wording that may break advertising rules', [
    'These are your own words, kept as you had them. Each may break a rule for businesses like yours. Pick a number to switch it to the safer wording, or keep your own.',
  ], wording.map((entry, index) => item(index + 1, entry.what, [['Pages', pagesOf(entry, paths)], ['The rule', entry.why], ['Safer wording', quote(entry.safer)], ['What to do', `Say "use the safer wording for ${index + 1}", or keep it as it is.`]])));

  files['seo.md'] = seo.length && file('More SEO opportunities', [
    'Ways to bring in more searches and more enquiries, from what this build found. Each needs something only you can give: send it, and I will add it.',
  ], seo.map((entry, index) => item(index + 1, entry.title, [['Pages', entry.pages], ['Why it helps', entry.why], ['What I need from you', entry.need], ['Found in', entry.from.join('; ')]])));

  files['left-out.md'] = gone.length && file('What was left out, and why', [
    'Nothing on your old site was dropped without a reason. These are the things the new site does not carry over as they were.',
  ], gone.map((entry, index) => [item(index + 1, entry.title, [['Why', entry.why], ['What to do', entry.what]]), ...(entry.list ?? []).map((line) => `   - ${line}`)].join('\n')));

  const choiceCount = choice.learned.length + choice.made.length + choice.noted.length;
  let n = 0;
  files['choices.md'] = choiceCount && file('Choices made for you', [
    'The plan made these choices. Any you want different: say the number.',
  ], [
    ...(choice.learned.length ? ['## Why the site is built this way', ...choice.learned.map((line) => item(++n, line, [], { plain: true }))] : []),
    ...(choice.made.length ? ['## What the plan decided', ...choice.made.map((line) => item(++n, line, [['Pages', pagesNamed(line, paths)]], { plain: true }))] : []),
    ...(choice.noted.length ? [`## What the plan noted${choice.carried ? ', with any change you asked for that it did not make, and why' : ''}`, ...choice.noted.map((line) => item(++n, line, [['Pages', pagesNamed(line, paths)]], { plain: true }))] : []),
  ]);

  files['problems.md'] = trouble.length && file('Problems the build hit', [
    'What did not go to plan while the site was built. Most need nothing from you.',
  ], trouble.map((entry, index) => item(index + 1, entry.title, [['Pages', entry.pages ?? []], ['What happened', entry.why], ['What to do', entry.what]])));

  files['going-live.md'] = file('Going live, step by step', [
    'Until it goes live the site is a preview: Google is asked not to list it, and the enquiry form sends nothing.',
    run.launch
      ? 'LAUNCH.md in the project folder is the guide, written for this site, for you or your own agent. Its steps:'
      : 'Its guide is not written yet: `npm run launch-guide` writes LAUNCH.md in the project folder.',
  ], [launchSteps(run.launch).join('\n')].filter(Boolean), ['Ask me to walk you through any step.']);

  files['legal.md'] = setting !== 'never' && (issues.length || notVerified.length) && file('Legal concerns', [
    'Not legal advice: concerns to look into, from the law as published on the dates read. It does not say whether the site complies. The full report, with each rule\'s words and source, is legal/report.md.',
  ], issues.map((entry) => item(entry.n, entry.issue, [['Pages', pagesOf(entry, paths)], ['Why', entry.why], ['Suggested change', entry.wording ? quote(entry.wording) : entry.recommendation], ['What to do', `Say "apply ${entry.n}" to make the change, or leave it.`]])),
  notVerified.length ? ['## Not verified', '', ...notVerified.map((entry) => `- ${clean(entry.concern)}: ${clean(entry.why)}`)] : []);

  files['tokens.md'] = run.tokens && `# Tokens used\n\nWhat this run used, beside its estimate where there was one.\n\n\`\`\`\n${run.tokens.trim()}\n\`\`\`\n`;

  const legalItem = files['legal.md'] ? [['legal.md', 'Legal concerns', issues.length]] : setting === 'offer' && !run.legalReport ? [[null, 'An optional legal check (extra tokens)', null]] : [];
  const menu = [
    ['confirm.md', 'Facts to confirm', facts.length],
    ['wording.md', 'Wording that may break advertising rules', wording.length],
    ['seo.md', 'More SEO opportunities', seo.length],
    ['left-out.md', 'What was left out, and why', gone.length],
    ['choices.md', 'Choices made for you', choiceCount],
    ['problems.md', 'Problems the build hit', trouble.length],
    ['going-live.md', 'Going live, step by step', null],
    ...legalItem,
  ]
    .filter(([name, , count]) => (name ? files[name] : true) && count !== 0)
    .map(([name, label, count], index) => ({ n: index + 1, file: name, label, count, line: `${index + 1}. ${label}${count === null ? '' : ` (${count})`}` }));

  for (const name of Object.keys(files)) if (!files[name]) delete files[name];
  files['README.md'] = file(`Hand-over: ${run.name}`, [
    'Everything to look at after the build, a file for each. Come back to it any time.',
  ], [menu.map((entry) => `- ${entry.file ? `[${entry.label}](${entry.file})` : `${entry.label}: ask for it`}${entry.count === null ? '' : ` (${entry.count})`}`).join('\n')],
  files['tokens.md'] ? ['What the run used, beside its estimate: [tokens.md](tokens.md).'] : []);

  const answers = facts.length + wording.length;
  const parts = [...(facts.length ? [`${plural(facts.length, 'fact')} to confirm`] : []), ...(wording.length ? [`${plural(wording.length, 'piece')} of wording that may break an advertising rule`] : [])];
  const failed = trouble.some((entry) => /did not (all )?pass/.test(entry.title));
  const hacked = trouble.some((entry) => /may have been hacked$/.test(entry.title));
  const summary = [
    `${run.name}'s new site${at ? `: ${at}` : ' is built'}`,
    siteLine(run),
    answers ? `${plural(answers, 'thing needs', 'things need')} your answer before this goes live: ${list(parts)}.` : 'Nothing needs your answer before this goes live.',
    ...(hacked ? ['Your current site may have been hacked: see "Problems the build hit".'] : []),
    ...(failed ? ['The last checks did not all pass: see "Problems the build hit".'] : []),
    'Next: look through the site, and ask me for any changes.',
    'When it is right, LAUNCH.md in the project folder takes it live, step by step.',
    '',
    'Want to look at any of these? Everything is saved in handover/ in your project folder, so you can come back to it any time.',
    ...menu.map((entry) => entry.line),
  ].join('\n');
  return { files, menu, summary, counts: { facts: facts.length, wording: wording.length, seo: seo.length, leftOut: gone.length, choices: choiceCount, problems: trouble.length, legal: issues.length } };
}

// Reading the run's files.

const readJson = (path) => {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
};
const readText = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '');

/** Every page's content file, by its path's key. */
export function readPages(folder) {
  const pages = new Map();
  if (!existsSync(folder)) return pages;
  for (const entry of readdirSync(folder, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const at = join(entry.parentPath ?? entry.path, entry.name);
    try {
      const { data, content } = matter(readFileSync(at, 'utf8'));
      if (typeof data.path === 'string') pages.set(pathOf(data.path), { file: relative(dirname(folder), at), data, body: content });
    } catch {
      /* A file the build would refuse: the checks name it. */
    }
  }
  return pages;
}

export function readRun(project, { business = null, tokens = null } = {}) {
  const at = (path) => join(project, path);
  const plan = readJson(at('plan.json')) ?? {};
  const here = dirname(fileURLToPath(import.meta.url));
  const legal = [at('references/legal'), resolve(here, '../references/legal'), resolve(here, '../../references/legal')].find(existsSync);
  let host = null;
  try {
    host = new URL(plan.site).hostname.replace(/^www\./, '');
  } catch {
    /* A new site may have no address yet. */
  }
  return {
    plan,
    name: business?.name ?? host ?? 'The business',
    business,
    claims: readJson(at('claims.json')),
    factCheck: readJson(at('fact-check.json')),
    siteMap: readJson(at('capture/site-map.json')),
    inventory: readJson(at('capture/inventory.json')),
    reviews: readJson(at('reviews.json')),
    finish: readJson(at('.handoff/finish.json')),
    legalReport: readJson(at('legal/report.json')),
    launch: readText(at('LAUNCH.md')),
    problemsText: readText(at('.handoff/problems.md')),
    siteFindingsText: readText(at('.handoff/site-findings.md')),
    pages: readPages(at('src/content')),
    regions: legal ? legalSections(legal) : null,
    tokens,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log(HELP);
    process.exit(0);
  }
  const option = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : null);
  const project = resolve(option('--project') ?? fileURLToPath(new URL('..', import.meta.url)));
  const plan = readJson(join(project, 'plan.json'));
  if (!plan) {
    console.error(`handover: no plan.json in ${project}`);
    process.exit(2);
  }
  if (plan.preview) {
    console.error('handover: this is a preview: its finish is the build-site command\'s "Finish a preview"');
    process.exit(2);
  }
  let business = null;
  try {
    const { createJiti } = await import('jiti');
    const src = join(project, 'src');
    const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
    business = (await jiti.import(`${src}/content/business.ts`)).business ?? null;
  } catch {
    /* The name from the plan's address instead. */
  }
  let tokens = null;
  try {
    const report = (await import('./run-log.mjs')).report(project);
    if (!/no run recorded/.test(report)) tokens = report;
  } catch {
    /* No run recorded. */
  }
  const { files, summary } = handover(readRun(project, { business, tokens }), { legal: option('--legal') ?? 'offer', at: option('--at') });
  const out = join(project, 'handover');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(out, name), text);
  console.log(summary);
}
