#!/usr/bin/env node
/**
 * The profile audit's report (commands/audit-gbp.md, step 7): gbp-audit/<business>/report.html for the business's
 * owner, the issues only, most urgent first; checked.html beside it, what passed and what couldn't be checked; and the
 * chat's summary and numbered menu. Both pages are self-contained, open from disk and print cleanly.
 * Everything in it comes from the run's own files: data/checks.json, data/fixes.json, the profile step's data, the
 * drafts, the catalogue and references/gbp/google-steps.md. Node's own modules only. `--help` gives the rules.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { decode } from './gbp-checks.mjs';

export const HELP = `usage: node scripts/gbp-report.mjs --dir <audit folder> [--show fixes|steps|checked|drafts]
Writes <dir>/report.html (the issues only) and <dir>/checked.html (what passed, what couldn't be checked) from
data/checks.json and data/fixes.json, and prints the chat's summary and menu. With --show, prints that part as plain
text for the chat instead, and writes nothing.
It refuses (exit 1) while a row still carries "judge", a fix names a check that passed or a step Google's steps lack,
or a row that is not a pass or unchecked has no fix: nothing found is ever dropped.
fixes.json: { "fixes": [{ "id", "part", "title", "saw", "why", "how", "source": { "title", "url", "strength" },
"steps": ["merge", ...] }] }: saw and why a sentence each, how one line or numbered steps a line each. A fix covers every row with its id and part. The order: the claim first where it fails,
then fails, warnings and advice, each in the order fixes.json gives.`;

const here = dirname(fileURLToPath(import.meta.url));
export const RANK = { fail: 0, warn: 1, advise: 2 };
export const LABEL = { fail: 'Fix first', warn: 'Worth fixing', advise: 'Suggestion', pass: 'Fine', unchecked: "Couldn't check" };
export const GROUPS = [
  ['Listings', ['profile-claimed', 'profile-real', 'no-listing-filter']],
  ['Details against your website', ['details-match-everywhere', 'profile-local-number']],
  ['Categories', ['profile-category']],
  ['Services and description', ['profile-services-attributes', 'profile-description']],
  ['Hours', ['profile-hours', 'profile-opening-date']],
  ['Links', ['profile-links-own', 'profile-link-tagged', 'socials-match']],
  ['Service area', ['service-area-set']],
  ['Photos', ['profile-photos-own']],
  ['Reviews', ['rating-threshold', 'review-count', 'reviews-clean', 'negative-reviews-answered', 'reviews-recent']],
  ['Your website', ['reviews-ask-allowed']],
];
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
  ['"Open 24 hours" to rank higher', 'It gains nothing, and Google says not to; a false one is flagged under Hours.'],
  ['A perfect 5.0 rating', 'A mix reads as more trustworthy, and a 4.9 makes the top 3 more often than a 5.0.'],
  ['Reporting fair bad reviews', 'Google does not remove a review because the owner dislikes it; a reply does more.'],
];
/**
 * The drafts the menu can offer. `rows`: the rows (id, and part where it matters) whose issue brings the offer;
 * `words`: what a fix's "Ask me to draft ..." names for it. An offer shows where one of its rows is an issue or a fix
 * asks for it, so a fix never points to a draft the menu lacks.
 */
const OFFERS = [
  { key: 'review-replies', label: 'Draft a reply to each unanswered bad review', rows: [['negative-reviews-answered', 'unanswered']], states: ['fail'], words: /\brepl(y|ies)\b|\breviews?\b|complaints?/i, count: (rows) => /^(\d+) complaint/.exec(rows.find((row) => row.part === 'unanswered')?.saw ?? '')?.[1] ?? null },
  { key: 'service-area', label: 'Write your 20 service-area suburbs, nearest first', rows: [['service-area-set'], ['profile-real', 'address'], ['details-match-everywhere', 'address']], words: /service.?areas?|suburbs?/i },
  { key: 'description', label: 'Write a description for the profile', rows: [['profile-description']], words: /description/i },
  { key: 'categories', label: 'List the categories to set', rows: [['profile-category']], words: /categor/i },
  { key: 'merges', label: 'Draft the merge and ownership requests', rows: [['profile-real', 'duplicates'], ['profile-real', 'moves']], states: ['fail'], words: /merge|ownership|request|message|Google.s support/i },
];
const ISSUE = ['fail', 'warn', 'advise'];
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

/** Problems that stop the report: rows to judge, fixes that don't tie to a row, rows with no fix. */
export function problems(rows, fixes, steps) {
  const out = [];
  for (const row of rows.filter((entry) => entry.judge)) out.push(`${key(row)} still has "judge": decide it, set its state and saw, and remove judge`);
  const open = rows.filter((row) => row.state in RANK);
  for (const fix of fixes) {
    if (!open.some((row) => key(row) === key(fix))) out.push(`fix "${clean(fix.title)}" names ${key(fix)}, which has no fail, warning or advice`);
    for (const step of fix.steps ?? []) if (!steps[step]) out.push(`fix "${clean(fix.title)}" names step "${step}", which google-steps.md lacks`);
    for (const field of ['title', 'saw', 'why', 'how']) if (!clean(fix[field])) out.push(`fix for ${key(fix)} has no ${field}`);
  }
  for (const row of open) if (!fixes.some((fix) => key(fix) === key(row))) out.push(`${key(row)} is ${row.state} but no fix covers it`);
  for (const fix of fixes) for (const ask of asksOf(fix)) if (!offerFor(fix, ask)) out.push(`fix "${clean(fix.title)}" says "Ask me to draft ${ask}", which no draft on the menu is: the menu drafts replies to bad reviews, the service area, a description, categories or merge requests`);
  return [...new Set(out)];
}

/** The fixes in the report's order, each with its state (the worst of its rows) and number. */
export function ordered(rows, fixes) {
  const stateOf = (fix) => rows.filter((row) => key(row) === key(fix) && row.state in RANK).map((row) => row.state).sort((a, b) => RANK[a] - RANK[b])[0];
  const claim = (fix) => fix.id === 'profile-claimed' && stateOf(fix) === 'fail';
  return fixes
    .map((fix, at) => ({ ...fix, state: stateOf(fix), at }))
    .filter((fix) => fix.state)
    .sort((a, b) => (claim(b) - claim(a)) || RANK[a.state] - RANK[b.state] || a.at - b.at)
    .map((fix, index) => ({ ...fix, n: index + 1 }));
}

export function offers(rows, drafts = [], fixes = []) {
  const asked = new Set(fixes.flatMap((fix) => asksOf(fix).map((ask) => offerFor(fix, ask)?.key)).filter(Boolean));
  return OFFERS.map((offer) => {
    const hit = rows.filter((row) => (offer.states ?? ISSUE).includes(row.state) && offerHas(offer, row));
    if (!hit.length && !asked.has(offer.key)) return null;
    const n = offer.count ? offer.count(hit) : null;
    return { key: offer.key, label: `${offer.label}${n ? ` (${n})` : ''}`, drafted: drafts.includes(`${offer.key}.md`) };
  }).filter(Boolean);
}

/** A little Markdown, for the drafts: headings, lists, bold, paragraphs. Everything else is text. */
export function markdown(text) {
  const out = [];
  let list = null;
  let para = [];
  const inline = (line) => escape(line).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  const flush = () => {
    if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`);
    para = [];
    if (list) out.push(`</${list}>`);
    list = null;
  };
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trimEnd();
    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    const bullet = /^\s*[-*]\s+(.+)$/.exec(line);
    const number = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    if (!line.trim()) flush();
    else if (heading) {
      flush();
      const level = Math.min(6, heading[1].length + 3);
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
    } else if (bullet || number) {
      if (para.length) {
        out.push(`<p>${para.map(inline).join('<br>')}</p>`);
        para = [];
      }
      const kind = bullet ? 'ul' : 'ol';
      if (list !== kind) {
        if (list) out.push(`</${list}>`);
        out.push(`<${kind}>`);
        list = kind;
      }
      out.push(`<li>${inline((bullet ?? number)[1])}</li>`);
    } else {
      if (list) {
        out.push(`</${list}>`);
        list = null;
      }
      para.push(line.trim());
    }
  }
  flush();
  return out.join('\n');
}

const CSS = `
:root{--ink:#1c2430;--muted:#5b6573;--line:#dde2e8;--soft:#f5f7f9;--brand:#3b5b7a;--fail:#b3261e;--warn:#9a5b00;--advise:#2c5d85;--pass:#2d6a35}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:#fff;color:var(--ink);font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif}
.page{max-width:760px;margin:0 auto;padding:44px 24px 64px}
a{color:var(--brand)}
h1,h2,h3{line-height:1.25;margin:0}
h1{font-size:1.9rem;letter-spacing:-.01em}
h2{font-size:.8rem;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);font-weight:650;margin:34px 0 12px}
h3{font-size:1.06rem}
.eyebrow{text-transform:uppercase;letter-spacing:.09em;font-size:.74rem;font-weight:650;color:var(--brand);margin:0 0 8px}
.meta{color:var(--muted);margin:8px 0 0;font-size:.9rem}
.meta a{color:inherit}
.tally{margin:22px 0 0;font-size:1.15rem;font-weight:600}
.tally span{white-space:nowrap}
.dot{display:inline-block;width:.62em;height:.62em;border-radius:50%;margin:0 .3em 0 .5em;vertical-align:.05em}
.dot.fail,.issue.fail{--c:var(--fail)}.dot.warn,.issue.warn{--c:var(--warn)}.dot.advise,.issue.advise{--c:var(--advise)}.dot.pass{--c:var(--pass)}
.dot{background:var(--c)}
h2 .dot{margin-left:0}
.note{margin:8px 0 0;color:var(--muted);font-size:.9rem}
.issue{border:1px solid var(--line);border-left:4px solid var(--c);border-radius:8px;padding:14px 18px;margin:0 0 12px;break-inside:avoid}
.issue h3{display:flex;gap:10px}
.num{flex:none;color:var(--muted);font-variant-numeric:tabular-nums;min-width:20px}
.issue p,.issue ol{margin:6px 0 0 30px}
.issue ol{padding-left:1.2em}
.issue li{margin:2px 0}
.issue .fix b{font-weight:650}
.src{color:var(--muted);font-size:.8rem}
.src a{color:inherit}
.draft{border:1px solid var(--line);border-radius:8px;padding:4px 18px 12px;margin:0 0 12px}
.draft h4,.draft h5,.draft h6{margin:16px 0 4px}
table{width:100%;border-collapse:collapse;font-size:.92rem}
td{border-bottom:1px solid var(--line);padding:8px 10px 8px 0;vertical-align:top}
td:first-child{width:34%}
td.group{padding-top:20px;font-size:.76rem;text-transform:uppercase;letter-spacing:.07em;color:var(--muted);font-weight:650}
tr{break-inside:avoid}
.part{display:block;color:var(--muted);font-size:.85rem}
ul.plain{padding-left:1.1em}
ul.plain li{margin:5px 0}
.why{color:var(--muted)}
footer{margin:40px 0 0;padding-top:14px;border-top:1px solid var(--line);color:var(--muted);font-size:.85rem}
@media (max-width:640px){.page{padding:28px 16px 44px}h1{font-size:1.55rem}.issue p,.issue ol{margin-left:0}td:first-child{width:auto}}
@media print{@page{margin:16mm 14mm}body{font-size:10.5pt}.page{max-width:none;padding:0}.issue,.draft{break-inside:avoid}h2{break-after:avoid}.src a[href]::after{content:" (" attr(href) ")";word-break:break-all}a{color:inherit}}
`;

const page = (title, body) => `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escape(title)}</title>\n<style>${CSS.trim()}</style>\n</head>\n<body>\n<main class="page">\n${body.join('\n')}\n</main>\n</body>\n</html>\n`;
const link = (url, text) => (safeUrl(url) ? `<a href="${escape(url)}">${escape(text)}</a>` : escape(text));
const counts = (list) => Object.fromEntries(Object.keys(RANK).map((state) => [state, list.filter((fix) => fix.state === state).length]));
/** "1 to fix first, 2 worth fixing, 4 suggestions", the states with none left out. */
const tallyText = (n) => [n.fail && `${n.fail} to fix first`, n.warn && `${n.warn} worth fixing`, n.advise && plural(n.advise, 'suggestion')].filter(Boolean).join(', ');

/** How to fix it: numbered lines become a list, anything else a line after "Fix:". */
function howHtml(how) {
  const lines = String(how ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
  const numbered = lines.filter((line) => /^\d+[.)]\s/.test(line));
  if (numbered.length < 2) return `<p class="fix"><b>Fix:</b> ${escape(clean(how))}</p>`;
  const before = lines.slice(0, lines.indexOf(numbered[0])).join(' ');
  const after = lines.slice(lines.indexOf(numbered.at(-1)) + 1).join(' ');
  return `<p class="fix"><b>Fix:</b> ${escape(before)}</p><ol>${numbered.map((line) => `<li>${escape(line.replace(/^\d+[.)]\s+/, ''))}</li>`).join('')}</ol>${after ? `<p>${escape(after)}</p>` : ''}`;
}

/** Said wherever the read was made signed in as one of the profile's managers: the owner's view is not a customer's. */
export const MANAGER_NOTE = "Read in a Chrome signed in as one of the profile's managers: Google shows its managers more than a customer sees, so a customer's view may differ a little.";
const readAs = (viewer) => (viewer === 'manager' ? "signed in as one of the profile's managers" : 'as any customer sees it');

const headerHtml = ({ business, site, profileUrl, date }, eyebrow) => `<header><p class="eyebrow">${escape(eyebrow)}</p><h1>${escape(business)}</h1><p class="meta">Read ${escape(date)}${site ? ` · ${link(site, site.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, ''))}` : ''}${safeUrl(profileUrl) ? ` · ${link(profileUrl, 'the profile on Google Maps')}` : ''}</p></header>`;

/** report.html: the issues only, most urgent first. What passed is in checked.html. */
export function reportHtml({ business, site = null, profileUrl = null, date, rows, fixes, steps, drafts = {}, viewer = null }) {
  const list = ordered(rows, fixes);
  const n = counts(list);
  const passed = rows.filter((row) => row.state === 'pass').length;
  const unseen = rows.filter((row) => row.state === 'unchecked').length;
  const parts = [headerHtml({ business, site, profileUrl, date }, 'Google Business Profile audit')];
  parts.push(list.length
    ? `<p class="tally">${plural(list.length, 'issue')}: ${['fail', 'warn', 'advise'].filter((state) => n[state]).map((state) => `<span><i class="dot ${state}"></i>${escape(tallyText({ [state]: n[state] }))}</span>`).join(', ')}.</p>`
    : '<p class="tally">No issues: everything that could be checked passed.</p>');
  parts.push(`<p class="note">Nothing was changed on Google: each fix is yours to make. No one can promise a place in Google's results.${viewer === 'manager' ? ` ${escape(MANAGER_NOTE)}` : ''}</p>`);
  const headings = { fail: 'Fix first', warn: 'Worth fixing', advise: 'Suggestions' };
  let last = null;
  for (const fix of list) {
    if (fix.state !== last) parts.push(`<h2>${headings[fix.state]}</h2>`);
    last = fix.state;
    const source = fix.source ?? {};
    const sources = [];
    if (source.title || source.url) sources.push(`Source: ${link(source.url, clean(source.title) || source.url)}${source.strength ? ` (${escape(clean(source.strength))})` : ''}`);
    const named = (fix.steps ?? []).filter((step) => steps[step]);
    if (named.length) sources.push(`Google's steps: ${named.map((step) => link(steps[step].pages[0]?.url, steps[step].title)).join(', ')}`);
    parts.push(`<article class="issue ${escape(fix.state)}"><h3><span class="num">${fix.n}</span>${escape(clean(fix.title))}</h3><p>${escape(clean(`${clean(fix.saw)} ${clean(fix.why)}`))}</p>${howHtml(fix.how)}${sources.length ? `<p class="src">${sources.join(' · ')}</p>` : ''}</article>`);
  }
  if (Object.keys(drafts).length) {
    parts.push('<h2>Drafts you asked for</h2>');
    for (const [name, text] of Object.entries(drafts)) parts.push(`<div class="draft">${markdown(text)}<p class="src">drafts/${escape(name)}: nothing has been posted</p></div>`);
  }
  parts.push(`<footer>Read from Google Search and Maps on ${escape(date)}, ${readAs(viewer)}. ${plural(passed, 'check')} passed${unseen ? ` and ${unseen} couldn't be checked` : ''}: <a href="checked.html">see them</a>.</footer>`);
  return page(`${business}: Google Business Profile audit`, parts);
}

/** checked.html: what passed, what couldn't be seen, and what the audit leaves alone. */
export function checkedHtml({ business, site = null, profileUrl = null, date, rows, catalogue = null, viewer = null }) {
  const names = Object.fromEntries((catalogue?.checks ?? []).map((check) => [check.id, check.name]));
  const name = (row) => `${escape(names[row.id] ?? row.id)}${row.part ? `<span class="part">${escape(partName(row.part))}</span>` : ''}`;
  const passed = rows.filter((row) => row.state === 'pass');
  const unseen = rows.filter((row) => row.state === 'unchecked');
  const parts = [headerHtml({ business, site, profileUrl, date }, 'Google Business Profile audit: what passed')];
  parts.push(`<p class="note">The issues are in <a href="report.html">the report</a>. ${plural(passed.length, 'check')} passed${unseen.length ? `; ${unseen.length} couldn't be checked` : ''}. Distance from the person searching is about half of how Google orders the map results: no fix changes that part.</p>`);
  if (passed.length) {
    parts.push(`<h2><i class="dot pass"></i>Passed (${passed.length})</h2><table><tbody>`);
    const placed = new Set();
    for (const [title, ids] of [...GROUPS, ['Other', null]]) {
      const mine = passed.filter((row) => (ids ? ids.includes(row.id) : !placed.has(row)));
      if (!mine.length) continue;
      parts.push(`<tr><td colspan="2" class="group">${escape(title)}</td></tr>`);
      for (const row of mine) {
        placed.add(row);
        parts.push(`<tr><td>${name(row)}</td><td>${escape(clean(row.saw) || clean(row.why))}</td></tr>`);
      }
    }
    parts.push('</tbody></table>');
  }
  if (unseen.length) parts.push(`<h2>Couldn't be checked (${unseen.length})</h2><table><tbody>${unseen.map((row) => `<tr><td>${name(row)}</td><td>${escape(clean(row.why) || clean(row.saw))}${row.why && row.saw ? `<span class="part">${escape(clean(row.saw))}</span>` : ''}</td></tr>`).join('')}</tbody></table>`);
  parts.push(`<h2>Left out on purpose</h2><ul class="plain">${NOT_CHECKED.map(([what, why]) => `<li>${escape(what)}: <span class="why">${escape(why)}</span></li>`).join('')}</ul>`);
  parts.push(`<footer>Read from Google Search and Maps on ${escape(date)}, ${readAs(viewer)}. Every check and its sources are in the plugin's catalogue.</footer>`);
  return page(`${business}: what passed`, parts);
}

/** The chat's summary and menu. */
export function summary({ business, rows, fixes, drafts = [], viewer = null }) {
  const list = ordered(rows, fixes);
  const passed = rows.filter((row) => row.state === 'pass').length;
  const unseen = rows.filter((row) => row.state === 'unchecked').length;
  const menu = [
    ...offers(rows, drafts, fixes).map((offer) => `${offer.label}${offer.drafted ? ' (drafted)' : ''}`),
    ...(list.some((fix) => (fix.steps ?? []).length) ? ['Show Google\'s steps for your merges and moves'] : []),
    `See everything that passed (${plural(passed, 'check')})${unseen ? `, and the ${unseen} that couldn't be checked` : ''}`,
  ];
  return [
    `${business}'s Google profile: ${list.length ? `${plural(list.length, 'issue')} (${tallyText(counts(list))})` : 'no issues'}. Nothing was changed on Google.`,
    ...list.map((fix) => `- ${clean(fix.title)} [${LABEL[fix.state]}]`),
    ...(viewer === 'manager' ? [MANAGER_NOTE] : []),
    'The report: report.html in this audit\'s folder (open it in your browser; it prints cleanly).',
    'What next?',
    ...menu.map((line, index) => `${index + 1}. ${line}`),
  ].join('\n');
}

/** One part as plain text, for the chat. */
export function show(part, { rows, fixes, steps, drafts = {}, catalogue = null }) {
  const names = Object.fromEntries((catalogue?.checks ?? []).map((check) => [check.id, check.name]));
  const name = (row) => `${names[row.id] ?? row.id}${row.part ? ` (${partName(row.part).toLowerCase()})` : ''}`;
  if (part === 'fixes') return ordered(rows, fixes).map((fix) => [`${fix.n}. ${clean(fix.title)} [${LABEL[fix.state]}]`, `   ${clean(fix.saw)} ${clean(fix.why)}`, `   Fix: ${String(fix.how ?? '').trim().split('\n').map((line) => line.trim()).filter(Boolean).join('\n        ')}`, `   Source: ${clean(fix.source?.title)}${safeUrl(fix.source?.url) ? ` ${fix.source.url}` : ''}`].join('\n')).join('\n\n') || 'No issues.';
  if (part === 'steps') return [...new Set(ordered(rows, fixes).flatMap((fix) => fix.steps ?? []))].filter((step) => steps[step]).map((step) => [`${steps[step].title} (${steps[step].pages.map((entry) => entry.url).join(', ')})`, ...steps[step].steps.map((line, index) => `  ${index + 1}. ${line}`)].join('\n')).join('\n\n') || 'No fix needs Google\'s steps.';
  if (part === 'checked') {
    const passed = rows.filter((row) => row.state === 'pass');
    const unseen = rows.filter((row) => row.state === 'unchecked');
    return [`Passed (${passed.length}):`, ...passed.map((row) => `- ${name(row)}: ${clean(row.saw) || clean(row.why)}`), ...(unseen.length ? ['', `Couldn't be checked (${unseen.length}):`, ...unseen.map((row) => `- ${name(row)}: ${clean(row.why) || clean(row.saw)}`)] : []), '', 'Left out on purpose:', ...NOT_CHECKED.map(([what, why]) => `- ${what}: ${why}`)].join('\n');
  }
  if (part === 'drafts') return Object.entries(drafts).map(([file, text]) => `drafts/${file}\n\n${text.trim()}`).join('\n\n') || 'No drafts yet.';
  throw new Error(`gbp-report: --show takes fixes, steps, checked or drafts, not "${part}"`);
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
  const checked = readJson(join(dir, 'data/checks.json'));
  if (!checked) {
    console.error(`gbp-report: no data/checks.json in ${dir}: run gbp-checks first`);
    process.exit(2);
  }
  const fixes = readJson(join(dir, 'data/fixes.json'))?.fixes ?? [];
  const steps = parseSteps(readFileSync(join(here, '../references/gbp/google-steps.md'), 'utf8'));
  const catalogue = JSON.parse(readFileSync(join(here, '../references/catalogue.json'), 'utf8'));
  const draftDir = join(dir, 'drafts');
  const drafts = existsSync(draftDir) ? Object.fromEntries(readdirSync(draftDir).filter((name) => name.endsWith('.md')).sort().map((name) => [name, readFileSync(join(draftDir, name), 'utf8')])) : {};
  const profile = readJson(join(dir, 'data/profile.json'));
  const site = readJson(join(dir, 'data/site.json'));
  const input = { business: checked.business ?? 'The business', rows: checked.rows ?? [], fixes, steps, drafts, catalogue, site: site?.servedAt ?? site?.site ?? null, profileUrl: profile?.url ?? null, viewer: viewerOf(profile), date: new Date(checked.checked_at ?? Date.now()).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }) };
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
  const wrong = problems(input.rows, fixes, steps);
  if (wrong.length) {
    for (const line of wrong) console.error(`gbp-report: ${line}`);
    process.exit(1);
  }
  writeFileSync(join(dir, 'report.html'), reportHtml(input));
  writeFileSync(join(dir, 'checked.html'), checkedHtml(input));
  console.log(summary({ ...input, drafts: Object.keys(drafts) }));
}
