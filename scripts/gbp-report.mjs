#!/usr/bin/env node
/**
 * The profile audit's report (commands/audit-gbp.md, its report step): gbp-audit/<business>/report.html for the business's
 * owner, the issues only, most urgent first, each a card with Google's page as a customer saw it and, where the fix is
 * words typed into Google, those words ready to copy; and the chat's summary and numbered menu, whose --show checked
 * prints what passed and what couldn't be checked. The page is one file (fonts and pictures inlined), opens from disk,
 * works on a phone and prints. Everything in them comes from the run's own files: data/checks.json,
 * data/fixes.json, data/shots.json and shots/, the profile step's data, the catalogue and
 * references/gbp/google-steps.md, and data/rivals.json for the hero's scorecard. Node's own modules only. `--help` gives the rules.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { byTrade, cardKey, decode, ownsCard, REVIEW_FIX, SHARED_CARDS, sharedCard, siteOnly, STATES, topRivals } from './gbp-checks.mjs';

export const HELP = `usage: node scripts/gbp-report.mjs --dir <audit folder> [--show fixes|paste|steps|checked | --new-run]
--new-run, at a run's start: an earlier run's report.html and setup.html kept as report-<its date>.html and
setup-<its date>.html (-2, -3 on a second that day), and its data/, shots/ and .handoff/ cleared; prints what it kept.
Writes <dir>/report.html (the issues only) from data/checks.json, data/fixes.json and data/shots.json, and prints
the chat's summary and menu: the headline, the issues, the site notes, the report's path and the menu. Notes on how
the run went (a read as a manager, a search left out, a row the run couldn't settle) go to <dir>/.handoff/notes.md
instead, written afresh each run, never to the chat. With --show, prints that part as plain text for the chat instead, and writes nothing:
--show checked is what passed, what couldn't be checked, a shared card's rows and the site notes, which no page holds.
It refuses (exit 1) while a row still carries "judge" or a state other than pass, fail, warn or unchecked, a fix names
a check that passed, a step Google's steps lack or a picture shots.json lacks, a fix names a row whose fix is on the
website alone (every reviews-ask-allowed row, and a row with "site_only": true: a card is a change made in the Google
profile; the chat lists those as site notes), the reviews or the services list come as more than one card
(review-count, rating-threshold and reviews-recent share the one, review-count's: REVIEWS_CARD; the services list's
services and main parts the one, services': SERVICES_CARD), a fail or warning otherwise has no fix (nothing found is ever dropped), a fix
whose fix is words typed into Google has neither "paste" nor "no_paste", a fix's risk is missing, unknown or below
its kind's level (RISK, references/gbp/wording.md's risk table), a ready text breaks Google's limits, or a
note, or a passed or unchecked row's saw or why, talks about the run (a service that didn't answer, a picture taken
later): they describe the business; a picture's note never says the site links to or embeds the listing shown; a row unchecked for the run's own reason carries "gap": true, and only
.handoff/notes.md says why. report.html's hero: the title, the scorecard against the top 5 unpaid rivals of each search (where the
business shows in each, up to 5 searches, and rivals.json's medians beside its own figures; a search of another trade,
by the profile step's call in services.json, else gbp-checks' count (byTrade, --help there), is left out like
rivals.json's "dropped", and only .handoff/notes.md names it) and
the maps-panel picture with each issue's
row outlined from its "region" and "rows" (shots.md); any part with no data is left out.
fixes.json: { "fixes": [{ "id", "part", "title", "saw", "why", "risk": { "level", "text" }, "how", "source": { "title",
"url", "strength" }, "steps": ["merge", ...], "shots": ["hours", ...], "paste": [...], "no_paste": "why none" }] }: saw
and why a sentence each, how one line or numbered steps a line each. risk's level is none, low or medium, never below
its kind's; text is one sentence, what the change could make worse, and none has none (the card says "None"). A fix covers every row with its id and part. A paste entry is
{ "label", "text", "limit", "note", "quote" } (one block with a copy button), { "label", "items": [{ "text", "detail",
"note" }] } (a copy button each: categories, services), or { "label", "hours": [{ "day", "opens", "closes" } or
{ "day", "closed": true }] } (hours as the editor asks for them). The order: the claim first where it fails, then
fails, then warnings, each in the order fixes.json gives. A fail is "Fix first", a warning "Worth fixing". The reviews card
(review-count) is all three reviews rows', its state the worst of them, and gets the business's own
review link, built from profile.json's place.place_id, as its first ready-to-copy entry; with no Place ID, no link,
and the card says where in the Business Profile to copy it. The services card (profile-services-attributes, part
services) is both services-list rows', a bad name and a main service missing, its state the worse. shots.json: { "taken_at", "viewer", "shots": [{ "name",
"file", "where", "url", "note" }] }: a card shows the pictures its fix names, else those its check is shown by.`;

const here = dirname(fileURLToPath(import.meta.url));
const ASSETS = join(here, '../references/gbp/report');
/** A card is Fix first or Worth fixing: telling the owner to do it says it's worth doing. */
export const RANK = { fail: 0, warn: 1 };
export const LABEL = { fail: 'Fix first', warn: 'Worth fixing', pass: 'Fine', unchecked: "Couldn't check" };
/** What the audit leaves alone, and why: shown so nothing is silently skipped. */
export const NOT_CHECKED = [
  ['Questions and answers', 'Google replaced them on Maps with its own AI answers in 2025: there is nothing to fill in.'],
  ['Chat on the profile', 'Google ended its built-in chat in July 2024.'],
  ['Bursts of reviews on one day', 'Left to Google: its own notice or banner about reviews is checked under Reviews.'],
  ['Whether the business may have a profile at all', 'That is between the business and Google.'],
  ['Replies to good reviews', 'The studies disagree on whether they help, so they are never flagged as missing.'],
  ['Keywords in reviews, replies or the description', 'Studies find they do little, and asking customers for keywords breaks Google\'s rules. The description is checked for saying plainly what and where.'],
  ['Geotagged photos, and which photo shows first', 'Tests found neither changes anything.'],
  ['A wider service area to rank in more places', 'Tests show the area doesn\'t move rank; it is listed for customers.'],
  ['"Open 24 hours" to rank higher', 'It gains nothing, and Google says not to; where only the site\'s hours disagree with it, that is a note for the website.'],
  ['A perfect 5.0 rating', 'A mix reads as more trustworthy, and a 4.9 makes the top 3 more often than a 5.0.'],
  ['Reporting fair bad reviews', 'Google does not remove a review because the owner dislikes it; a reply does more.'],
];
/** A fix's risk, lowest first. No high: the report never advises a fix that carries one. */
export const RISK_LEVELS = ['none', 'low', 'medium'];
/**
 * Each kind of fix's risk level, as references/gbp/wording.md's risk table gives it, so a level means the same in every
 * report: what the change could make worse, never a side effect that isn't a loss. [id, part, level]: part undefined
 * is any part of the check; the first match counts. A fix may go higher, never lower. A check whose fix is on the
 * website alone (SITE_ONLY) has none: it is never a card.
 */
export const RISK = [
  ['profile-category', 'primary', 'medium'], ['profile-real', 'name', 'medium'], ['profile-real', 'name-length', 'medium'],
  ['details-match-everywhere', 'name', 'medium'], ['details-match-everywhere', 'address', 'medium'],
  ['service-area-set', 'suburbs', 'none'], ['service-area-set', undefined, 'medium'], ['no-listing-filter', undefined, 'medium'], ['profile-real', 'duplicates', 'medium'],
  ['profile-real', 'moves', 'medium'], ['profile-category', 'secondaries', 'low'], ['profile-category', 'rules', 'low'],
  ['profile-hours', '24-hours', 'medium'], ['profile-description', undefined, 'none'], ['review-count', undefined, 'none'],
  ['reviews-recent', undefined, 'none'], ['rating-threshold', undefined, 'none'], ['negative-reviews-answered', undefined, 'none'],
  ['profile-local-number', undefined, 'none'], ['details-match-everywhere', 'phone', 'none'], ['profile-photos-own', undefined, 'none'],
  ['profile-link-tagged', undefined, 'none'], ['profile-services-attributes', 'main', 'none'], ['profile-services-attributes', undefined, 'none'], ['profile-hours', undefined, 'none'],
  ['details-match-everywhere', 'hours', 'none'], ['profile-opening-date', undefined, 'none'], ['profile-links-own', undefined, 'none'],
  ['profile-claimed', undefined, 'none'], ['reviews-clean', undefined, 'none'], ['socials-match', undefined, 'none'],
];
/** The level a fix's kind takes, or null for a kind the table lacks. */
export const riskOf = (fix) => RISK.find(([id, part]) => fix.id === id && (part === undefined || (fix.part ?? null) === part))?.[2] ?? null;
/** The card's risk line: "None", or the level and its sentence. */
export const riskText = (risk) => (risk?.level === 'none' ? 'None' : `${risk.level[0].toUpperCase()}${risk.level.slice(1)}. ${clean(risk.text)}`);

/**
 * The fixes that are words the owner types into Google: each carries the words ready to paste ("paste"), or says why
 * the data can't give them ("no_paste"). [id, part]: part undefined is any part of the check.
 */
export const TYPED = [
  ['profile-description'], ['profile-category', 'primary'], ['profile-category', 'secondaries'],
  ['profile-services-attributes', 'services'], ['profile-hours', 'regular'], ['profile-hours', '24-hours'],
  ['profile-hours', 'holiday'], ['details-match-everywhere', 'hours'], ['negative-reviews-answered', 'unanswered'],
  ['negative-reviews-answered', 'replies'], ['service-area-set'],
];
/** The business's own review link, on the reviews card (REVIEW_FIX): Google's review box for its Place ID (ChIJ...). */
export { REVIEW_FIX };
export const PLACE_ID = /^ChIJ[\w-]{10,}$/;
export const REVIEW_LINK_LABEL = 'Your review link';
/** Where the owner copies the link when the read found no Place ID: Google's "Get more reviews" (answer/16816815). */
export const REVIEW_LINK_WHERE = 'Your review link is in your Business Profile: on a computer, search "my business" on Google, choose Read reviews, then Get more reviews, and copy the link it gives.';
/** The link that opens the box to write a review of the business, or null where there is no Place ID. */
export const reviewLink = (placeId) => (PLACE_ID.test(String(placeId ?? '').trim()) ? `https://search.google.com/local/writereview?placeid=${String(placeId).trim()}` : null);
const isReviewLink = (entry) => entry?.kind === 'review-link';
/**
 * The fixes with the review link on the reviews card: its first ready-to-copy entry, from the profile's Place ID. With
 * none, no link, never a made-up one: the card says where in the Business Profile to copy it (its no_paste).
 */
export function withReviewLink(fixes = [], profile = null) {
  const url = reviewLink(profile?.place?.place_id);
  return fixes.map((fix) => {
    if (fix.id !== REVIEW_FIX) return fix;
    const paste = (Array.isArray(fix.paste) ? fix.paste : []).filter((entry) => !isReviewLink(entry) && !(url && clean(entry?.text) === url));
    if (url) {
      const rest = { ...fix };
      delete rest.no_paste;
      return { ...rest, paste: [{ kind: 'review-link', label: REVIEW_LINK_LABEL, text: url, note: 'Send it to each customer by text and by email: it opens the box to write a review of your business.' }, ...paste] };
    }
    return { ...fix, paste, ...(paste.length || clean(fix.no_paste) ? {} : { no_paste: REVIEW_LINK_WHERE }) };
  });
}

/** Google's limit on a description, and what its rules ban in one. */
export const DESCRIPTION_MOST = 750;
/**
 * The pictures the profile step takes (references/gbp/shots.md), by name, and the checks each shows (`id` any part,
 * `id/part` that part). A card shows the pictures its fix names, else up to 2 of these, in shots.json's order.
 */
export const SHOT_FOR = [
  [/^maps-details$/, ['details-match-everywhere', 'profile-local-number', 'profile-links-own', 'profile-link-tagged']],
  [/^hours$/, ['profile-hours', 'details-match-everywhere/hours', 'profile-opening-date']],
  [/^street-view$/, ['profile-real/name']],
  [/^photos$/, ['profile-photos-own']],
  [/^results-/, ['profile-category', 'rating-threshold', 'review-count', 'reviews-recent']],
  [/^reviews$/, ['rating-threshold', 'review-count', 'reviews-recent', 'reviews-clean']],
  [/^complaint-/, ['negative-reviews-answered']],
  [/^description$/, ['profile-description']],
  [/^services$/, ['profile-services-attributes']],
  [/^listing-/, ['profile-real/duplicates', 'profile-real/moves', 'no-listing-filter']],
];
/** The hero's picture, the Maps panel with each issue's row marked; never a card's own pick (SHOT_FOR names it for no check). */
export const HERO = 'maps-panel';
/**
 * The drafts the menu can still offer, for a fix that came without its words. `rows`: the rows (id, and part where it
 * matters) whose issue brings the offer; `words`: what a fix's "Ask me to draft ..." names for it.
 */
const OFFERS = [
  { key: 'review-replies', label: 'Draft a reply to each unanswered bad review', rows: [['negative-reviews-answered', 'unanswered']], states: ['fail'], words: /\brepl(y|ies)\b|\breviews?\b|complaints?/i },
  { key: 'service-area', label: 'Write your 20 service-area suburbs, nearest first', rows: [['service-area-set']], words: /service.?areas?|suburbs?/i },
  { key: 'description', label: 'Write a description for the profile', rows: [['profile-description']], words: /description/i },
  { key: 'categories', label: 'List the categories to set', rows: [['profile-category']], words: /categor/i },
  { key: 'merges', label: 'Draft the merge, removal and ownership requests', rows: [['profile-real', 'duplicates'], ['profile-real', 'moves']], states: ['fail'], words: /merge|remov|ownership|request|message|Google.s support/i },
];
const ISSUE = ['fail', 'warn'];
const offerHas = (offer, entry) => offer.rows.some(([id, part]) => entry.id === id && (part === undefined || entry.part === part));
/** What a fix asks to have drafted: the words after each "Ask me to draft". */
export const asksOf = (fix) => [...[fix.title, fix.saw, fix.why, fix.how].join('\n').matchAll(/\bAsk me to draft ([^.\n]*)/gi)].map((match) => clean(match[1]));
/** The offer a fix's ask points to: by its words, else, where it names nothing ("draft it"), by the fix's own check. */
const offerFor = (fix, ask) => OFFERS.find((offer) => offer.words.test(ask)) ?? (/^((it|them|this|that|these|those|one)\b.{0,20})?$/i.test(ask) ? OFFERS.find((offer) => offerHas(offer, fix)) : null) ?? null;

const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safeUrl = (url) => (/^https?:\/\//i.test(String(url ?? '')) ? String(url) : null);
const key = (row) => `${row.id}/${row.part ?? ''}`;
const partName = (part) => (part ? `${part[0].toUpperCase()}${part.slice(1).replace(/-/g, ' ')}` : '');
const longDate = (value) => {
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? String(value ?? '') : at.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};
/** Is this fix's check and part in a [id, part] list? */
const listed = (list, fix) => list.some(([id, part]) => fix.id === id && (part === undefined || (fix.part ?? null) === part));

/** google-steps.md: { key: { title, page: [{ title, url }], read, steps: [...] } }. */
export function parseSteps(text) {
  const out = {};
  for (const block of String(text ?? '').split(/^## /m).slice(1)) {
    const [head, ...rest] = block.split('\n');
    const match = /^([a-z][a-z-]*): (.+)$/.exec(head.trim());
    if (!match) continue;
    const body = rest.join('\n');
    const first = body.trim().split(/\n\s*\n/)[0];
    const pageLine = first.startsWith("Google's page:") ? first : '';
    const steps = [];
    for (const line of body.split('\n')) {
      if (/^\d+\.\s/.test(line)) steps.push(line.replace(/^\d+\.\s+/, ''));
      else if (/^\s{2,}\S/.test(line) && steps.length) steps[steps.length - 1] += ` ${line.trim()}`;
    }
    out[match[1]] = {
      title: match[2].trim(),
      pages: [...pageLine.matchAll(/\[([^\]]+)\]\((https?:[^)]+)\)/g)].map((link) => ({ title: link[1], url: link[2] })),
      read: /\(read ([^)]+)\)/.exec(pageLine.replace(/\s+/g, ' '))?.[1] ?? null,
      steps,
    };
  }
  return out;
}

/**
 * A note that talks about the run, not the business: a service that didn't answer, a gap, a picture taken another day.
 * Those go in the agent's hand-back; the report only ever describes the business and what is on Google.
 */
export const RUN_TALK = /\b(?:OpenStreetMap|the (?:read|run|audit)\b|timed out|unreachable|(?:did not|didn't|could not|couldn't|would not|wouldn't) (?:be )?(?:answer|load|fill|reach|read|take|open)|(?:taken|read) (?:a day|\d+ days?|later|earlier)\b|a day (?:after|before)\b|the (?:profile|rivals) step|\bno [\w-]+\.json\b|\b(?:was|were)(?:n't| not) (?:read|fetched|looked at))/i;

/**
 * A picture's caption that says the business's site links to or embeds the listing shown: the audit raises a
 * duplicate, never how it was found, so a caption never says it.
 */
export const SITE_LINK = /\b(?:web)?site\b[^.]{0,40}?\b(?:links?|linked|points?|pointed)\s+(?:to|at|here)\b|\b(?:web)?site\b[^.]{0,40}?\bembed(?:s|ded)?\b/i;

/** The text the report and the chat's list of what passed show that an agent or a script wrote: notes, and the
 * passed and unchecked rows' words. */
export function notesOf(fixes = [], shots = null, rows = []) {
  const out = [];
  for (const row of rows.filter((entry) => (entry.state === 'pass' || entry.state === 'unchecked') && !entry.gap)) for (const field of ['saw', 'why']) out.push([`${key(row)} in data/checks.json, its ${field}`, row[field]]);
  for (const fix of fixes) {
    for (const entry of Array.isArray(fix.paste) ? fix.paste : []) {
      out.push([`fix "${clean(fix.title)}", paste "${clean(entry?.label)}"`, entry?.note]);
      for (const item of Array.isArray(entry?.items) ? entry.items : []) out.push([`fix "${clean(fix.title)}", item "${clean(item?.text)}"`, item?.note]);
    }
  }
  for (const shot of shots?.shots ?? []) out.push([`picture "${shot.name}" in data/shots.json`, shot.note]);
  return out.filter(([, note]) => clean(note));
}

/** What is wrong with a fix's ready texts: their shape, and Google's rules for a description. */
export function pasteProblems(fix) {
  const out = [];
  const where = `fix for ${key(fix)}`;
  const paste = fix.paste ?? [];
  if (!Array.isArray(paste)) return [`${where}: paste is a list of entries`];
  for (const [at, entry] of paste.entries()) {
    const name = `${where}, paste ${at + 1}`;
    const kinds = ['text', 'items', 'hours'].filter((field) => entry?.[field] !== undefined && entry?.[field] !== null);
    if (!clean(entry?.label)) out.push(`${name} has no label`);
    if (kinds.length !== 1) {
      out.push(`${name} needs one of text, items or hours`);
      continue;
    }
    if (kinds[0] === 'text') {
      const text = String(entry.text).trim();
      if (!text) out.push(`${name} has an empty text`);
      if (entry.limit && text.length > entry.limit) out.push(`${name} is ${text.length} characters, over its limit of ${entry.limit}`);
      if (fix.id === 'profile-description') {
        if (text.length > DESCRIPTION_MOST) out.push(`${name}: a description is ${DESCRIPTION_MOST} characters at most, and this is ${text.length}`);
        if (/https?:\/\/|www\.|\b[\w-]+\.(com|au|net|org|io|co)\b/i.test(text)) out.push(`${name}: Google's rules ban links in a description`);
        if (/[$€£]\s?\d|\b\d+\s?(dollars|per cent|%)\s+off\b/i.test(text)) out.push(`${name}: Google's rules ban prices and offers in a description`);
      }
    }
    if (kinds[0] === 'items' && (!Array.isArray(entry.items) || !entry.items.length || entry.items.some((item) => !clean(item?.text)))) out.push(`${name}: items is a list, each with its text`);
    if (kinds[0] === 'hours' && (!Array.isArray(entry.hours) || !entry.hours.length || entry.hours.some((day) => !clean(day?.day) || !(day.closed || clean(day.text) || (clean(day.opens) && clean(day.closes)))))) out.push(`${name}: hours is a list of days, each with opens and closes, closed, or its text ("Open 24 hours")`);
  }
  return out;
}

/** A fix's risk: a known level, no lower than its kind's, with one sentence unless it is none. */
export function riskProblems(fix) {
  const risk = fix.risk;
  const name = `fix "${clean(fix.title)}"`;
  if (!RISK_LEVELS.includes(risk?.level)) return [`${name} has no risk: give "risk": { "level": "none", "low" or "medium", "text" } by wording.md's risk table`];
  const out = [];
  const floor = riskOf(fix);
  if (floor && RISK_LEVELS.indexOf(risk.level) < RISK_LEVELS.indexOf(floor)) out.push(`${name} has risk ${risk.level}, below ${floor}, wording.md's level for its kind: never lower`);
  if (risk.level !== 'none' && !clean(risk.text)) out.push(`${name} has a ${risk.level} risk with no text: say in one sentence what the change could make worse`);
  if (risk.level === 'none' && clean(risk.text)) out.push(`${name} has risk none, which says "None" and nothing more: take out its text, or raise the level and say why`);
  return out;
}

/** A row that gets a card: a fail or warning whose fix is made in the Google profile, not on the website alone. */
const isCard = (row) => row.state in RANK && !siteOnly(row);
/** The rows a fix's card covers: its own, or for a shared card's own fix (the reviews, the services) each of its rows with a card. */
const coveredBy = (fix, rows) => {
  const card = sharedCard(fix);
  return rows.filter((row) => isCard(row) && (card && ownsCard(fix, card) ? sharedCard(row) === card : key(row) === key(fix)));
};
/** A fail or warning whose fix is on the website alone: no card, a site note in the chat. */
const isSiteNote = (row) => row.state in RANK && siteOnly(row);

/** Problems that stop the report: rows to judge, fixes that don't tie to a row, rows with no fix, missing words. */
export function problems(rows, fixes, steps, shots = null) {
  const out = [];
  for (const row of rows.filter((entry) => entry.judge)) out.push(`${key(row)} still has "judge": decide it, set its state and saw, and remove judge`);
  for (const row of rows.filter((entry) => !STATES.includes(entry.state))) out.push(`${key(row)} is "${row.state}", which is no state: pass, fail, warn or unchecked`);
  const open = rows.filter(isCard);
  const names = new Set((shots?.shots ?? []).map((shot) => shot.name));
  for (const fix of fixes) {
    if (siteOnly(fix) || rows.some((row) => key(row) === key(fix) && isSiteNote(row))) out.push(`fix "${clean(fix.title)}" names ${key(fix)}, whose fix is on the website, not in the Google profile: a card is a change made in the profile, so take it out of fixes.json and give it in your hand-back as a site note`);
    else if (sharedCard(fix) && !ownsCard(fix, sharedCard(fix))) out.push(`fix "${clean(fix.title)}" names ${key(fix)}: the ${sharedCard(fix).name} share one card, ${cardKey(sharedCard(fix))}, its saw each finding, so fold it in there`);
    else if (sharedCard(fix) && fixes.filter((other) => ownsCard(other, sharedCard(fix))).length > 1) out.push(`fix "${clean(fix.title)}" is a second ${sharedCard(fix).name} card: the ${sharedCard(fix).name} share one, its saw each finding`);
    else if (!coveredBy(fix, rows).length) out.push(`fix "${clean(fix.title)}" names ${key(fix)}, which has no fail or warning`);
    for (const step of fix.steps ?? []) if (!steps[step]) out.push(`fix "${clean(fix.title)}" names step "${step}", which google-steps.md lacks`);
    for (const field of ['title', 'saw', 'why', 'how']) if (!clean(fix[field])) out.push(`fix for ${key(fix)} has no ${field}`);
    out.push(...riskProblems(fix));
    for (const name of fix.shots ?? []) if (!names.has(name)) out.push(`fix "${clean(fix.title)}" shows picture "${name}", which data/shots.json lacks`);
    out.push(...pasteProblems(fix));
    const hasPaste = (fix.paste ?? []).length > 0;
    if (listed(TYPED, fix) && coveredBy(fix, rows).length && !hasPaste && !clean(fix.no_paste)) out.push(`fix "${clean(fix.title)}" is words to type into Google: give them in "paste", or say in "no_paste" why the data can't`);
    if (hasPaste && asksOf(fix).length) out.push(`fix "${clean(fix.title)}" has its words in "paste": take out "Ask me to draft"`);
  }
  for (const row of open) if (!fixes.some((fix) => coveredBy(fix, rows).includes(row))) out.push(`${key(row)} is ${row.state} but no fix covers it${sharedCard(row) ? ` (the ${sharedCard(row).name} card, ${cardKey(sharedCard(row))}, covers each ${sharedCard(row).name} row)` : ''}`);
  for (const shot of shots?.shots ?? []) if (SITE_LINK.test(clean(shot.note))) out.push(`picture "${shot.name}" in data/shots.json: "${clean(shot.note)}" says the site links to or embeds the listing; the audit never raises that: take it out of the note`);
  for (const [where, note] of notesOf(fixes, shots, rows)) if (RUN_TALK.test(note)) out.push(`${where}: "${clean(note)}" is about the run, not the business: say it about the business and Google, or take it out (a row unchecked for the run's own reason: "gap": true) and say it in the hand-back`);
  for (const fix of fixes) for (const ask of asksOf(fix)) if (!offerFor(fix, ask)) out.push(`fix "${clean(fix.title)}" says "Ask me to draft ${ask}", which no draft on the menu is: the menu drafts replies to bad reviews, the service area, a description, categories or merge or removal requests`);
  return [...new Set(out)];
}

/** The fixes in the report's order, each with its state (the worst of its rows) and number. */
export function ordered(rows, fixes) {
  const stateOf = (fix) => coveredBy(fix, rows).map((row) => row.state).sort((a, b) => RANK[a] - RANK[b])[0];
  const claim = (fix) => fix.id === 'profile-claimed' && stateOf(fix) === 'fail';
  return fixes
    .map((fix, at) => ({ ...fix, state: stateOf(fix), at }))
    .filter((fix) => fix.state)
    .sort((a, b) => (claim(b) - claim(a)) || RANK[a.state] - RANK[b.state] || a.at - b.at)
    .map((fix, index) => ({ ...fix, n: index + 1 }));
}

/** The drafts the menu offers: for an issue whose fix came without its words, or a fix that asks for one. */
export function offers(rows, fixes = []) {
  const asked = new Set(fixes.flatMap((fix) => asksOf(fix).map((ask) => offerFor(fix, ask)?.key)).filter(Boolean));
  return OFFERS.map((offer) => {
    const hit = rows.filter((row) => (offer.states ?? ISSUE).includes(row.state) && !siteOnly(row) && offerHas(offer, row));
    const ready = fixes.some((fix) => offerHas(offer, fix) && (fix.paste ?? []).length);
    if ((!hit.length || ready) && !asked.has(offer.key)) return null;
    return { key: offer.key, label: offer.label };
  }).filter(Boolean);
}

/** The pictures a fix's card shows: those it names, else up to 2 whose check it is, in shots.json's order. */
export function shotsFor(fix, shots = []) {
  if (fix.shots?.length) return fix.shots.map((name) => shots.find((shot) => shot.name === name)).filter(Boolean);
  const shows = (shot) => SHOT_FOR.find(([pattern]) => pattern.test(shot.name))?.[1] ?? [];
  return shots.filter((shot) => shows(shot).some((entry) => entry === fix.id || entry === key(fix).replace(/\/$/, ''))).slice(0, 2);
}

const fontFace = (file, family) => (existsSync(join(ASSETS, file)) ? `@font-face{font-family:"${family}";font-style:normal;font-weight:200 900;font-display:block;src:url(data:font/woff2;base64,${readFileSync(join(ASSETS, file)).toString('base64')}) format("woff2")}` : '');
let STYLE = null;
/** The stylesheet, with its two faces inlined, read once. */
export function style() {
  STYLE ??= [fontFace('archivo-latin.woff2', 'Archivo'), fontFace('source-serif-4-latin.woff2', 'Source Serif 4'), readFileSync(join(ASSETS, 'report.css'), 'utf8')].join('\n');
  return STYLE;
}

/** The copy buttons: the clipboard where the browser allows it, else the text selected, to copy by hand. */
const SCRIPT = `document.addEventListener('click', function (event) {
  var button = event.target.closest('.copy');
  if (!button) return;
  var source = document.getElementById(button.getAttribute('data-copy'));
  if (!source) return;
  var text = source.textContent;
  var done = function () { button.textContent = 'Copied'; button.classList.add('is-done'); setTimeout(function () { button.textContent = 'Copy'; button.classList.remove('is-done'); }, 1800); };
  var select = function () { var range = document.createRange(); range.selectNodeContents(source); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range); try { if (document.execCommand('copy')) done(); } catch (e) {} };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, select); else select();
});`;

export const page = (title, body) => `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="robots" content="noindex">\n<title>${escape(title)}</title>\n<style>\n${style()}\n</style>\n</head>\n<body>\n<div class="report-grid">\n${body.join('\n')}\n</div>\n<script>\n${SCRIPT}\n</script>\n</body>\n</html>\n`;
const link = (url, text) => (safeUrl(url) ? `<a href="${escape(url)}" target="_blank" rel="noopener">${escape(text)}</a>` : escape(text));
const counts = (list) => Object.fromEntries(Object.keys(RANK).map((state) => [state, list.filter((fix) => fix.state === state).length]));
/** "1 to fix first, 2 worth fixing", the states with none left out. */
const tallyText = (n) => [n.fail && `${n.fail} to fix first`, n.warn && `${n.warn} worth fixing`].filter(Boolean).join(', ');
const host = (url) => String(url ?? '').replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/$/, '');

/** How to fix it: numbered lines become lettered steps, anything else a line. */
function howHtml(how) {
  const lines = String(how ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
  const numbered = lines.filter((line) => /^\d+[.)]\s/.test(line));
  if (numbered.length < 2) return `<p><strong class="card__label">The fix:</strong> ${escape(clean(how))}</p>`;
  const before = lines.slice(0, lines.indexOf(numbered[0])).join(' ');
  const after = lines.slice(lines.indexOf(numbered.at(-1)) + 1).join(' ');
  return `<p><strong class="card__label">The fix:</strong>${before ? ` ${escape(before)}` : ''}</p><ol class="steps">${numbered.map((line) => `<li>${escape(line.replace(/^\d+[.)]\s+/, ''))}</li>`).join('')}</ol>${after ? `<p>${escape(after)}</p>` : ''}`;
}

/** Said wherever the read was made signed in as one of the profile's managers: the owner's view is not a customer's. */
export const MANAGER_NOTE = "Read in a Chrome signed in as one of the profile's managers: Google shows its managers more than a customer sees, so a customer's view may differ a little.";

/** A picture in its browser frame, captioned with where it was taken. No date: the report gives one, the read's. */
export function frameHtml(shot, { caption = true } = {}) {
  if (!shot?.data) return '';
  const where = clean(shot.where) || 'Google Maps';
  const bar = host(shot.url) || (/search/i.test(where) ? 'google.com/search' : 'google.com/maps');
  return `<figure class="frame"><div class="frame__box"><div class="frame__bar"><i></i><i></i><i></i><span>${escape(bar)}</span></div><img src="${shot.data}" alt="${escape(clean(shot.shows) || `${where}, as a customer sees it`)}"></div>${caption ? `<figcaption><b>${escape(where)}</b>${clean(shot.note) ? `. ${escape(clean(shot.note))}` : ''}</figcaption>` : ''}</figure>`;
}

let ids = 0;
/** Starts the copy buttons' ids again, for a new page. */
export const resetIds = () => {
  ids = 0;
};
/** One ready text: its label, the words, and a copy button for each part a person pastes. */
export function pasteHtml(entry, fix = {}) {
  const id = () => `paste-${++ids}`;
  const copy = (target) => `<button type="button" class="copy" data-copy="${target}">Copy</button>`;
  const note = clean(entry.note) ? `<p class="paste__note">${escape(clean(entry.note))}</p>` : '';
  if (entry.items) {
    const rowsHtml = entry.items.map((item) => {
      const textId = id();
      const detailId = clean(item.detail) ? id() : null;
      return `<li><span class="item" id="${textId}">${escape(clean(item.text))}</span>${copy(textId)}${detailId ? `<span class="detail" id="${detailId}">${escape(clean(item.detail))}</span>${copy(detailId)}` : ''}${clean(item.note) ? `<span class="note">${escape(clean(item.note))}</span>` : ''}</li>`;
    }).join('');
    return `<div class="paste"><div class="paste__head"><p class="label">${escape(clean(entry.label))}</p></div><ul class="paste__items">${rowsHtml}</ul>${note}</div>`;
  }
  if (entry.hours) {
    const rowsHtml = entry.hours.map((day) => `<tr><th>${escape(clean(day.day))}</th><td>${escape(day.closed ? 'Closed' : clean(day.text) || `${clean(day.opens)} to ${clean(day.closes)}`)}</td></tr>`).join('');
    return `<div class="paste"><div class="paste__head"><p class="label">${escape(clean(entry.label))}</p></div><table>${rowsHtml}</table>${note}</div>`;
  }
  const textId = id();
  const text = String(entry.text ?? '').trim();
  const limit = entry.limit ?? (fix.id === 'profile-description' ? DESCRIPTION_MOST : null);
  const count = limit ? `<span class="paste__count">${text.length} of ${limit} characters</span>` : '';
  return `<div class="paste"><div class="paste__head"><p class="label">${escape(clean(entry.label))}</p>${count}${copy(textId)}</div>${clean(entry.quote) ? `<p class="paste__quote">${escape(clean(entry.quote))}</p>` : ''}<p class="paste__text" id="${textId}">${escape(text)}</p>${note}</div>`;
}

/** A card's title, its badge glued to the last word so it never takes a line of its own. */
function titleHtml(fix) {
  const words = clean(fix.title).split(' ');
  const last = words.pop();
  return `<h3 class="card__title">${words.length ? `${escape(words.join(' '))} ` : ''}<span class="card__end">${escape(last)} <span class="tag tone-${escape(fix.state)}">${escape(LABEL[fix.state])}</span></span></h3>`;
}

/**
 * One issue: the title, then Google's page floated right with the text wrapping on its left (under the text on a
 * phone), then the words to paste across the card, then the sources.
 */
function cardHtml(fix, steps, shots) {
  const sources = [];
  const source = fix.source ?? {};
  if (source.title || source.url) sources.push(`<strong>Source.</strong> ${link(source.url, clean(source.title) || source.url)}${source.strength ? ` (${escape(clean(source.strength))})` : ''}`);
  const named = (fix.steps ?? []).filter((step) => steps[step]);
  if (named.length) sources.push(`<strong>Google's steps.</strong> ${named.map((step) => link(steps[step].pages[0]?.url, steps[step].title)).join(', ')}`);
  const pictures = shotsFor(fix, shots).map((shot) => frameHtml(shot)).filter(Boolean);
  const paste = (fix.paste ?? []).map((entry) => pasteHtml(entry, fix));
  let words = paste.length ? ((fix.paste ?? []).every(isReviewLink) ? 'Ready to copy' : 'Ready to paste') : null;
  if (!paste.length && clean(fix.no_paste)) {
    words = fix.id === REVIEW_FIX ? REVIEW_LINK_LABEL : 'What to enter';
    paste.push(`<div class="paste"><p class="paste__none">${escape(clean(fix.no_paste))}</p></div>`);
  }
  return [
    `<li class="card${pictures.length ? ' has-shots' : ''}" id="issue-${fix.n}">`,
    titleHtml(fix),
    pictures.length ? `<div class="card__shots"><p class="label">On Google now</p>${pictures.join('')}</div>` : '',
    `<div class="card__words"><p><strong class="card__label">What we saw:</strong> ${escape(clean(fix.saw))}</p>`,
    `<p><strong class="card__label">Why it matters:</strong> ${escape(clean(fix.why))}</p>`,
    RISK_LEVELS.includes(fix.risk?.level) ? `<p><strong class="card__label">Risk:</strong> ${escape(riskText(fix.risk))}</p>` : '',
    `${howHtml(fix.how)}</div>`,
    paste.length ? `<div class="card__paste"><p class="label">${words}</p>${paste.join('')}</div>` : '',
    sources.length ? `<p class="sources">${sources.join(' · ')}</p>` : '',
    '</li>',
  ].filter(Boolean).join('\n');
}

/** The middle figure of a list of numbers, or null for none. */
export function median(values) {
  const list = values.filter((value) => typeof value === 'number' && Number.isFinite(value)).sort((a, b) => a - b);
  if (!list.length) return null;
  const mid = Math.floor(list.length / 2);
  return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2;
}
const spread = (values) => {
  const list = values.filter((value) => typeof value === 'number' && Number.isFinite(value));
  return list.length ? { median: median(list), min: Math.min(...list), max: Math.max(...list), n: list.length } : null;
};
const number = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/**
 * The hero's scorecard: the business against the top 5 unpaid rows of each main search (rivals.json), from the
 * profile's own figures (profile.json). Each figure is the top 5's median; one a search lacks stays null, never made
 * up. A search whose results were another trade (byTrade: the profile step's call in services.json, else the count)
 * is left out, so the heading's count follows; one kept on the profile step's call is a search like any. Null where
 * rivals.json has no rival at all.
 */
export function scorecard(rivals, profile, services = null) {
  const searches = (byTrade(rivals, profile, services).rivals?.services ?? []).map((service) => {
    const top = topRivals(service);
    return {
      service: clean(service.service ?? service.query),
      position: number(service.business_position),
      n: top.length,
      rating: spread(top.map((rival) => rival.rating)),
      count: spread(top.map((rival) => rival.count)),
      categories: spread(top.filter((rival) => Array.isArray(rival.categories)).map((rival) => rival.categories.length)),
    };
  });
  if (!searches.some((search) => search.n)) return null;
  const place = profile?.place ?? {};
  return { searches, me: { rating: number(place.rating), count: number(place.count), categories: Array.isArray(place.categories) ? place.categories.length : null } };
}

/**
 * Where the business ranks in a search, as a band rather than its exact place, since the order shifts with where the
 * searcher stands: 1st to 3rd Top 3, to 10th Top 10, to 20th Low, further down or not in the list at all Very low.
 */
export function rankBand(position) {
  if (position === null || !(position >= 1)) return { tone: 'fail', word: 'Very low' };
  if (position <= 3) return { tone: 'good', word: 'Top 3' };
  if (position <= 10) return { tone: 'warn', word: 'Top 10' };
  return { tone: 'fail', word: position <= 20 ? 'Low' : 'Very low' };
}
const figure = (value, decimals) => (decimals ? value.toFixed(decimals) : String(Math.round(value * 10) / 10));

/**
 * The scorecard as the hero sets it, under a line saying whom it compares: a column a search, headed by the search in
 * quotes as typed, coloured by where the business ranks in it; the first row that rank's band; then a narrow You
 * column of the business's own figures beside the top 5's middle figure for each search.
 */
export function scorecardHtml(card) {
  if (!card) return '';
  const { searches, me } = card;
  const most = Math.max(...searches.map((search) => search.n));
  const sizes = new Set(searches.map((search) => search.n));
  const who = sizes.size === 1 ? (most === 1 ? 'the top business' : `the median of the top ${most} businesses`) : 'the median of the top businesses';
  const queries = searches.length === 1 ? '1 query' : `${searches.length} queries`;
  const cells = [
    '<div class="sc__cell sc__head sc__side" style="--o:0"><span class="sc__kicker">Searched on Maps</span></div>',
    '<div class="sc__cell sc__head sc__mine"><span class="sc__kicker">You</span></div>',
  ];
  searches.forEach((search, at) => {
    const { tone } = rankBand(search.position);
    cells.push(`<div class="sc__cell sc__head sc--${tone}" style="--o:${(at + 1) * 10}"><span class="sc__query">“${escape(search.service)}”</span></div>`);
  });
  let r = 0;
  /** One row: its name, the business's own figure in the You column, and a cell for each search. */
  const row = (label, you, each) => {
    r += 1;
    const youHtml = you ? ` <span class="sc__you">you ${escape(you)}</span>` : '';
    cells.push(`<div class="sc__cell sc__side" style="--o:${r}"><span class="sc__label">${escape(label)}</span></div>`, `<div class="sc__cell sc__mine">${you ? `<span class="sc__val">${escape(you)}</span>` : ''}</div>`);
    searches.forEach((search, at) => cells.push(`<div class="sc__cell" style="--o:${(at + 1) * 10 + r}"><span class="sc__label sc__label--narrow">${escape(label)}${youHtml}</span>${each(search)}</div>`));
  };
  row('Where you rank', '', (search) => {
    const { tone, word } = rankBand(search.position);
    return `<span class="sc__band sc--${tone}">${word}</span>`;
  });
  /** A short pill beside the top 5's figure, short enough to sit on its line; the You column says whose figure leads. */
  const chip = (mine, theirs) => {
    if (mine === null || theirs === null) return '';
    const [tone, word] = mine === theirs ? ['level', 'Level'] : mine > theirs ? ['ahead', 'Ahead'] : ['behind', 'Behind'];
    return `<span class="tag chip--${tone}">${word}</span>`;
  };
  const stat = (field, decimals = 0) => (search) => {
    const value = search[field];
    if (!value) return '';
    const range = `top ${value.n}: ${figure(value.min, decimals)} to ${figure(value.max, decimals)}`;
    return `<span class="sc__line" title="${escape(range)}"><span class="sc__val">${figure(value.median, decimals)}</span>${chip(me[field], value.median)}</span>`;
  };
  const mine = (field, decimals = 0) => (me[field] === null ? '' : figure(me[field], decimals));
  if (searches.some((search) => search.rating)) row('Rating', mine('rating', 1), stat('rating', 1));
  if (searches.some((search) => search.count)) row('Reviews', mine('count'), stat('count'));
  if (searches.some((search) => search.categories)) row('Number of categories', mine('categories'), stat('categories'));
  return `<div class="hero__card"><p class="hero__label">You against ${who} for ${queries}</p><div class="sc${searches.length > 3 ? ' sc--many' : ''}" style="--searches:${searches.length}">${cells.join('')}</div></div>`;
}

/**
 * The panel rows a check's issue sits on, for the hero's markers: `id` any part, `id/part` that part. The profile step
 * records each row's box on the maps-panel picture (shots.md); an issue whose row it lacks gets no marker.
 */
export const ROW_FOR = [
  ['photo', ['profile-photos-own']],
  ['name', ['profile-real/name', 'details-match-everywhere/name']],
  ['rating', ['rating-threshold', 'review-count', 'reviews-recent', 'reviews-clean', 'negative-reviews-answered']],
  ['category', ['profile-category']],
  ['address', ['details-match-everywhere/address', 'service-area-set']],
  ['hours', ['profile-hours', 'details-match-everywhere/hours', 'profile-opening-date']],
  ['website', ['profile-links-own', 'profile-link-tagged']],
  ['phone', ['profile-local-number', 'details-match-everywhere/phone']],
];
export const rowFor = (fix) => ROW_FOR.find(([, list]) => list.some((entry) => entry === fix.id || entry === `${fix.id}/${fix.part ?? ''}`))?.[0] ?? null;

/** The markers on the panel: each issue's row outlined once, its number beside it (inside, where it would overhang). */
export function markers(shot, list) {
  const [x0, y0, x1, y1] = Array.isArray(shot?.region) && shot.region.length === 4 ? shot.region : [];
  const width = x1 - x0;
  const height = y1 - y0;
  if (!(width > 0 && height > 0) || !shot.rows) return [];
  const pct = (value, of) => `${((100 * value) / of).toFixed(2)}%`;
  const out = [];
  const seen = {};
  for (const fix of list) {
    const row = rowFor(fix);
    const box = shot.rows[row];
    if (!Array.isArray(box) || box.length !== 4) continue;
    const [l, t, rr, b] = [box[0] - x0, box[1] - y0, box[2] - x0, box[3] - y0];
    const again = seen[row] ?? 0;
    seen[row] = again + 1;
    if (!again) out.push(`<span class="hero__box" style="left:${pct(l, width)};top:${pct(t, height)};width:${pct(rr - l, width)};height:${pct(b - t, height)}"></span>`);
    const inside = rr + 22 + 16 > width;
    const [x, y] = inside ? [rr - 34 - again * 30, t + 34] : [rr + 22 + again * 30, (t + b) / 2];
    out.push(`<a class="hero__pin" href="#issue-${fix.n}" style="left:${pct(x, width)};top:${pct(y, height)}" aria-label="Issue ${fix.n}">${fix.n}</a>`);
  }
  return out;
}

/** The hero's picture: the Maps panel as a customer sees it, each issue's row outlined and numbered. */
export function heroShot(shot, list) {
  if (!shot?.data) return '';
  const bar = host(shot.url) || 'google.com/maps';
  return `<figure class="frame hero__shot"><div class="frame__box"><div class="frame__bar"><i></i><i></i><i></i><span>${escape(bar)}</span></div><div class="hero__stage"><img src="${shot.data}" alt="${escape(clean(shot.shows) || 'The profile on Google Maps, as a customer sees it')}">${markers(shot, list).join('')}</div></div></figure>`;
}

/** freethedesk's mark, inlined, read once. */
let MARK = null;
const mark = () => (MARK ??= existsSync(join(ASSETS, 'freethedesk.png')) ? imageData(readFileSync(join(ASSETS, 'freethedesk.png'))) : '');
/** The row under the hero, as the companion report's credits: the software's maker, never a person. */
export const bylineHtml = () => `<footer class="credits"><span class="credit">${mark() ? `<img class="credit__mark" src="${mark()}" alt="freethedesk">` : ''}<span class="credit__text"><span class="credit__role">Software by</span><span class="credit__name credit__name--freethedesk">free<span class="wordmark__the">the</span>desk<span class="wordmark__dot">.</span></span></span></span></footer>`;

/** The hero: the title, and on report.html the scorecard under it and the marked Maps panel beside it; the byline under. */
export function coverHtml({ business, site, profileUrl, eyebrow, second, meta, card = '', shot = '', many = false }) {
  const siteLink = site ? `<a class="masthead__host" href="${escape(site)}" target="_blank" rel="noopener">${escape(host(site))}</a>` : '';
  const masthead = `<header class="masthead"><div class="masthead__top"><span class="masthead__eyebrow"><i class="masthead__dot"></i>${escape(eyebrow)}</span>${siteLink}</div><h1>${escape(business)}<span class="masthead__second">${escape(second)}</span></h1><p class="masthead__meta">${meta}${safeUrl(profileUrl) ? ` <a href="${escape(profileUrl)}" target="_blank" rel="noopener">Open the profile on Google Maps</a>.` : ''}</p></header>`;
  const inner = card || shot ? `<div class="cover hero${shot ? ' hero--shot' : ''}${many ? ' hero--many' : ''}"><div class="hero__text">${masthead}${card}</div>${shot}</div>` : `<div class="cover">${masthead}</div>`;
  return `<div class="cover-page">${inner}${bylineHtml()}</div>`;
}

const section = (n, kicker, heading, html, id = `section-${n}`) => `<section class="section" id="${id}"><header class="section__open"><span class="section__num">${String(n).padStart(2, '0')}</span><span class="section__kicker">${escape(kicker)}</span></header><h2>${escape(heading)}</h2>${html}</section>`;

/** report.html: the issues only, most urgent first. What passed is shown in the chat alone. */
export function reportHtml({ business, site = null, profileUrl = null, date, rows, fixes, steps, viewer = null, shots = null, rivals = null, profile = null, services = null }) {
  ids = 0;
  const list = ordered(rows, fixes);
  const shown = shots?.viewer === 'manager' ? [] : (shots?.shots ?? []).filter((shot) => shot.data);
  const who = viewer === 'manager' ? "the profile's manager" : 'any customer';
  const meta = list.length
    ? `What to change on your Business Profile, the most urgent first, as ${who} saw it on <strong>${escape(date)}</strong>.`
    : `Everything that could be checked passed, as ${who} saw it on <strong>${escape(date)}</strong>.`;
  const second = list.length ? `${plural(list.length, 'fix', 'fixes')} for your Google profile` : 'Nothing to fix on your Google profile';
  const card = scorecard(rivals, profile, services);
  const parts = [coverHtml({ business, site, profileUrl, eyebrow: 'Google Business Profile audit', second, meta, card: scorecardHtml(card), many: (card?.searches.length ?? 0) > 3, shot: heroShot(shown.find((shot) => shot.name === HERO), list) })];
  const toc = list.map((fix) => `<li><a href="#issue-${fix.n}"><span class="contents__n">${fix.n}</span><span>${escape(clean(fix.title))}</span></a></li>`).join('');
  parts.push(`<div class="contents-page"><nav class="contents" aria-label="Contents"><h2 class="contents__title">The issues</h2><ol>${toc || '<li>None</li>'}</ol></nav></div>`);
  const notes = [
    "Each card is one issue: what we saw, why it matters, the risk and the fix. Where the fix is words you type into your Business Profile, they are written out from your own site and profile, ready to copy.",
    `Nothing was changed on Google: each fix is yours to make. No one can promise a place in Google's results.${viewer === 'manager' ? ` ${MANAGER_NOTE}` : ''}`,
  ];
  const cards = list.length ? `<ol class="cards">\n${list.map((fix) => cardHtml(fix, steps, shown)).join('\n')}\n</ol>` : '<p>No issues: everything that could be checked passed.</p>';
  const body = section(1, 'The issues', list.length ? 'What to fix, most urgent first' : 'Nothing to fix', `<div class="intro">${notes.map((line) => `<p>${escape(line)}</p>`).join('')}</div>${cards}`);
  parts.push(`<article class="report">${body}</article>`);
  return page(`${business}: Google Business Profile audit`, parts);
}

/** How the run went, not what the owner should do: for .handoff/notes.md, never the chat. */
export function runNotes({ rows, viewer = null, dropped = [] }) {
  const gaps = rows.filter((row) => row.state === 'unchecked' && row.gap);
  return [
    ...(viewer === 'manager' ? [MANAGER_NOTE] : []),
    ...dropped.map((entry) => `"${clean(entry.service)}" left out: ${clean(entry.reason)}.`),
    ...(gaps.length ? [`Not settled by this run, and not said in the report: ${gaps.map((row) => `${key(row).replace(/\/$/, '')} (${clean(row.why)})`).join('; ')}.`] : []),
  ];
}

/** The chat's summary and menu: the headline, the issues, the site notes, the report's path and the menu. */
export function summary({ business, rows, fixes }) {
  const list = ordered(rows, fixes);
  const passed = rows.filter((row) => row.state === 'pass').length;
  const unseen = rows.filter((row) => row.state === 'unchecked').length;
  const texts = (fix) => (fix.paste ?? []).filter((entry) => !isReviewLink(entry)).length;
  const ready = list.filter(texts).length;
  const site = rows.filter(isSiteNote);
  const menu = [
    ...offers(rows, fixes).map((offer) => offer.label),
    ...(ready ? ['Rewrite one of the ready-to-paste texts (say which, and how)'] : []),
    ...(list.some((fix) => (fix.steps ?? []).length) ? ['Show Google\'s steps for your merges, removals and moves'] : []),
    `See everything that passed (${plural(passed, 'check')})${unseen ? `, and the ${unseen} that couldn't be checked` : ''}`,
  ];
  return [
    `${business}'s Google profile: ${list.length ? `${plural(list.length, 'issue')} (${tallyText(counts(list))})` : 'no issues'}. Nothing was changed on Google.`,
    ...list.map((fix) => `- ${clean(fix.title)} [${LABEL[fix.state]}]${texts(fix) ? ' (text ready to paste)' : (fix.paste ?? []).length ? ' (your review link, ready to copy)' : ''}`),
    ...(site.length ? [`For the website, not the Google profile, so not in the report: ${site.map((row) => clean(row.saw) || clean(row.why)).join(' ')}`] : []),
    'The report: report.html in this audit\'s folder (open it in your browser; it prints cleanly).',
    'What next?',
    ...menu.map((line, index) => `${index + 1}. ${line}`),
  ].join('\n');
}

/** A ready text as plain lines, for the chat. */
const pasteText = (entry) => {
  const body = entry.items
    ? entry.items.map((item) => `  - ${clean(item.text)}${clean(item.detail) ? `: ${clean(item.detail)}` : ''}${clean(item.note) ? ` (${clean(item.note)})` : ''}`)
    : entry.hours
      ? entry.hours.map((day) => `  ${clean(day.day)}: ${day.closed ? 'Closed' : clean(day.text) || `${clean(day.opens)} to ${clean(day.closes)}`}`)
      : String(entry.text ?? '').trim().split('\n').map((line) => `  ${line}`);
  return [`${clean(entry.label)}:`, ...(clean(entry.quote) ? [`  (${clean(entry.quote)})`] : []), ...body, ...(clean(entry.note) ? [`  ${clean(entry.note)}`] : [])].join('\n');
};

/** One part as plain text, for the chat. */
export function show(part, { rows, fixes, steps, catalogue = null }) {
  const names = Object.fromEntries((catalogue?.checks ?? []).map((check) => [check.id, check.name]));
  const name = (row) => `${names[row.id] ?? row.id}${row.part ? ` (${partName(row.part).toLowerCase()})` : ''}`;
  if (part === 'fixes') return ordered(rows, fixes).map((fix) => [`${fix.n}. ${clean(fix.title)} [${LABEL[fix.state]}]`, `   ${clean(fix.saw)} ${clean(fix.why)}`, ...(RISK_LEVELS.includes(fix.risk?.level) ? [`   Risk: ${riskText(fix.risk)}`] : []), `   Fix: ${String(fix.how ?? '').trim().split('\n').map((line) => line.trim()).filter(Boolean).join('\n        ')}`, ...(fix.paste ?? []).map((entry) => pasteText(entry).replace(/^/gm, '   ')), `   Source: ${clean(fix.source?.title)}${safeUrl(fix.source?.url) ? ` ${fix.source.url}` : ''}`].join('\n')).join('\n\n') || 'No issues.';
  if (part === 'paste') return ordered(rows, fixes).filter((fix) => (fix.paste ?? []).length).map((fix) => [`${fix.n}. ${clean(fix.title)}`, ...fix.paste.map(pasteText)].join('\n')).join('\n\n') || 'No ready-to-paste texts.';
  if (part === 'steps') return [...new Set(ordered(rows, fixes).flatMap((fix) => fix.steps ?? []))].filter((step) => steps[step]).map((step) => [`${steps[step].title} (${steps[step].pages.map((entry) => entry.url).join(', ')})`, ...steps[step].steps.map((line, index) => `  ${index + 1}. ${line}`)].join('\n')).join('\n\n') || 'No fix needs Google\'s steps.';
  if (part === 'checked') {
    const passed = rows.filter((row) => row.state === 'pass');
    const unseen = rows.filter((row) => row.state === 'unchecked');
    const site = rows.filter(isSiteNote);
    const shared = SHARED_CARDS.map((card) => [card, rows.filter((row) => isCard(row) && sharedCard(row) === card)]).filter(([, list]) => list.length > 1);
    return [`Passed (${passed.length}):`, ...passed.map((row) => `- ${name(row)}: ${clean(row.saw) || clean(row.why)}`), ...(unseen.length ? ['', `Couldn't be checked (${unseen.length}):`, ...unseen.map((row) => `- ${name(row)}: ${clean(row.why) || clean(row.saw)}`)] : []), ...shared.flatMap(([card, list]) => ['', `In the one ${card.name} card (${list.length}):`, ...list.map((row) => `- ${name(row)}: ${clean(row.saw) || clean(row.why)}`)]), ...(site.length ? ['', `For the website, not the Google profile (${site.length}):`, ...site.map((row) => `- ${name(row)}: ${clean(row.saw) || clean(row.why)}`)] : []), '', 'Left out on purpose:', ...NOT_CHECKED.map(([what, why]) => `- ${what}: ${why}`)].join('\n');
  }
  throw new Error(`gbp-report: --show takes fixes, paste, steps or checked, not "${part}"`);
}

/** A picture's bytes as a data address, by what the file is (PNG, JPEG or WebP), else null. */
export function imageData(buffer) {
  const head = buffer.subarray(0, 12);
  const type = head[0] === 0x89 && head.toString('latin1', 1, 4) === 'PNG' ? 'png'
    : head[0] === 0xff && head[1] === 0xd8 ? 'jpeg'
      : head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : null;
  return type ? `data:image/${type};base64,${buffer.toString('base64')}` : null;
}

/** data/shots.json with each picture's bytes inlined; a file missing or not a picture is left out, and said. */
export function loadShots(dir, warn = () => {}) {
  const file = join(dir, 'data/shots.json');
  if (!existsSync(file)) return null;
  const shots = JSON.parse(readFileSync(file, 'utf8'));
  for (const shot of shots.shots ?? []) {
    const path = resolve(dir, shot.file ?? `shots/${shot.name}.png`);
    if (!path.startsWith(resolve(dir))) warn(`picture "${shot.name}" is outside the audit's folder: left out`);
    else if (!existsSync(path)) warn(`picture "${shot.name}": ${shot.file} is missing: left out`);
    else if (!(shot.data = imageData(readFileSync(path)))) warn(`picture "${shot.name}": ${shot.file} is not a PNG, JPEG or WebP: left out`);
  }
  return shots;
}

/** A new run in an audit folder: an earlier run's reports kept under their dates, its other files cleared. */
export function newRun(dir) {
  const kept = [];
  for (const name of ['report', 'setup']) {
    const file = join(dir, `${name}.html`);
    if (!existsSync(file)) continue;
    const at = statSync(file).mtime;
    const day = [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
    let to = `${name}-${day}.html`;
    for (let n = 2; existsSync(join(dir, to)); n++) to = `${name}-${day}-${n}.html`;
    renameSync(file, join(dir, to));
    kept.push(to);
  }
  for (const sub of ['data', 'shots', '.handoff']) rmSync(join(dir, sub), { recursive: true, force: true });
  return kept.length ? `gbp-report: the earlier run's ${kept.join(' and ')} kept; its other files cleared` : 'gbp-report: no earlier report';
}

const readJson = (file) => (existsSync(file) ? decode(JSON.parse(readFileSync(file, 'utf8'))) : null);
/** "manager" where the profile step read the owner's view, by its own word or the snippets' signs. */
export const viewerOf = (profile) => profile?.viewer ?? (profile?.place?.flags?.you_manage || profile?.panel?.you_manage ? 'manager' : null);

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || !args.includes('--dir')) {
    console.log(HELP);
    process.exit(args.includes('--help') ? 0 : 2);
  }
  const dir = resolve(args[args.indexOf('--dir') + 1]);
  if (args.includes('--new-run')) {
    console.log(newRun(dir));
    process.exit(0);
  }
  const checked = readJson(join(dir, 'data/checks.json'));
  if (!checked) {
    console.error(`gbp-report: no data/checks.json in ${dir}: run gbp-checks first`);
    process.exit(2);
  }
  const profile = readJson(join(dir, 'data/profile.json'));
  const fixes = withReviewLink(readJson(join(dir, 'data/fixes.json'))?.fixes ?? [], profile);
  const steps = parseSteps(readFileSync(join(here, '../references/gbp/google-steps.md'), 'utf8'));
  const catalogue = JSON.parse(readFileSync(join(here, '../references/catalogue.json'), 'utf8'));
  const site = readJson(join(dir, 'data/site.json'));
  const rivals = readJson(join(dir, 'data/rivals.json'));
  const services = readJson(join(dir, 'data/services.json'));
  const { dropped } = byTrade(rivals, profile, services);
  const input = { business: checked.business ?? 'The business', rows: checked.rows ?? [], fixes, steps, catalogue, dropped, site: site?.servedAt ?? site?.site ?? null, profileUrl: profile?.url ?? null, viewer: viewerOf(profile), date: longDate(checked.checked_at ?? Date.now()) };
  const at = args.indexOf('--show');
  if (at !== -1) {
    try {
      console.log(show(args[at + 1], input));
      process.exit(0);
    } catch (error) {
      console.error(error.message);
      process.exit(2);
    }
  }
  const shots = loadShots(dir, (line) => console.error(`gbp-report: ${line}`));
  const wrong = problems(input.rows, fixes, steps, shots);
  if (wrong.length) {
    for (const line of wrong) console.error(`gbp-report: ${line}`);
    process.exit(1);
  }
  writeFileSync(join(dir, 'report.html'), reportHtml({ ...input, shots, rivals, profile, services }));
  const notes = runNotes(input);
  const notesFile = join(dir, '.handoff/notes.md');
  if (notes.length) {
    mkdirSync(join(dir, '.handoff'), { recursive: true });
    writeFileSync(notesFile, `# Run notes (gbp-report)\n\n${notes.map((line) => `- ${line}`).join('\n')}\n`);
  } else rmSync(notesFile, { force: true });
  console.log(summary(input));
}
