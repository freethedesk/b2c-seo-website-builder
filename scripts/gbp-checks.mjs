#!/usr/bin/env node
/**
 * The profile audit's mechanical checks (commands/audit-gbp.md, its checks step). From what the site and profile steps wrote
 * in <dir>/data/, a row for each check or part: what was seen, and pass, fail, warn or unchecked (with why).
 * A row that needs judgement carries `judge`: the gbp-audit agent decides it. Node's own modules only. `--help`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { get } from '../template/scripts/capture/net.mjs';
import { isCatchAll } from '../template/scripts/services.mjs';
import { normPhone, STREET } from './site-nap.mjs';

export const HELP = `usage: node scripts/gbp-checks.mjs --dir <audit folder> [--no-fetch]
       node scripts/gbp-checks.mjs --dir <audit folder> --trade   which rival searches are flagged, kept or left out, and nothing else
       node scripts/gbp-checks.mjs --dir <audit folder> --open    the rows left to judge, with the data each cites; reads checks.json, writes nothing
Reads <dir>/data/: site.json (site-nap), profile.json, listings.json, rivals.json, reviews.json, photos.json and
services.json (the profile step; rivals.json and the trade calls, the rivals step). Fetches the profile's website and booking links to see they load (--no-fetch skips that: those rows are
unchecked). Writes <dir>/data/checks.json: { checked_at, business, rows }, a row a check or part:
{ id, part, state, saw, where, why?, judge?, cites?, gap?, site_only?, judged?, main?, strength, sources }. state: pass, fail, warn or
unchecked (why says why; gap: true where the reason is the run's own, which the report doesn't print). site_only: true
where the fix is on the website alone, never in the Google profile (the site shows no phone or street address); those
rows and every reviews-ask-allowed row (SITE_ONLY) get no card, only a site note. Too few reviews (review-count), a low
rating (rating-threshold) and none lately (reviews-recent) share one card (REVIEWS_CARD), as their fix is the same; so
do the services list's rows, a bad name (profile-services-attributes/services) and a main service missing (its "main"
part: services.json's top 3, another trade's skipped, against the list) (SERVICES_CARD). judge: what the gbp-audit agent must decide before the report; it sets the state and saw, and removes judge.
cites: the data fields a row to judge rests on, as <file>.<path> (profile.place.categories; a * takes each item of a list).
A file the profile step did not write leaves its checks unchecked, never passed. Prints a line a row that is not a pass.
The profile-category/primary row's "main": services.json's first service and, for its search, the business's own
place ("position", null where it isn't among the rows read), each top-5 row's primary (its first category) and all its
categories, the primaries tallied ("primaries"); the main service picks the
primary, the rivals only check it.
Thresholds: rating under 4.0 fails, under 4.5 warns; a review count under half the median of any one service's
rivals warns; a recent complaint is 3 stars or fewer in the past 365 days; the newest review over 30 days old warns;
a profile holds 10 categories at most, so a full one is advised no addition; a profile that hides its address and
lists fewer than Google's 20 service areas (or none, where Maps draws the area's outline) is warned to add more, in
the service-area-set row's "suburbs" part. A rival search is flagged where fewer than 3 of its top 5 rows share a
category with any of the profile's (where fewer than 5 rows' categories were read, fewer than a majority of those
read); catch-all categories ("Service establishment", "Corporate office" and the like: template/scripts/services.mjs
CATCH_ALL) never match, and a row with only those counts as unread. No categories read: kept. A flag is not a verdict:
the rivals step decides, and records its call in services.json (the service searched: "trade" "own" or "other",
"trade_why", "matched"; a phrase in "tried" or rivals.json's "dropped" is "other"). The call stands over the count:
"other" is left out of every check, with those rivals.json's "dropped" lists, and named in checks.json's "dropped"
({ service, reason, categories? }); "own" is kept, and the profile-category/secondaries row's "judged" gives, for each
search kept that way, the categories its rivals hold that the profile lacks, with how many hold each ("missing"),
evidence for the judge, who picks the one that best names that search's work and is true of the business. A flag
with no call recorded (an older audit) is left out by the count.
--trade prints each search kept, and why; each flagged ("flag: ... decide"); and each left out, writing nothing: the
rivals step runs it after its searches, to decide each flag and swap a search of another trade for a closer phrase
or the next service.
--open prints, for the judge, each row still carrying judge: its state, saw and judge, its main and judged, and the
value of each field it cites, read from the data files; then each settled fail and warning, a line each, the site's
own and each shared card's apart; then
each check's why (references/catalogue.json) and sources. It never rewrites checks.json, which the judge edits in place.`;

export const STATES = ['pass', 'fail', 'warn', 'unchecked'];
/** Checks whose fix is on the website alone, never in the Google profile: no card, a site note. A row can say so too (site_only). */
export const SITE_ONLY = ['reviews-ask-allowed'];
/** Is this row's fix on the website alone? */
export const siteOnly = (row) => row?.site_only === true || SITE_ONLY.includes(row?.id);
/**
 * The reviews card: too few reviews, a low rating, none lately. Each has the same fix, ask every customer, so where any
 * fails or warns they share one card, its fix's id REVIEW_FIX, its saw each finding. Each stays a row of its own.
 */
export const REVIEWS_CARD = ['review-count', 'rating-threshold', 'reviews-recent'];
export const REVIEW_FIX = 'review-count';
/** Is this row's or fix's check one of the reviews card's? */
export const inReviewsCard = (row) => REVIEWS_CARD.includes(row?.id);
/** The services card: a bad name on the services list, and a main service missing from it. One edit of the list fixes both. */
export const SERVICES_CARD = ['profile-services-attributes/services', 'profile-services-attributes/main'];
/**
 * The cards rows share: where several of a card's rows fail or warn, one fix, its id and part the card's, its saw each
 * finding, its state the most urgent. `rows`: an id (any part) or id/part.
 */
export const SHARED_CARDS = [
  { name: 'reviews', id: REVIEW_FIX, part: null, rows: REVIEWS_CARD },
  { name: 'services', id: 'profile-services-attributes', part: 'services', rows: SERVICES_CARD },
];
/** The shared card a row (or fix) belongs to, or null. */
export const sharedCard = (row) => SHARED_CARDS.find((card) => card.rows.some((entry) => {
  const [id, part] = entry.split('/');
  return row?.id === id && (part === undefined || (row.part ?? null) === part);
})) ?? null;
/** Is this fix the card's own (its id, and its part where the card has one)? */
export const ownsCard = (fix, card) => fix?.id === card.id && (card.part === null || (fix.part ?? null) === card.part);
/** How a shared card's fix is named for the agent: "id review-count", "id profile-services-attributes, part services". */
export const cardKey = (card) => `id ${card.id}${card.part ? `, part ${card.part}` : ''}`;
/** The most of services.json's services the services list is checked for (the services card's main part). */
export const MAIN_SERVICES = 3;
/** The most categories a profile holds: 1 primary and 9 more (PlePer, Whitespark, Sterling Sky). */
export const CATEGORY_LIMIT = 10;
/** The most service areas a profile lists (https://support.google.com/business/answer/9157481). */
export const AREA_LIMIT = 20;
const here = dirname(fileURLToPath(import.meta.url));

/** The five characters javascript_tool blocks, as the snippets write them: <63> <61> <38> <64> <37>. */
export function decode(value) {
  if (typeof value === 'string') return value.replace(/<(63|61|38|64|37)>/g, (_, code) => String.fromCharCode(Number(code)));
  if (Array.isArray(value)) return value.map(decode);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decode(item)]));
  return value;
}

const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const median = (numbers) => {
  const sorted = numbers.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const host = (url) => {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
};
export function km(a, b) {
  const p = Math.PI / 180;
  const h = Math.sin(((b[0] - a[0]) * p) / 2) ** 2 + Math.cos(a[0] * p) * Math.cos(b[0] * p) * Math.sin(((b[1] - a[1]) * p) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
/** A social link to compare: no scheme, www. or m., trailing slash or tracking tags; its query kept (profile.php?id=). */
export function socialKey(url) {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    const query = [...u.searchParams].filter(([name]) => !/^(utm_|fbclid$|gclid$|igsh|ref$|mibextid$)/i.test(name)).map(([name, value]) => `${name}=${value}`).join('&');
    return `${u.hostname.replace(/^(www|m)\./, '')}${u.pathname.replace(/\/+$/, '')}${query ? `?${query}` : ''}`.toLowerCase();
  } catch {
    return String(url ?? '').toLowerCase();
  }
}
const SOCIAL = /(^|\.)(facebook|instagram|linkedin|youtube|tiktok|twitter|x|pinterest|yelp|truelocal|yellowpages|hipages|oneflare|localsearch|hotfrog|startlocal|wordofmouth|productreview)\.(com|com\.au|au)$/;
const SHORT_OR_CHAT = /(^|\.)(bit\.ly|tinyurl\.com|t\.co|ow\.ly|goo\.gl|rebrand\.ly|linktr\.ee|wa\.me|whatsapp\.com|m\.me|messenger\.com|t\.me)$/;
const REWARD_OR_CTA = /\b(call (us )?(now|today)|book (now|today)|ring (us )?(now|today)|\d+\s?% off|discount|special offer|free quote|limited time|sale\b|promo(tion)?s?\b|coupon|voucher)\b/i;

/** What only a profile's manager can add, as seen from outside: each a few words, for the claimed row. */
export function ownerSigns({ place = null, panel = null, reviews = null }) {
  const signs = [];
  const replied = reviews?.read?.replied ?? 0;
  if (replied) signs.push(plural(replied, 'owner reply', 'owner replies'));
  if (clean(place?.description ?? panel?.description)) signs.push("the owner's description");
  const services = (place?.services ?? []).flatMap((group) => group.services ?? []).filter(Boolean);
  if (services.length) signs.push(plural(services.length, 'service'));
  if (place?.booking || panel?.appointment_links?.length) signs.push('a booking link');
  if ((panel?.rows ?? []).some((row) => /local:posts/.test(row))) signs.push('posts');
  if (panel?.own_ad_links?.length) signs.push('an ad');
  return signs;
}

/** Why a search is left out where its results were another trade, as the chat says it. */
export const OTHER_TRADE = 'its results were another trade';
/** A search's top rows as the scorecard takes them: the top 5 unpaid, by position. */
export const topRivals = (set) => (set?.rivals ?? []).filter((rival) => !rival.paid).sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity)).slice(0, 5);

const lower = (text) => clean(text).toLowerCase();

/**
 * The trade call the rivals step recorded for a rival search, or null where it recorded none (an older audit): the
 * `trade` ("own" or "other") of the service in services.json whose `search` is the search's phrase (`query`; a set
 * with none, its `service`, also matched on the service's `name`), with its `trade_why`; "other" where the phrase is
 * in a service's `tried` or in rivals.json's `dropped`.
 */
export function tradeCall(set, services = null, dropped = []) {
  const query = lower(set?.query);
  const name = lower(set?.service);
  const key = query || name;
  if (!key) return null;
  const list = (services?.services ?? []).filter((entry) => entry && typeof entry === 'object');
  const entry = list.find((item) => lower(item.search) === key) ?? (query ? null : list.find((item) => lower(item.name) === name));
  if (entry && ['own', 'other'].includes(entry.trade)) return { trade: entry.trade, why: clean(entry.trade_why) || null };
  if (list.some((item) => Array.isArray(item.tried) && item.tried.some((phrase) => lower(phrase) === key))) return { trade: 'other', why: null };
  if ((dropped ?? []).some((item) => (query && item.query ? lower(item.query) === query : [item.query, item.service].some((phrase) => lower(phrase) === key)))) return { trade: 'other', why: null };
  return null;
}

/**
 * The rival searches split by trade. A search whose top 5 rows mostly share a category with the profile's (any of
 * them, primary or not) is the business's own trade: at least 3 of 5; where fewer than 5 rows' categories were read, a
 * majority of those read (2 of 3, 2 of 2, 1 of 1). Catch-alls (Google's "Service establishment" and the like, CATCH_ALL
 * in template/scripts/services.mjs) never match, and a row with only catch-alls counts as unread. Fewer is a flag, not
 * a verdict: the rivals step looks at the rivals and decides (would this business's customer, searching this phrase,
 * be happy to hire one of them?), and records its call in services.json (`trade`, `trade_why`, `matched`; tradeCall).
 * That call stands over the count, either way: "own" keeps a flagged search (`judged`, with the categories its rows
 * hold that the profile lacks, most held first, for the category advice), "other" leaves a search out. A flagged
 * search with no call recorded (an older audit) is left out by the count. So a web designer's "business automation"
 * search whose top 5 are automation and software firms is left out, and a home builder's "home renovations" search
 * whose rows are mostly renovation firms is kept where the rivals step judged them its rivals. Kept where the
 * profile's categories or the rows' weren't read: no guess. Left out are also the searches the rivals step left out
 * itself (rivals.json's `dropped`). `newest` loses the rows of a search left out. Returns { rivals: rivals.json with the
 * searches kept, dropped: [{ service, reason, categories? }], shared: { <service>: [the categories that kept it] },
 * counts: { <service>: { matched, read } }, judged: [{ service, search, matched, why, missing: [{ category, held }]
 * }], searches: [{ service, kept, by: "count" | "unread" | "call" | "flag", call }] }.
 */
export function byTrade(rivals, profile, services = null) {
  if (!rivals) return { rivals, dropped: [], shared: {}, counts: {}, judged: [], searches: [] };
  const real = (list) => new Set((list ?? []).map(lower).filter((category) => category && !isCatchAll(category)));
  const mine = real(profile?.place?.categories);
  const dropped = (rivals.dropped ?? []).map((entry) => ({ service: clean(entry.service ?? entry.query), reason: clean(entry.reason) || OTHER_TRADE, ...(entry.categories ? { categories: entry.categories } : {}) })).filter((entry) => entry.service);
  const kept = [];
  const gone = new Set();
  const shared = {};
  const counts = {};
  const judged = [];
  const searches = [];
  for (const set of rivals.services ?? []) {
    const service = clean(set.service ?? set.query);
    const call = tradeCall(set, services, rivals.dropped);
    const read = topRivals(set).filter((rival) => Array.isArray(rival.categories) && real(rival.categories).size);
    const matches = read.map((rival) => [...real(rival.categories)].filter((category) => mine.has(category))).filter((common) => common.length);
    const counted = mine.size && read.length;
    if (counted) counts[service] = { matched: matches.length, read: read.length };
    const mostly = !counted || matches.length * 2 > read.length;
    if (call?.trade !== 'other' && (mostly || call?.trade === 'own')) {
      kept.push(set);
      if (counted && mostly) shared[service] = [...new Set(matches.flat())];
      if (!mostly) {
        const held = new Map();
        for (const rival of read) for (const category of real(rival.categories)) if (!mine.has(category)) held.set(category, (held.get(category) ?? 0) + 1);
        const named = new Map(read.flatMap((rival) => rival.categories.map((category) => [lower(category), clean(category)])));
        const missing = [...held].sort((a, b) => b[1] - a[1]).map(([category, n]) => ({ category: named.get(category), held: n }));
        judged.push({ service, search: clean(set.query ?? set.service), matched: `${matches.length} of ${read.length}`, why: call.why, missing });
      }
      searches.push({ service, kept: true, by: !counted ? 'unread' : mostly ? 'count' : 'call', call: call?.trade ?? null });
      continue;
    }
    if (!dropped.some((entry) => lower(entry.service) === lower(service))) dropped.push({ service, reason: OTHER_TRADE, ...(read.length ? { categories: [...new Set(read.flatMap((rival) => rival.categories))] } : {}) });
    for (const rival of set.rivals ?? []) gone.add(rival.ftid ?? rival.name);
    searches.push({ service, kept: false, by: call ? 'call' : 'flag', call: call?.trade ?? null });
  }
  for (const set of kept) for (const rival of set.rivals ?? []) gone.delete(rival.ftid ?? rival.name);
  const newest = (rivals.newest ?? []).filter((entry) => !gone.has(entry.ftid ?? entry.name));
  return { rivals: { ...rivals, services: kept, ...(rivals.newest ? { newest } : {}) }, dropped, shared, counts, judged, searches };
}

/**
 * The main service, for the primary category: services.json's first (ranked by what the business earns from and leads
 * with), and, for its search among `rivals` (the searches kept), each of the top 5 unpaid rows' primary category with
 * all of its categories. The primary is the first of a row's categories: Maps' own record (place.js, path [13]) lists
 * the primary first, the rest after it (alphabetical, but for a catch-all Google added): the business's first is the
 * one its Search panel names under its name. Catch-alls aside, `primaries` tallies them, most held first. The set is
 * the one whose `query` is the service's `search`, or whose `service` is its `name` or `search`. Returns null with no
 * services.json; `searched` false where no search kept is the main service's (another trade, or not searched).
 * { service, search, searched, position, rivals: [{ name, position, primary, categories }], primaries: [{ category, held }] }:
 * position is the business's own place in that search (rivals.json's business_position).
 */
export function mainService(services, rivals) {
  const first = (services?.services ?? []).find((entry) => entry && typeof entry === 'object' && clean(entry.name ?? entry.search));
  if (!first) return null;
  const key = (text) => clean(text).toLowerCase();
  const service = clean(first.name ?? first.search);
  const search = clean(first.search ?? first.name);
  const set = (rivals?.services ?? []).find((entry) => (entry.query && key(entry.query) === key(search)) || [key(service), key(search)].includes(key(entry.service)));
  if (!set) return { service, search, searched: false, rivals: [], primaries: [] };
  const top = topRivals(set).map((rival) => {
    const categories = (Array.isArray(rival.categories) ? rival.categories : []).map(clean).filter(Boolean);
    return { name: clean(rival.name), position: rival.position ?? null, primary: categories[0] ?? null, categories };
  });
  const held = new Map();
  for (const rival of top) if (rival.primary && !isCatchAll(rival.primary)) held.set(rival.primary, (held.get(rival.primary) ?? 0) + 1);
  const primaries = [...held].sort((a, b) => b[1] - a[1]).map(([category, n]) => ({ category, held: n }));
  return { service, search: clean(set.query ?? search), searched: true, position: Number.isFinite(set.business_position) ? set.business_position : null, rivals: top, primaries };
}

/**
 * A field a row's `cites` names, `<file>.<path>` (`profile.place.categories`: data/profile.json's place.categories),
 * from `data` ({ profile: <profile.json>, ... }). A `*` takes every item of a list (`services.services.*.name`).
 * Undefined where the data has no such field.
 */
export function cited(data, path) {
  const [file, ...keys] = path.split('.');
  let values = [data?.[file]];
  let many = false;
  for (const key of keys) {
    if (key === '*') {
      values = values.flatMap((value) => (Array.isArray(value) ? value : []));
      many = true;
    } else values = values.map((value) => (value && typeof value === 'object' ? value[key] : undefined));
  }
  return many ? values : values[0];
}

/**
 * What --open prints, for the judge: each row still carrying `judge` (its state, saw, judge, `main` and `judged`, then
 * each field its `cites` names with its value, from `data` as cited() reads it); then each settled fail and warning, a
 * line each, for the fixes, those on the website alone (siteOnly) apart; then, for every check named, its `why` (from
 * `catalogue`) and sources.
 * `checks` is checks.json as written.
 */
export function openRows(checks, data, catalogue = null) {
  const rows = checks?.rows ?? [];
  const open = rows.filter((row) => row.judge);
  const settled = rows.filter((row) => !row.judge && ['fail', 'warn'].includes(row.state));
  const key = (row) => `${row.id}${row.part ? `/${row.part}` : ''}`;
  const json = (value) => (value === undefined ? '(not in the data)' : JSON.stringify(value));
  const out = [`${plural(open.length, 'row')} to judge, of ${rows.length}. Fields cited as <file>.json <path>.`];
  for (const row of open) {
    out.push('', `## ${key(row)}: ${row.state}`, `judge: ${row.judge}`, `saw: ${row.saw || row.why || ''}`);
    if (row.main) out.push(`main: ${json(row.main)}`);
    if (row.judged) out.push(`judged: ${json(row.judged)}`);
    for (const path of row.cites ?? []) out.push(`${path.replace('.', '.json ')}: ${json(cited(data, path))}`);
  }
  const line = (row) => `${key(row)}: ${row.state}: ${row.saw || row.why || ''}`;
  const cards = settled.filter((row) => !siteOnly(row) && !sharedCard(row));
  const site = settled.filter(siteOnly);
  out.push('', `# Settled, each needing a fix (${cards.length})`, ...cards.map(line));
  for (const card of SHARED_CARDS) {
    const shared = settled.filter((row) => !siteOnly(row) && sharedCard(row) === card);
    if (shared.length) out.push('', `# Settled, the ${card.name}: one fix between them, ${cardKey(card)}, its saw each finding (${shared.length})`, ...shared.map(line));
  }
  if (site.length) out.push('', `# Settled, on the website alone: no fix, a site note in your hand-back (${site.length})`, ...site.map(line));
  const ids = [...new Set([...open, ...settled].map((row) => row.id))];
  out.push('', '# The checks: why, and sources', ...ids.map((id) => {
    const why = catalogue?.checks?.find((check) => check.id === id)?.why;
    const sources = rows.find((row) => row.id === id)?.sources ?? [];
    return `${id}: ${why ?? '(no why in the catalogue)'} Sources: ${sources.join(' ') || 'none'}`;
  }));
  return out.join('\n');
}

/** The rule a row comes from: its strength and sources, from the catalogue. */
function catalogueRule(catalogue, id) {
  const check = catalogue?.checks?.find((entry) => entry.id === id);
  return { strength: check?.strength ?? null, sources: check?.sources ?? [] };
}

/** A unit, suite, shop, level or the like, by the word an address gives it: style aside, the same kinds are one. */
const SUB_KINDS = { unit: 'unit', u: 'unit', apartment: 'unit', apt: 'unit', flat: 'unit', villa: 'unit', suite: 'suite', ste: 'suite', shop: 'shop', level: 'level', lvl: 'level', l: 'level', floor: 'level', office: 'office', bay: 'bay', factory: 'factory', warehouse: 'warehouse', tenancy: 'tenancy', kiosk: 'kiosk' };
const SUB = /\b(Unit|Apartment|Apt|Flat|Villa|Suite|Ste|Shop|Level|Lvl|Floor|Office|Bay|Factory|Warehouse|Tenancy|Kiosk)\.?\s*(?:No\.?\s*|#\s*)?(\d+[A-Za-z]?|[A-Za-z](?![A-Za-z]))\b|\b(U|L)(\d+[A-Za-z]?)\b/gi;
const STREET_AT = new RegExp(`(?:(\\d+[A-Za-z]?)\\s*\\/\\s*)?(\\d+[A-Za-z]?)(?:\\s*[-–]\\s*\\d+[A-Za-z]?)?\\s+([A-Za-z][\\w']*(?:\\s+[A-Za-z][\\w']*){0,2}?)\\s+${STREET}\\b`, 'i');
const STREET_LOOSE = /(?:(\d+[A-Za-z]?)\s*\/\s*)?(\d+[A-Za-z]?)\s+([A-Za-z'][A-Za-z']+)/;
/**
 * An address line's street number, street name (its first word, so "St" and "Street" are one) and the units, suites,
 * shops or levels it gives before them: "Unit 5 / 12 Wharf Street", "5/12 Wharf St" and "U5, 12 Wharf St"
 * all give unit 5 at 12 Wharf. Each sub-premise: { kind (null for a bare "5/"), id }. Null where no street
 * number and name show.
 */
export function addressParts(line) {
  const text = clean(line);
  const at = STREET_AT.exec(text) ?? STREET_LOOSE.exec(text);
  if (!at) return null;
  const subs = [];
  const end = at.index + (at[1] ? at[0].indexOf('/') : 0);
  for (const sub of text.slice(Math.max(0, at.index - 40), end).matchAll(SUB)) {
    const kind = SUB_KINDS[(sub[1] ?? sub[3]).toLowerCase()];
    const id = (sub[2] ?? sub[4]).toUpperCase();
    if (!subs.some((seen) => seen.kind === kind && seen.id === id)) subs.push({ kind, id });
  }
  if (at[1] && !subs.some((seen) => seen.id === at[1].toUpperCase())) subs.push({ kind: null, id: at[1].toUpperCase() });
  return { number: at[2].toUpperCase(), street: at[3].split(/\s+/)[0].toLowerCase(), subs };
}
/** The same sub-premise written another way: the same number, and the same kind or a bare "5/". */
const sameSub = (a, b) => a.id === b.id && (a.kind === b.kind || a.kind === null || b.kind === null);
/** A sub-premise as the report names it: "Unit 5", or "unit 5" for a bare "5/6". */
const subName = (sub) => (sub.kind === null ? `unit ${sub.id}` : `${sub.kind[0].toUpperCase()}${sub.kind.slice(1)} ${sub.id}`);

/**
 * Every row, from the data as read (each file parsed and decoded, null where missing). `links` is what fetching the
 * website and booking links found: { website: { ok, status, servedAt, error }, booking: {...} }, or null when not
 * fetched.
 */
export function checks({ site = null, profile = null, listings = null, rivals = null, reviews = null, photos = null, services = null, links = null, catalogue = null }) {
  const rows = [];
  // A search whose results were another trade compares the business with nothing it does: left out of every check.
  const trade = byTrade(rivals, profile, services);
  rivals = trade.rivals;
  const add = (id, part, state, saw, extra = {}) => rows.push({ id, part, state, saw: clean(saw), where: extra.where ?? [], ...(extra.why ? { why: extra.why } : {}), ...(extra.judge ? { judge: extra.judge } : {}), ...(extra.gap ? { gap: true } : {}), ...(extra.site_only ? { site_only: true } : {}), ...(extra.judged ? { judged: extra.judged } : {}), ...(extra.main ? { main: extra.main } : {}), ...(extra.cites ? { cites: extra.cites } : {}), ...catalogueRule(catalogue, id) });
  const none = (id, part, why) => add(id, part, 'unchecked', '', { why });
  /** Unchecked for the run's own reason (a file not written, a page not read): the report shows no reason for it. */
  const gap = (id, part, why) => add(id, part, 'unchecked', '', { why, gap: true });
  const place = profile?.place ?? null;
  const panel = profile?.panel ?? null;
  const flags = place?.flags ?? {};
  const noProfile = 'the profile step read no profile (no profile.json)';
  const sitePhones = (site?.summary?.phones ?? []).map((entry) => entry.phone);
  const siteHost = host(site?.servedAt ?? site?.site);
  const shownAddress = clean(place?.address);
  const serviceArea = profile?.kind ? profile.kind === 'service-area' : !shownAddress;

  // Listings. Google shows "Own this business?" to anyone who doesn't manage the profile, so the link alone proves
  // nothing: what only a manager can add (owner replies, a description, services, a booking link, posts, an ad) shows
  // it is claimed, and it fails only where the link shows and nothing an owner adds does.
  const claimLink = flags.claim_link ? 'Claim this business' : panel?.own_this_business ? 'Own this business?' : null;
  if (!place) gap('profile-claimed', null, noProfile);
  else if (profile.viewer === 'manager' || flags.you_manage || panel?.you_manage) add('profile-claimed', null, 'pass', 'Read in a Chrome signed in as one of its managers.', { where: ['profile'] });
  else {
    const signs = ownerSigns({ place, panel, reviews });
    const link = claimLink ? `; the "${claimLink}" link shows, but Google shows that to anyone who doesn't manage the profile` : '';
    if (signs.length) add('profile-claimed', null, 'pass', `What only a manager can add is there: ${signs.join(', ')}${link}.`, { where: ['profile'] });
    else if (claimLink) add('profile-claimed', null, 'fail', `The public profile shows "${claimLink}", and nothing only a manager can add: no owner replies, description, services, booking link or posts.`, { where: ['profile'] });
    else add('profile-claimed', null, 'unchecked', 'No claim link shows, and nothing only a manager can add.', { where: ['profile'], why: 'neither a claim link nor anything an owner adds shows, so it can\'t be told from outside' });
  }

  const found = listings?.listings ?? null;
  const others = (relations) => (found ?? []).filter((entry) => relations.includes(entry.relation));
  const describe = (entry) => `${entry.name}${entry.address ? `, ${entry.address}` : ', no address shown'}${entry.phone ? `, ${entry.phone}` : ''}: ${plural(entry.count ?? 0, 'review')}${entry.note ? ` (${clean(entry.note)})` : ''}`;
  if (!found) {
    gap('profile-real', 'duplicates', 'the profile step wrote no listings.json');
    gap('profile-real', 'moves', 'the profile step wrote no listings.json');
  } else {
    const dupes = others(['duplicate']);
    const allowed = others(['second-service', 'practitioner']);
    for (const entry of dupes) add('profile-real', 'duplicates', 'fail', `Another listing of this business: ${describe(entry)}.`, { where: [entry.url ?? entry.ftid ?? 'maps'] });
    for (const entry of allowed) add('profile-real', 'duplicates', 'warn', `A second listing (${entry.relation === 'practitioner' ? "a practitioner's own" : 'another location or department'}): ${describe(entry)}.`, { where: [entry.url ?? entry.ftid ?? 'maps'], judge: entry.relation === 'practitioner' ? "Google allows a public-facing practitioner's own listing: pass it unless it takes the practice's place for the practice's own name or main service, or duplicates the practice's details; then fail." : 'Google allows a second listing for a real second location with its own staff and signage, or a separate department: pass it where the notes show that; else fail as a duplicate.', cites: [`listings.listings.${found.indexOf(entry)}`, 'profile.place.name', 'profile.place.address', 'profile.place.categories', 'profile.notes'] });
    if (!dupes.length && !allowed.length) add('profile-real', 'duplicates', 'pass', `${plural((listings.searches ?? []).length, 'search', 'searches')} found no other listing of this business.`, { where: ['maps'] });
    const moved = others(['old-address']);
    if (moved.length) for (const entry of moved) add('profile-real', 'moves', 'fail', `A listing still live at an old address: ${describe(entry)}.`, { where: [entry.url ?? entry.ftid ?? 'maps'] });
    else add('profile-real', 'moves', 'pass', 'No listing at an old address was found.', { where: ['maps'] });
  }
  if (!place) {
    gap('profile-real', 'name', noProfile);
  } else {
    // The address shown is never flagged, whatever it is: hiding it costs rank and makes no address eligible.
    const name = clean(place.name);
    if (/\b(pty\.?\s*ltd|ltd|limited|inc|incorporated)\b/i.test(name) || /[|!*#~^@•★]/.test(name)) add('profile-real', 'name', 'warn', `The profile's name is "${name}".`, { where: ['profile'], judge: 'Keep the warning unless the signage or Street View shows the legal term or the characters.', cites: ['profile.place.name', 'profile.street_view', 'site.summary.names'] });
    else add('profile-real', 'name', 'pass', `The profile's name is "${name}".`, { where: ['profile'] });
    if (name.length > 30) add('profile-real', 'name-length', 'warn', `The name runs to ${name.length} characters: "${name}".`, { where: ['profile'], judge: 'Warn only where the name holds words the business does not trade under (a service or suburb added); else pass.', cites: ['profile.place.name', 'site.summary.names'] });
  }

  // Filtered listings.
  if (!found && !rivals) gap('no-listing-filter', null, 'the profile and rivals steps wrote no listings.json or rivals.json');
  else {
    const sharing = others(['shares-address', 'shares-phone', 'shares-website']);
    for (const entry of sharing) add('no-listing-filter', null, 'warn', `Another business's listing shares this one's ${entry.relation.replace('shares-', '')}: ${describe(entry)}.`, { where: [entry.url ?? entry.ftid ?? 'maps'] });
    const pin = place?.pin;
    const mine = new Set((place?.categories ?? []).map((category) => category.toLowerCase()));
    const near = [];
    for (const rival of (rivals?.services ?? []).flatMap((set) => set.rivals ?? [])) {
      if (!pin || !rival.pin || rival.ftid === place?.ftid) continue;
      const metres = Math.round(km(pin, rival.pin) * 1000);
      if (metres <= 60 && (rival.categories ?? []).some((category) => mine.has(String(category).toLowerCase())) && !near.some((seen) => seen.name === rival.name)) near.push({ name: rival.name, metres });
    }
    for (const rival of near) add('no-listing-filter', null, 'warn', `${rival.name}, in the same category, is ${rival.metres} m away: Google may hide one of the two for some searches.`, { where: ['maps'] });
    if (!sharing.length && !near.length) add('no-listing-filter', null, 'pass', 'No other listing shares the address, phone or website, and no same-category rival is within 60 m.', { where: ['maps'] });
  }

  // Details against the site.
  if (!place || !site?.summary) {
    for (const part of ['phone', 'address', 'name', 'hours']) gap('details-match-everywhere', part, !place ? noProfile : 'the site could not be read (no site.json)');
  } else {
    const phone = normPhone(place.phone);
    let mainPhone;
    if (!phone) mainPhone = ['fail', 'The profile shows no phone number.', ['profile']];
    else if (!sitePhones.length) mainPhone = ['warn', `The profile's phone is ${place.phone}; the site's pages read show no phone number.`, ['profile', 'site'], true];
    else if (sitePhones.includes(phone)) mainPhone = ['pass', `The profile's phone, ${place.phone}, is on the site.`, ['profile', 'site']];
    else mainPhone = ['fail', `The profile's phone is ${place.phone}; the site shows ${sitePhones.join(', ')}.`, ['profile', 'site']];
    // Every other listing of the business (a duplicate, an old address) against the profile's and the site's phones:
    // one showing another number fails; one showing none is left to the duplicates row.
    const known = new Set([phone, ...sitePhones].filter(Boolean));
    const ours = phone ? `the profile's ${place.phone}` : `the site's ${sitePhones.join(', ')}`;
    const wrong = known.size ? others(['duplicate', 'old-address']).filter((entry) => normPhone(entry.phone) && !known.has(normPhone(entry.phone))) : [];
    const [mainState, mainSaw, mainWhere, onSite] = mainPhone;
    if (!wrong.length) add('details-match-everywhere', 'phone', mainState, mainSaw, { where: mainWhere, site_only: onSite });
    else {
      const listed = wrong.map((entry) => `Another listing of the business, "${clean(entry.name)}" (${plural(entry.count ?? 0, 'review')}), gives ${entry.phone}, not ${ours}.`);
      add('details-match-everywhere', 'phone', 'fail', `${mainSaw} ${listed.join(' ')}`, { where: [...mainWhere, ...wrong.map((entry) => entry.url ?? entry.ftid ?? 'maps')] });
    }

    const siteAddresses = (site.summary.addresses ?? []).map((entry) => entry.address);
    if (!shownAddress) add('details-match-everywhere', 'address', 'pass', `No address is shown on the profile${siteAddresses.length ? `; the site shows "${siteAddresses[0]}"` : ''}.`, { where: ['profile', 'site'] });
    else {
      // The same street number and street on the site: the profile matches unless the site gives a unit, suite, shop or
      // level there that the profile's address lacks (warn: add it) or gives another one (left to judge).
      const mine = addressParts(shownAddress);
      const same = mine ? siteAddresses.filter((line) => { const theirs = addressParts(line); return theirs && theirs.number === mine.number && theirs.street === mine.street; }) : [];
      const given = [];
      for (const line of same) for (const sub of addressParts(line).subs) if (!given.some((seen) => sameSub(seen.sub, sub))) given.push({ sub, line });
      const lacking = given.filter((entry) => !mine.subs.some((sub) => sameSub(sub, entry.sub)));
      const extra = mine ? mine.subs.filter((sub) => !given.some((entry) => sameSub(entry.sub, sub))) : [];
      if (same.length && lacking.length && !extra.length) {
        const names = lacking.map((entry) => subName(entry.sub));
        const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
        add('details-match-everywhere', 'address', 'warn', `The site gives ${list} at this address ("${lacking[0].line}"); the profile's address, "${shownAddress}", lacks ${names.length > 1 ? 'them' : 'it'}.`, { where: ['profile', 'site'] });
      } else if (same.length && (!given.length || !lacking.length)) add('details-match-everywhere', 'address', 'pass', `The profile's address, "${shownAddress}", is on the site.`, { where: ['profile', 'site'] });
      else add('details-match-everywhere', 'address', siteAddresses.length ? 'fail' : 'warn', `The profile's address is "${shownAddress}"; the site ${siteAddresses.length ? `shows ${siteAddresses.slice(0, 3).map((line) => `"${line}"`).join(', ')}` : 'shows no street address'}.`, { where: ['profile', 'site'], ...(siteAddresses.length ? { judge: 'Fail only where the two are different places, not the same address written another way.', cites: ['profile.place.address', 'site.summary.addresses'] } : { site_only: true }) });
    }

    const key = (text) => clean(text).toLowerCase().replace(/\b(pty|ltd|limited|the)\b/g, '').replace(/[^a-z0-9]+/g, '');
    const names = site.summary.names ?? [];
    if (names.some((name) => key(name) && (key(name).includes(key(place.name)) || key(place.name).includes(key(name))))) add('details-match-everywhere', 'name', 'pass', `The profile's name, "${place.name}", is the name the site goes by.`, { where: ['profile', 'site'] });
    else add('details-match-everywhere', 'name', 'warn', `The profile's name is "${place.name}"; the site goes by ${names.slice(0, 4).map((name) => `"${name}"`).join(', ') || 'no name found'}.`, { where: ['profile', 'site'], judge: 'Pass where they are the same business name written another way.', cites: ['profile.place.name', 'site.summary.names'] });

    const shown = site.summary.hours ?? [];
    const ldHours = site.summary.hours_ld ?? [];
    if (!shown.length && !ldHours.length) add('details-match-everywhere', 'hours', 'pass', 'The site states no hours to set against the profile\'s.', { where: ['site'] });
    else add('details-match-everywhere', 'hours', 'warn', `The profile: ${(place.hours ?? []).join('; ') || 'no hours'}. ${[shown.length && `The site's pages: ${shown.slice(0, 8).join('; ')}.`, ldHours.length && `The site's business data (JSON-LD): ${ldHours.slice(0, 8).join('; ')}.`].filter(Boolean).join(' ')}`, { where: ['profile', 'site'], judge: 'Pass where they agree. Where a day\'s hours differ (on the pages or in the business data), fail where the profile shows fewer; where it shows more, keep the warning with "site_only": true, a site note: fewer hours on the profile can cut when Google shows it.', cites: ['profile.place.hours', 'site.summary.hours', 'site.summary.hours_ld'] });
  }

  if (!place) gap('profile-local-number', null, noProfile);
  else if (!normPhone(place.phone)) none('profile-local-number', null, 'the profile shows no phone');
  else if (/^1[38]/.test(normPhone(place.phone))) add('profile-local-number', null, 'warn', `The profile's phone is ${place.phone}, a national number.`, { where: ['profile'] });
  else add('profile-local-number', null, 'pass', `The profile's phone is ${place.phone}.`, { where: ['profile'] });

  // Categories: judgement, against the rivals.
  const rivalCategories = (rivals?.services ?? []).map((set) => {
    const tally = {};
    for (const rival of set.rivals ?? []) for (const category of rival.categories ?? []) tally[category] = (tally[category] ?? 0) + 1;
    return `"${set.service}": ${Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([category, n]) => `${category} ${n}`).join(', ') || 'no categories read'}`;
  });
  if (!place) for (const part of ['primary', 'rules', 'secondaries']) gap('profile-category', part, noProfile);
  else {
    const categories = place.categories ?? [];
    const free = Math.max(0, CATEGORY_LIMIT - categories.length);
    const slots = free ? `${categories.length} of Google's ${CATEGORY_LIMIT}, room for ${free} more` : `all ${CATEGORY_LIMIT} Google allows: full`;
    const room = free
      ? `Name no more categories to add than the ${plural(free, 'free slot')}; past that, say adding one means dropping one first, without choosing which.`
      : `The profile is full: advise no addition. Where one is missing, the fix says it holds Google's ${CATEGORY_LIMIT} and adding it means dropping one first, without choosing which.`;
    const seen = `The profile's categories (${slots}): ${categories.join(', ') || 'none shown'}. The rivals' categories, by service: ${rivalCategories.join('; ') || 'none read'}.`;
    // The primary: the main service decides it, the rivals' primaries for its search only check it (the row's `main`).
    const main = mainService(services, rivals);
    const theirs = main?.primaries.map((entry) => `${entry.category} ${entry.held}`).join(', ');
    const mainSeen = !main
      ? ' No services list was written, so the main service is the site\'s and the profile\'s main line of work.'
      : ` The main service: ${main.service} (services.json's first)${main.searched ? `; the top ${main.rivals.length} for "${main.search}" have as their primary: ${theirs || 'none read'}` : `; no rival search of its own was kept`}.`;
    add('profile-category', 'primary', 'unchecked', `${seen}${mainSeen}`, { where: ['profile', 'rivals'], main, judge: `The main service (the row's "main") picks the primary: the most specific Google category that truly describes it. Pass where the profile's primary is it; else fail, worded by wording.md's Main category, the old primary kept as an additional category. The rivals' primaries ("main.primaries") are a check only: where most differ from your pick, the fix says so; they never decide. A new primary not among the categories takes a slot. ${room}`, cites: ['profile.place.categories', 'services.services.*.name'] });
    add('profile-category', 'rules', 'unchecked', seen, { where: ['profile'], judge: 'Fail a category that names a feature, is there only as a keyword, or is the parent of one already chosen; else pass. A broad one Google adds itself (such as "Service establishment") may not be the owner\'s to remove: warn, never fail, on that alone.', cites: ['profile.place.categories', 'services.services.*.name'] });
    // A search kept on the rivals step's call, though few of its rivals share a category: they hold one the profile
    // lacks for work the business does, which the category advice names (the row's `judged`).
    const judged = trade.judged.filter((entry) => entry.missing.length);
    const held = (entry) => entry.missing.map((item) => `${item.category} ${item.held}`).join(', ');
    const onCall = judged.length
      ? ` Kept on the rivals step's call, though few of their rivals share a category with the profile: ${judged.map((entry) => `"${entry.search}" (${entry.matched} share one${entry.why ? `; ${entry.why}` : ''}; the categories its rivals hold that the profile lacks: ${held(entry)})`).join('; ')}. For each, the counts are evidence, not the answer: advise the one category that best names that search's work and is true of the business, never a broad one only because most hold it, saying how many of that search's top 5 hold it.`
      : '';
    add('profile-category', 'secondaries', categories.length <= 1 ? 'warn' : 'unchecked', seen, { where: ['profile', 'rivals', 'site'], judge: `${categories.length <= 1 ? 'Keep the warning where the site lists other real services; advise each relevant secondary missing.' : 'Warn, advising each relevant secondary missing, a real line of business the rivals carry and the site offers; else pass. Never a number to reach.'}${onCall} ${room}`, cites: ['profile.place.categories', 'services.services.*.name', 'profile.place.services'], ...(judged.length ? { judged } : {}) });
  }

  // Services and description. The main services: services.json's first, a search the rivals step called another
  // trade skipped; whether the list covers each, in other words, is the judge's.
  const mains = (services?.services ?? []).filter((entry) => entry && typeof entry === 'object' && clean(entry.name ?? entry.search) && entry.trade !== 'other').slice(0, MAIN_SERVICES).map((entry) => clean(entry.name ?? entry.search));
  if (!place) {
    gap('profile-services-attributes', 'services', noProfile);
    gap('profile-services-attributes', 'main', noProfile);
    gap('profile-services-attributes', 'attributes', noProfile);
  } else {
    const services = (place.services ?? []).flatMap((group) => group.services ?? []).filter(Boolean);
    const shownOnly = 'Google shows a profile\'s services only to a signed-in visitor';
    if (!services.length && !place.signed_in) none('profile-services-attributes', 'services', shownOnly);
    else if (!services.length) add('profile-services-attributes', 'services', 'warn', 'The profile lists no services.', { where: ['profile'] });
    else {
      const priced = services.filter((service) => /[$£€]\s?\d|\b\d{4}\s?\d{3}\s?\d{3}\b|\b0\d[\s\d]{8,}/.test(service));
      if (priced.length) add('profile-services-attributes', 'services', 'warn', `A price or phone number in a service's name: ${priced.slice(0, 4).map((service) => `"${service}"`).join(', ')}.`, { where: ['profile'] });
      else add('profile-services-attributes', 'services', 'pass', `${plural(services.length, 'service')} listed: ${services.slice(0, 12).join(', ')}${services.length > 12 ? ' ...' : ''}.`, { where: ['profile'], judge: 'Warn where custom names stand in for Google\'s preset services that fit; else pass.', cites: ['profile.place.services', 'profile.place.categories'] });
    }
    const quoted = (list) => list.map((name) => `"${name}"`).join(', ');
    if (!mains.length) gap('profile-services-attributes', 'main', 'the profile step wrote no services list (no services.json)');
    else if (!services.length && !place.signed_in) none('profile-services-attributes', 'main', shownOnly);
    else if (!services.length) add('profile-services-attributes', 'main', 'warn', `The services list is empty, so none of the main services is on it: ${quoted(mains)}.`, { where: ['profile', 'site'] });
    else {
      const list = (place.services ?? []).map((group) => `${clean(group.type) || 'no category'}: ${(group.services ?? []).filter(Boolean).join(', ')}`).join('; ');
      add('profile-services-attributes', 'main', 'unchecked', `The main services (services.json's first ${mains.length}): ${quoted(mains)}. The profile's services list, by category: ${list}.`, { where: ['profile', 'site'], judge: 'Warn, naming each main service the list doesn\'t cover (one named another way covers it: "Scooter repair" covers "Scooter servicing and repairs"); else pass. Its fix is the services card (wording.md).', cites: ['services.services.*.name', 'profile.place.services'] });
    }
    const attributes = (place.attributes ?? []).flatMap((group) => group.items ?? []);
    if (!attributes.length) add('profile-services-attributes', 'attributes', 'warn', 'The profile shows no attributes.', { where: ['profile'] });
    else add('profile-services-attributes', 'attributes', 'pass', `Attributes shown: ${attributes.slice(0, 10).join(', ')}.`, { where: ['profile'] });
  }

  if (!place) gap('profile-description', null, noProfile);
  else {
    const description = clean(place.description ?? panel?.description);
    const problems = [];
    if (description.length > 750) problems.push(`${description.length} characters, over Google's 750`);
    if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|com\.au|net|org|au)\b/i.test(description)) problems.push('a link');
    if (/[$£€]\s?\d/.test(description)) problems.push('a price');
    const cta = REWARD_OR_CTA.exec(description);
    if (cta) problems.push(`"${cta[0]}"`);
    if (!description) add('profile-description', null, 'warn', 'The profile has no description ("From the business").', { where: ['profile'] });
    else if (problems.length) add('profile-description', null, 'fail', `The description holds ${problems.join(', ')}: "${description.slice(0, 200)}${description.length > 200 ? '...' : ''}"`, { where: ['profile'] });
    else add('profile-description', null, 'pass', `The description (${description.length} characters): "${description.slice(0, 200)}${description.length > 200 ? '...' : ''}"`, { where: ['profile'], judge: 'Warn where it does not say plainly what the business does and where, or stuffs services or suburbs; else pass.', cites: ['profile.place.description', 'profile.panel.description', 'profile.place.categories', 'profile.place.address', 'profile.kind'] });
  }

  // Hours.
  if (!place) for (const part of ['closed', 'holiday', '24-hours', 'regular']) gap('profile-hours', part, noProfile);
  else {
    const hours = place.hours ?? [];
    add('profile-hours', 'closed', flags.temporarily_closed ? 'fail' : 'pass', flags.temporarily_closed ? 'The profile is marked "Temporarily closed".' : 'Not marked closed.', { where: ['profile'], ...(flags.temporarily_closed ? { judge: 'Fail where the business is trading (its site says so); pass where it really is closed for now.', cites: ['profile.place.flags.temporarily_closed', 'site.summary.hours', 'site.summary.hours_ld'] } : {}) });
    // The panel's text before the hours list is opened can lack the label, which the opened list shows (hours_list).
    const differ = flags.hours_might_differ === true || profile?.hours_list?.might_differ === true;
    add('profile-hours', 'holiday', differ ? 'fail' : 'pass', differ ? `Google shows its "hours might differ" warning${flags.hours_might_differ ? '' : ' on its hours list'}.` : 'No "hours might differ" warning shows.', { where: ['profile'] });
    if (flags.open_24_hours) add('profile-hours', '24-hours', 'warn', `The profile says "Open 24 hours". The site: ${[...(site?.summary?.hours ?? []), ...(site?.summary?.hours_ld ?? [])].slice(0, 3).join('; ') || 'no hours stated'}.`, { where: ['profile', 'site'], judge: 'Pass where it is open around the clock. Where only the site\'s hours disagree, keep the warning with "site_only": true, a site note: fewer hours on the profile can cut when Google shows it. Fail only where a Google rule plainly requires the change (its risk then medium).', cites: ['profile.place.hours', 'site.summary.hours', 'site.summary.hours_ld'] });
    if (!hours.length) add('profile-hours', 'regular', profile?.appointment_only ? 'pass' : 'warn', profile?.appointment_only ? 'No regular hours: an appointment-only business may list none.' : 'The profile shows no regular hours.', { where: ['profile'] });
    else add('profile-hours', 'regular', 'pass', `Hours: ${hours.join('; ')}.`, { where: ['profile'] });
  }

  if (!place) gap('profile-opening-date', null, noProfile);
  else if (flags.opened) add('profile-opening-date', null, 'pass', `The profile shows "${flags.opened}".`, { where: ['profile'] });
  else none('profile-opening-date', null, 'the public profile shows no opening date; it may be set and not shown');

  // Links.
  if (!place) {
    for (const part of ['website', 'booking']) gap('profile-links-own', part, noProfile);
    gap('profile-link-tagged', null, noProfile);
  } else {
    const website = place.website;
    const webHost = website ? host(website) : null;
    const fetched = links?.website;
    if (!website) add('profile-links-own', 'website', site?.summary ? 'fail' : 'warn', `The profile has no website${siteHost ? `, while the business's site is ${siteHost}` : ''}.`, { where: ['profile'] });
    else if (SOCIAL.test(webHost)) add('profile-links-own', 'website', 'fail', `The website button opens ${webHost}, a social or directory page, not the business's own site.`, { where: ['profile'] });
    else if (siteHost && webHost !== siteHost && host(fetched?.servedAt) !== siteHost) add('profile-links-own', 'website', 'fail', `The website button opens ${webHost}${fetched?.servedAt ? ` (it lands on ${host(fetched.servedAt)})` : ''}; the business's site is ${siteHost}.`, { where: ['profile'], judge: 'Pass where that address is the business\'s own site under another name.', cites: ['profile.place.website', 'site.site', 'site.servedAt', 'site.summary.names'] });
    else if (!fetched) gap('profile-links-own', 'website', 'its website link was not fetched');
    else if (!fetched.ok) add('profile-links-own', 'website', 'fail', `The website button's page does not load: ${fetched.error ?? `status ${fetched.status}`}.`, { where: ['profile'] });
    else add('profile-links-own', 'website', 'pass', `The website button opens ${webHost}, which loads.`, { where: ['profile'] });

    const booking = place.booking ?? panel?.appointment_links?.[0]?.url ?? null;
    const bookHost = booking ? host(booking) : null;
    if (!booking) add('profile-links-own', 'booking', 'pass', 'No booking link is shown.', { where: ['profile'] });
    else if (SHORT_OR_CHAT.test(bookHost) || SOCIAL.test(bookHost)) add('profile-links-own', 'booking', 'fail', `The booking link opens ${bookHost}, a ${SHORT_OR_CHAT.test(bookHost) ? 'link shortener or messaging link' : 'social page'}.`, { where: ['profile'] });
    else if (/contact/i.test(booking)) add('profile-links-own', 'booking', 'fail', `The booking link is a contact page: ${booking}.`, { where: ['profile'] });
    else if (!links?.booking) gap('profile-links-own', 'booking', 'its booking link was not fetched');
    else if (!links.booking.ok) add('profile-links-own', 'booking', 'fail', `The booking link's page does not load: ${links.booking.error ?? `status ${links.booking.status}`}.`, { where: ['profile'] });
    else add('profile-links-own', 'booking', 'pass', `The booking link opens ${booking}, which loads.`, { where: ['profile'], judge: 'Fail where the page cannot book this location (a general enquiry form, a page about booking); else pass.', cites: ['profile.place.booking', 'profile.panel.appointment_links', 'profile.place.address'] });

    if (!website) none('profile-link-tagged', null, 'the profile has no website link');
    else if (/[?&]utm_/i.test(website)) add('profile-link-tagged', null, 'pass', `The website link is tagged: ${website}.`, { where: ['profile'] });
    else add('profile-link-tagged', null, 'warn', `The website link has no UTM tags: ${website}.`, { where: ['profile'] });
  }

  if (!panel) gap('socials-match', 'profile', 'the Search panel was not read');
  else {
    const siteSocials = new Set((site?.summary?.socials ?? []).map(socialKey));
    const strays = (panel.profiles ?? []).filter((link) => !siteSocials.has(socialKey(link.url)));
    if (!(panel.profiles ?? []).length) add('socials-match', 'profile', 'pass', 'The profile shows no social links.', { where: ['Search panel'] });
    else if (strays.length) add('socials-match', 'profile', 'warn', `Social links on the profile the site doesn't link: ${strays.map((link) => link.url).join(', ')}.`, { where: ['Search panel', 'site'], judge: 'Pass each that is the business\'s own current account; keep the warning for one that is old or not its own.', cites: ['profile.panel.profiles', 'site.summary.socials', 'profile.place.name'] });
    else add('socials-match', 'profile', 'pass', `The profile's social links are the site's own: ${panel.profiles.map((link) => link.url).join(', ')}.`, { where: ['Search panel', 'site'] });
  }

  // Service area. Google seldom lists a hidden-address profile's suburbs publicly, but Maps draws its area as an
  // outline (profile.json `service_area.drawn`): either shows it is set. Where the address is hidden and fewer than
  // Google's 20 show (or none, under an outline), the `suburbs` part warns to list them, nearest first: it tells
  // customers where the business works. Never for a profile that shows a street address.
  if (!place) gap('service-area-set', null, noProfile);
  else {
    const seen = profile?.service_area ?? {};
    const panelAreas = (panel?.service_areas ?? []).filter(Boolean);
    const areas = panelAreas.length ? panelAreas : (seen.areas ?? []).filter(Boolean);
    const shownOn = panelAreas.length ? ['Search panel'] : ['profile'];
    const radius = areas.find((area) => /\b\d+\s?(km|kilomet|mi|mile)/i.test(area) || /radius/i.test(area));
    if (radius) add('service-area-set', null, 'fail', `The service area is an old radius: "${radius}".`, { where: shownOn });
    else if (areas.length) {
      const count = areas.join(', ').split(/,|\band\b/).filter((part) => part.trim()).length;
      add('service-area-set', null, 'pass', `The service area: ${areas.join('; ')} (about ${plural(count, 'area')}).`, { where: shownOn });
      const free = AREA_LIMIT - count;
      if (!shownAddress && free > 0) add('service-area-set', 'suburbs', 'warn', `Google lists about ${plural(count, 'area')} of its ${AREA_LIMIT}: room for ${free} more. Listed: ${areas.join('; ')}.`, { where: shownOn });
    } else if (seen.drawn) {
      add('service-area-set', null, 'pass', 'Google Maps draws the service area as an outline on the map; Google doesn\'t list its suburbs publicly.', { where: ['Google Maps'] });
      if (!shownAddress) add('service-area-set', 'suburbs', 'warn', `Google doesn't list the service area's suburbs publicly, so how many of its ${AREA_LIMIT} are set can't be seen.`, { where: ['Google Maps'] });
    } else if (!serviceArea) add('service-area-set', null, 'pass', 'A shop-front profile: a service area is optional.', { where: ['profile'] });
    else if (!panel) gap('service-area-set', null, 'the Search panel, which shows the service area, was not read');
    else none('service-area-set', null, 'Google shows no service area for this profile publicly');
  }

  // Photos.
  if (!photos) gap('profile-photos-own', null, 'the profile step wrote no photos.json');
  else {
    const notes = [];
    if ((photos.ai_or_filtered ?? []).length) add('profile-photos-own', null, 'fail', `AI-made or heavily filtered: ${photos.ai_or_filtered.join('; ')}.`, { where: ['profile photos'] });
    if (photos.logo_only || photos.by_owner === 0 || (Number.isFinite(photos.owner_newest_days) && photos.owner_newest_days > 365)) {
      notes.push(photos.logo_only ? 'the owner\'s photos are a logo alone' : photos.by_owner === 0 ? 'no photos from the owner' : `the owner's newest photo is about ${Math.round(photos.owner_newest_days / 30)} months old`);
      add('profile-photos-own', null, 'warn', `${notes[0][0].toUpperCase()}${notes[0].slice(1)}.`, { where: ['profile photos'] });
    }
    const short = [];
    if (!serviceArea) for (const [key, label] of [['outside', 'outside'], ['inside', 'inside']]) if (Number.isFinite(photos[key]) && photos[key] < 3) short.push(`${photos[key]} ${label}`);
    for (const [key, label] of [['work', 'of the work'], ['team', 'of the team']]) if (Number.isFinite(photos[key]) && photos[key] < 3) short.push(`${photos[key]} ${label}`);
    if (short.length) add('profile-photos-own', 'counts', 'warn', `Fewer than Google's 3 of each: ${short.join(', ')}.`, { where: ['profile photos'] });
    if (!rows.some((row) => row.id === 'profile-photos-own')) add('profile-photos-own', null, 'pass', `${photos.by_owner ?? 'Some'} photos from the owner, the newest about ${Number.isFinite(photos.owner_newest_days) ? `${photos.owner_newest_days} days` : 'recent'} old.`, { where: ['profile photos'] });
  }

  // Reviews.
  const count = place?.count ?? 0;
  if (!place) gap('rating-threshold', null, noProfile);
  else if (!count) none('rating-threshold', null, 'the profile has no reviews yet');
  else add('rating-threshold', null, place.rating < 4 ? 'fail' : place.rating < 4.5 ? 'warn' : 'pass', `Rated ${place.rating} from ${plural(count, 'review')}.`, { where: ['profile'] });

  const sets = (rivals?.services ?? []).filter((set) => (set.rivals ?? []).length);
  if (!place) gap('review-count', null, noProfile);
  else if (!sets.length) gap('review-count', null, 'no rivals were read');
  else {
    const lines = sets.map((set) => ({ service: set.service, median: median(set.rivals.map((rival) => rival.count ?? 0)), n: set.rivals.length }));
    const behind = lines.filter((line) => line.median !== null && count < line.median / 2);
    add('review-count', null, behind.length ? 'warn' : 'pass', `${plural(count, 'review')}. The rivals' median, by service: ${lines.map((line) => `"${line.service}" ${line.median} (top ${line.n})`).join('; ')}.`, { where: ['profile', 'rivals'] });
  }

  const read = reviews?.read ?? null;
  if (!place) gap('reviews-clean', 'warning', noProfile);
  else add('reviews-clean', 'warning', flags.fake_reviews_notice || flags.reviews_paused ? 'fail' : 'pass', flags.fake_reviews_notice ? 'Google shows its notice that fake reviews were removed.' : flags.reviews_paused ? 'Google shows its banner that new reviews are paused.' : 'No Google notice or banner about the reviews.', { where: ['profile'] });
  if (!read) {
    gap('reviews-clean', 'reward', 'the reviews were not read (no reviews.json)');
    gap('reviews-clean', 'repeated', 'the reviews were not read (no reviews.json)');
  } else {
    const rewards = read.reward_mentions ?? [];
    if (rewards.length) add('reviews-clean', 'reward', 'warn', `${plural(rewards.length, 'review mentions', 'reviews mention')} what may be a reward: ${rewards.slice(0, 3).map((entry) => `"${clean(entry.words)}" (${entry.age})`).join('; ')}.`, { where: ['reviews'], judge: 'Keep the warning only where a review says it was asked for in return for something; else pass.', cites: ['reviews.read.reward_mentions'] });
    else add('reviews-clean', 'reward', 'pass', `None of ${plural(read.parsed ?? 0, 'review')} read mentions a reward.`, { where: ['reviews'] });
    const base = read.positive_with_text ?? 0;
    const [topName, nameCount] = (read.names_repeated ?? [])[0] ?? [null, 0];
    const [topWord, wordCount] = (read.words_repeated ?? [])[0] ?? [null, 0];
    const share = (n) => (base ? n / base : 0);
    const heavy = base >= 10 && (share(nameCount) >= 0.3 || share(wordCount) >= 0.3);
    add('reviews-clean', 'repeated', heavy ? 'warn' : 'pass', `Across ${plural(base, 'positive review')} with text: the most repeated name ${topName ? `"${topName}" in ${nameCount}` : 'none'}, the most repeated word ${topWord ? `"${topWord}" in ${wordCount}` : 'none'}.`, { where: ['reviews'], ...(heavy ? { judge: 'Keep the warning where a staff name or keyword runs through reviews as if asked for; pass where it is the trade\'s own word or the owner\'s name in natural praise.', cites: ['reviews.read.names_repeated', 'reviews.read.words_repeated', 'reviews.read.positive_with_text', 'profile.place.categories'] } : {}) });
  }

  if (!read) {
    for (const part of ['unanswered', 'replies', 'identical']) gap('negative-reviews-answered', part, 'the reviews were not read (no reviews.json)');
  } else {
    const low = reviews.low ?? [];
    const recent = (entry) => entry.days !== null && entry.days !== undefined && entry.days <= 365;
    const unanswered = low.filter((entry) => recent(entry) && !entry.reply);
    const clinic = Boolean(profile?.clinic);
    if (unanswered.length) add('negative-reviews-answered', 'unanswered', 'fail', `${plural(unanswered.length, 'complaint')} from the past year with no reply: ${unanswered.slice(0, 4).map((entry) => `${entry.stars} stars, ${entry.age}, "${clean(entry.text).slice(0, 60)}"`).join('; ')}.`, { where: ['reviews'] });
    else add('negative-reviews-answered', 'unanswered', 'pass', `${plural(low.filter(recent).length, 'complaint')} (3 stars or fewer) in the past year, each with a reply.`, { where: ['reviews'] });
    const replied = low.filter((entry) => recent(entry) && entry.reply);
    if (replied.length) add('negative-reviews-answered', clinic ? 'clinic-replies' : 'replies', 'unchecked', `${plural(replied.length, 'reply', 'replies')} to recent complaints, in reviews.json.`, { where: ['reviews'], judge: clinic ? 'A clinic: fail a reply that confirms the reviewer was a patient or discusses their care, or argues; replies stay short and neutral. Else pass.' : 'Fail a reply that argues or attacks, gives private details, reads as stiff boilerplate, or offers a deal; a calm, factual rebuttal of a try-on passes. Never fail for no apology, slowness or length. Else pass.', cites: replied.map((entry) => `reviews.low.${low.indexOf(entry)}`) });
    else add('negative-reviews-answered', clinic ? 'clinic-replies' : 'replies', 'pass', 'No replies to recent complaints to judge.', { where: ['reviews'] });
    const same = read.identical_replies ?? [];
    if (same.length) add('negative-reviews-answered', 'identical', 'fail', `Replies word for word the same: ${same.slice(0, 3).map((entry) => `"${clean(entry.text).slice(0, 70)}..." ${entry.count} times`).join('; ')}.`, { where: ['reviews'], judge: 'Pass where the copies are only short thank-yous under praise (replies to good reviews are not checked); keep the fail where any copy answers a complaint.', cites: ['reviews.read.identical_replies'] });
    else add('negative-reviews-answered', 'identical', 'pass', `No two of ${plural(read.replied ?? 0, 'reply', 'replies')} are the same word for word.`, { where: ['reviews'] });
  }

  if (!site?.summary) gap('reviews-ask-allowed', null, 'the site could not be read (no site.json)');
  else {
    const asks = site.summary.asks ?? {};
    const found = [...(asks.reward ?? []).map((entry) => `a reward: "${clean(entry.words).slice(0, 120)}" (${entry.page})`), ...(asks.gate ?? []).map((entry) => `a gate: "${entry.words.map(clean).join(' ... ')}" (${entry.page})`)];
    if (found.length) add('reviews-ask-allowed', null, 'fail', `The site asks for reviews with ${found.join('; ')}.`, { where: ['site'], judge: 'Keep the fail only where the words really offer something for a review, or steer only happy customers to Google; else pass.', cites: ['site.summary.asks.reward', 'site.summary.asks.gate'] });
    else add('reviews-ask-allowed', null, 'pass', `No reward or gate on the ${plural(site.pages?.length ?? 0, 'page')} read${(asks.links ?? []).length ? `; it links to Google's review form` : ''}.`, { where: ['site'] });
  }

  if (!read) gap('reviews-recent', null, 'the reviews were not read (no reviews.json)');
  else {
    const newest = read.newest_days;
    const pace = (rivals?.newest ?? []).map((entry) => entry.in_90_days_of_10).filter(Number.isFinite);
    const theirs = median(pace);
    const stale = Number.isFinite(newest) && newest > 30;
    const slow = theirs !== null && theirs >= 2 * Math.max(1, Math.min(10, read.in_90_days ?? 0));
    add('reviews-recent', null, stale || slow ? 'warn' : 'pass', `The newest review is about ${Number.isFinite(newest) ? `${newest} days` : 'an unknown time'} old; ${plural(read.in_90_days ?? 0, 'review')} in about the past 90 days${theirs !== null ? `; the main service's top rivals had a median ${theirs} of their newest 10 in that time` : ''}.`, { where: ['reviews', 'rivals'] });
  }

  return rows;
}

const readJson = (file) => {
  if (!existsSync(file)) return null;
  try {
    return decode(JSON.parse(readFileSync(file, 'utf8')));
  } catch (error) {
    console.error(`gbp-checks: ${file} is not valid JSON (${error.message}): its checks are unchecked`);
    return null;
  }
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || !args.includes('--dir')) {
    console.log(HELP);
    process.exit(args.includes('--help') ? 0 : 2);
  }
  const dir = resolve(args[args.indexOf('--dir') + 1]);
  const data = (name) => readJson(join(dir, 'data', name));
  if (args.includes('--open')) {
    const written = data('checks.json');
    if (!written) {
      console.error(`gbp-checks: no data/checks.json in ${dir}: run the checks first`);
      process.exit(2);
    }
    const files = new Set((written.rows ?? []).filter((row) => row.judge).flatMap((row) => (row.cites ?? []).map((path) => path.split('.')[0])));
    console.log(openRows(written, Object.fromEntries([...files].map((file) => [file, data(`${file}.json`)])), JSON.parse(readFileSync(join(here, '../references/catalogue.json'), 'utf8'))));
    process.exit(0);
  }
  if (args.includes('--trade')) {
    const rivals = data('rivals.json');
    if (!rivals) {
      console.error(`gbp-checks: no data/rivals.json in ${dir}`);
      process.exit(2);
    }
    const { dropped, shared, counts, judged, searches } = byTrade(rivals, data('profile.json'), data('services.json'));
    const tally = (service) => (counts[service] ? `${counts[service].matched} of ${counts[service].read} rows share a category` : 'no categories read');
    const rowsOf = (service) => dropped.find((entry) => entry.service === service)?.categories;
    for (const search of searches) {
      const { service } = search;
      if (search.by === 'unread') console.log(`kept "${service}": no categories read to compare, kept`);
      else if (search.by === 'count' && search.kept) console.log(`kept "${service}": ${tally(service)}: ${shared[service].slice(0, 4).join(', ')}${shared[service].length > 4 ? ` and ${shared[service].length - 4} more` : ''}`);
      else if (search.kept) {
        const entry = judged.find((item) => item.service === service);
        console.log(`kept "${service}" on the rivals step's call: ${tally(service)}${entry?.why ? `; ${entry.why}` : ''}${entry?.missing.length ? `; its rivals hold, the profile lacks: ${entry.missing.map((item) => `${item.category} ${item.held}`).join(', ')}` : ''}`);
      } else if (search.by === 'flag') console.log(`flag "${service}": ${tally(service)}: decide${rowsOf(service) ? `; its rows are ${rowsOf(service).join(', ')}` : ''}`);
      else console.log(`another trade "${service}", the rivals step's call: ${tally(service)}${rowsOf(service) ? `; its rows are ${rowsOf(service).join(', ')}` : ''}`);
    }
    for (const entry of dropped.filter((item) => !searches.some((search) => search.service === item.service))) console.log(`left out "${entry.service}" by the rivals step: ${entry.reason}`);
    process.exit(0);
  }
  const input = { site: data('site.json'), profile: data('profile.json'), listings: data('listings.json'), rivals: data('rivals.json'), reviews: data('reviews.json'), photos: data('photos.json'), services: data('services.json') };
  input.catalogue = JSON.parse(readFileSync(join(here, '../references/catalogue.json'), 'utf8'));
  if (!args.includes('--no-fetch') && input.profile?.place) {
    const load = async (url) => {
      if (!url) return null;
      const res = await get(url, { timeout: 20_000, maxBytes: 8 * 1024 * 1024 });
      return { ok: res.ok, status: res.status, servedAt: res.url ?? url, ...(res.ok ? {} : { error: res.error }) };
    };
    input.links = { website: await load(input.profile.place.website), booking: await load(input.profile.place.booking ?? input.profile.panel?.appointment_links?.[0]?.url) };
  }
  const rows = checks(input);
  const business = input.profile?.place?.name ?? input.site?.summary?.names?.[0] ?? null;
  const { dropped, judged } = byTrade(input.rivals, input.profile, input.services);
  writeFileSync(join(dir, 'data', 'checks.json'), `${JSON.stringify({ checked_at: new Date().toISOString(), business, rows, ...(dropped.length ? { dropped } : {}) }, null, 1)}\n`);
  for (const entry of dropped) console.log(`gbp-checks: search "${entry.service}" left out: ${entry.reason}`);
  for (const entry of judged) console.log(`gbp-checks: search "${entry.service}" kept on the rivals step's call (${entry.matched} rows share a category)${entry.missing.length ? `; its rivals hold, the profile lacks: ${entry.missing.map((item) => `${item.category} ${item.held}`).join(', ')}` : ''}`);
  for (const row of rows.filter((entry) => entry.state !== 'pass' || entry.judge)) console.log(`gbp-checks: ${row.state.toUpperCase()} ${row.id}${row.part ? `/${row.part}` : ''}${row.judge ? ' (to judge)' : ''}: ${row.saw || row.why}`);
  const tally = Object.fromEntries(STATES.map((state) => [state, rows.filter((row) => row.state === state).length]));
  console.log(`gbp-checks: ${rows.length} rows: ${STATES.map((state) => `${tally[state]} ${state}`).join(', ')}; ${rows.filter((row) => row.judge).length} to judge -> ${join(dir, 'data', 'checks.json')}`);
}
