#!/usr/bin/env node
/**
 * The profile audit's report (commands/audit-gbp.md, step 6): one self-contained HTML page for the business's owner,
 * gbp-audit/<business>/report.html, that opens from disk and prints cleanly, and the chat's summary and numbered menu.
 * Everything in it comes from the run's own files: data/checks.json, data/fixes.json, the profile step's data, the
 * drafts, the catalogue and references/gbp/google-steps.md. Node's own modules only. `--help` gives the rules.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { decode } from './gbp-checks.mjs';

export const HELP = `usage: node scripts/gbp-report.mjs --dir <audit folder> [--show fixes|steps|checked|drafts]
Writes <dir>/report.html from data/checks.json and data/fixes.json, and prints the chat's summary and menu. With
--show, prints that part as plain text for the chat instead, and writes nothing.
It refuses (exit 1) while a row still carries "judge", a fix names a check that passed or a step Google's steps lack,
or a row that is not a pass or unchecked has no fix: nothing found is ever dropped.
fixes.json: { "fixes": [{ "id", "part", "title", "saw", "why", "how", "source": { "title", "url", "strength" },
"steps": ["merge", ...] }] }. A fix covers every row with its id and part. The order: the claim first where it fails,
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
const OFFERS = [
  { key: 'review-replies', label: 'Draft a reply to each unanswered bad review', when: (rows) => rows.filter((row) => row.id === 'negative-reviews-answered' && row.part === 'unanswered' && row.state === 'fail'), count: (rows) => /^(\d+) complaint/.exec(rows[0]?.saw ?? '')?.[1] ?? null },
  { key: 'service-area', label: 'Write your 20 service-area suburbs, nearest first', when: (rows) => rows.filter((row) => row.id === 'service-area-set' && ['fail', 'warn', 'advise'].includes(row.state)) },
  { key: 'description', label: 'Write a description for the profile', when: (rows) => rows.filter((row) => row.id === 'profile-description' && ['fail', 'warn', 'advise'].includes(row.state)) },
  { key: 'categories', label: 'List the categories to set', when: (rows) => rows.filter((row) => row.id === 'profile-category' && ['fail', 'warn', 'advise'].includes(row.state)) },
  { key: 'merges', label: 'Draft the merge and ownership requests', when: (rows) => rows.filter((row) => row.id === 'profile-real' && ['duplicates', 'moves'].includes(row.part) && row.state === 'fail') },
];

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

export function offers(rows, drafts = []) {
  return OFFERS.map((offer) => {
    const hit = offer.when(rows);
    if (!hit.length) return null;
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
:root{--ink:#1c2430;--muted:#5b6573;--line:#dde2e8;--soft:#f5f7f9;--brand:#3b5b7a;--fail:#a8231b;--fail-bg:#fbeceb;--warn:#8a5300;--warn-bg:#fdf3e3;--advise:#2c5d85;--advise-bg:#eaf2f9;--pass:#2d6a35;--pass-bg:#eaf4ec;--un:#5b6573;--un-bg:#eef0f3}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:#fff;color:var(--ink);font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif}
.page{max-width:880px;margin:0 auto;padding:48px 28px 72px}
a{color:var(--brand)}
h1,h2,h3,h4{line-height:1.25;margin:0}
h1{font-size:2.1rem;letter-spacing:-.01em}
h2{font-size:1.45rem;margin:56px 0 6px;padding-top:4px}
h2+.lead{margin-top:0}
h3{font-size:1.05rem}
.eyebrow{text-transform:uppercase;letter-spacing:.09em;font-size:.75rem;font-weight:650;color:var(--brand);margin:0 0 10px}
.meta{color:var(--muted);margin:10px 0 0;font-size:.95rem}
.meta a{color:inherit}
.note{margin:22px 0 0;padding:14px 18px;background:var(--soft);border-radius:8px;color:var(--muted);font-size:.93rem}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:28px 0 0}
.tile{border:1px solid var(--line);border-radius:10px;padding:14px 16px}
.tile b{display:block;font-size:1.7rem;line-height:1.1;font-variant-numeric:tabular-nums}
.tile span{color:var(--muted);font-size:.88rem}
.tile.fail b{color:var(--fail)}.tile.warn b{color:var(--warn)}.tile.advise b{color:var(--advise)}
nav{margin:28px 0 0;font-size:.93rem;color:var(--muted)}
nav a{margin-right:18px;white-space:nowrap}
.lead{color:var(--muted);margin:4px 0 20px}
.group{margin:30px 0 12px;font-size:.8rem;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);font-weight:650}
.fix{border:1px solid var(--line);border-left:5px solid var(--line);border-radius:10px;padding:18px 20px 16px;margin:0 0 14px;break-inside:avoid}
.fix.fail{border-left-color:var(--fail)}.fix.warn{border-left-color:var(--warn)}.fix.advise{border-left-color:var(--advise)}
.fix header{display:flex;gap:14px;align-items:baseline}
.num{flex:none;font-weight:700;color:var(--muted);font-variant-numeric:tabular-nums;min-width:1.6em}
.fix h3{flex:1}
.pill{display:inline-block;flex:none;font-size:.72rem;font-weight:650;letter-spacing:.02em;padding:2px 9px;border-radius:99px;white-space:nowrap}
.pill.fail{color:var(--fail);background:var(--fail-bg)}.pill.warn{color:var(--warn);background:var(--warn-bg)}.pill.advise{color:var(--advise);background:var(--advise-bg)}.pill.pass{color:var(--pass);background:var(--pass-bg)}.pill.unchecked{color:var(--un);background:var(--un-bg)}
.fix dl{display:grid;grid-template-columns:9.5em 1fr;gap:6px 16px;margin:12px 0 0 calc(1.6em + 14px);font-size:.95rem}
.fix dt{color:var(--muted)}
.fix dd{margin:0}
.step{border:1px solid var(--line);border-radius:10px;padding:18px 20px;margin:0 0 14px;break-inside:avoid}
.step p{margin:4px 0 10px;color:var(--muted);font-size:.9rem}
.step ol{margin:0;padding-left:1.3em}
.step li{margin:4px 0}
table{width:100%;border-collapse:collapse;font-size:.92rem}
th{text-align:left;font-weight:650;color:var(--muted);font-size:.78rem;text-transform:uppercase;letter-spacing:.06em;border-bottom:1px solid var(--line);padding:8px 10px 8px 0}
td{border-bottom:1px solid var(--line);padding:9px 10px 9px 0;vertical-align:top}
td:first-child{width:30%}
td:nth-child(2){width:8.5em}
tr{break-inside:avoid}
.part{display:block;color:var(--muted);font-size:.85rem}
ul.plain{padding-left:1.1em}
ul.plain li{margin:6px 0}
.why{color:var(--muted)}
.draft{border:1px solid var(--line);border-radius:10px;padding:6px 22px 14px;margin:0 0 14px}
.draft h4,.draft h5,.draft h6{margin:18px 0 6px}
.offer{margin:8px 0}
footer{margin:56px 0 0;padding-top:16px;border-top:1px solid var(--line);color:var(--muted);font-size:.85rem}
@media (max-width:640px){.page{padding:28px 18px 48px}h1{font-size:1.7rem}.fix dl{grid-template-columns:1fr;margin-left:0}.fix dt{margin-top:6px}td:first-child{width:auto}}
@media print{@page{margin:16mm 14mm}body{font-size:10.5pt}.page{max-width:none;padding:0}nav{display:none}h2{margin-top:28px;break-after:avoid}.fix,.step,.draft,.tile{break-inside:avoid}.fix dd a[href]::after{content:" (" attr(href) ")";color:var(--muted);font-size:.85em;word-break:break-all}a{color:inherit}}
`;

const pill = (state) => `<span class="pill ${escape(state)}">${escape(LABEL[state] ?? state)}</span>`;

/** The page, from everything read. */
export function reportHtml({ business, site = null, profileUrl = null, date, rows, fixes, steps, listings = null, place = null, drafts = {}, catalogue = null }) {
  const list = ordered(rows, fixes);
  const count = (state) => list.filter((fix) => fix.state === state).length;
  const names = Object.fromEntries((catalogue?.checks ?? []).map((check) => [check.id, check.name]));
  const wanted = [...new Set(list.flatMap((fix) => fix.steps ?? []))].filter((step) => steps[step]);
  const found = listings?.listings?.length ?? null;
  const reviewCount = place?.count ?? null;
  const offerList = offers(rows, Object.keys(drafts));
  const parts = [];

  parts.push(`<header><p class="eyebrow">Google Business Profile audit</p><h1>${escape(business)}</h1>`);
  parts.push(`<p class="meta">Read on ${escape(date)}, as any customer sees it on Google Search and Maps${site ? ` · <a href="${escape(safeUrl(site) ?? '#')}">${escape(site.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>` : ''}${safeUrl(profileUrl) ? ` · <a href="${escape(profileUrl)}">the profile on Google Maps</a>` : ''}</p>`);
  parts.push('<p class="note">Nothing here was changed on Google: every fix is yours to make, by hand. No one can promise a place in Google\'s results. Distance from the person searching is about half of how the map results are ordered; these fixes are the part that is in your hands.</p>');
  parts.push('<div class="tiles">');
  parts.push(`<div class="tile fail"><b>${count('fail')}</b><span>to fix first</span></div>`);
  parts.push(`<div class="tile warn"><b>${count('warn')}</b><span>worth fixing</span></div>`);
  parts.push(`<div class="tile advise"><b>${count('advise')}</b><span>suggestions</span></div>`);
  if (found !== null) parts.push(`<div class="tile"><b>${found}</b><span>${found === 1 ? 'listing' : 'listings'} found on Google</span></div>`);
  if (reviewCount !== null) parts.push(`<div class="tile"><b>${reviewCount}</b><span>reviews${place?.rating ? `, rated ${escape(place.rating)}` : ''}</span></div>`);
  parts.push('</div></header>');
  parts.push(`<nav><a href="#fixes">The fixes</a>${wanted.length ? '<a href="#steps">Google\'s steps</a>' : ''}<a href="#checked">What was checked</a>${Object.keys(drafts).length ? '<a href="#drafts">Drafts</a>' : ''}${offerList.length ? '<a href="#next">What I can do next</a>' : ''}</nav>`);

  parts.push(`<section id="fixes"><h2>The fixes</h2><p class="lead">${list.length ? `${plural(list.length, 'fix', 'fixes')}, most important first. Each says what we saw, why it matters, where that comes from, and how to fix it.` : 'Nothing to fix: every check that could be seen passed.'}</p>`);
  const headings = { fail: 'Do these first: they break Google\'s rules or hide your profile', warn: 'Worth fixing', advise: 'Suggestions' };
  let last = null;
  for (const fix of list) {
    if (fix.state !== last) parts.push(`<p class="group">${escape(headings[fix.state])}</p>`);
    last = fix.state;
    const source = fix.source ?? {};
    const sourceUrl = safeUrl(source.url);
    const stepLinks = (fix.steps ?? []).filter((step) => steps[step]).map((step) => `<a href="#step-${escape(step)}">${escape(steps[step].title)}</a>`);
    parts.push(`<article class="fix ${escape(fix.state)}"><header><span class="num">${fix.n}.</span><h3>${escape(clean(fix.title))}</h3>${pill(fix.state)}</header><dl>`);
    parts.push(`<dt>What we saw</dt><dd>${escape(clean(fix.saw))}</dd>`);
    parts.push(`<dt>Why it matters</dt><dd>${escape(clean(fix.why))}</dd>`);
    parts.push(`<dt>How to fix it</dt><dd>${escape(clean(fix.how))}${stepLinks.length ? ` Google's steps: ${stepLinks.join(', ')}.` : ''}</dd>`);
    if (source.title || sourceUrl) parts.push(`<dt>Source</dt><dd>${sourceUrl ? `<a href="${escape(sourceUrl)}">${escape(source.title || sourceUrl)}</a>` : escape(source.title)}${source.strength ? `. ${escape(clean(source.strength))}.` : ''}</dd>`);
    parts.push('</dl></article>');
  }
  parts.push('</section>');

  if (wanted.length) {
    parts.push('<section id="steps"><h2>Google\'s steps</h2><p class="lead">Only the steps your fixes need, from Google\'s own help pages.</p>');
    for (const step of wanted) {
      const entry = steps[step];
      parts.push(`<div class="step" id="step-${escape(step)}"><h3>${escape(entry.title)}</h3><p>From ${entry.pages.map((page) => `<a href="${escape(page.url)}">${escape(page.title)}</a>`).join(' and ')}${entry.read ? `, read ${escape(entry.read)}` : ''}.</p><ol>${entry.steps.map((line) => `<li>${escape(line)}</li>`).join('')}</ol></div>`);
    }
    parts.push('</section>');
  }

  parts.push(`<section id="checked"><h2>What was checked</h2><p class="lead">${plural(rows.length, 'check')} on the profile, its rivals, its reviews and your website.</p>`);
  parts.push('<table><thead><tr><th>Check</th><th>Result</th><th>What we saw</th></tr></thead><tbody>');
  const placed = new Set();
  for (const [title, ids] of GROUPS) {
    const mine = rows.filter((row) => ids.includes(row.id));
    if (!mine.length) continue;
    parts.push(`<tr><td colspan="3" class="group">${escape(title)}</td></tr>`);
    for (const row of mine) {
      placed.add(row);
      parts.push(`<tr><td>${escape(names[row.id] ?? row.id)}${row.part ? `<span class="part">${escape(partName(row.part))}</span>` : ''}</td><td>${pill(row.state)}</td><td>${escape(clean(row.saw) || clean(row.why))}</td></tr>`);
    }
  }
  for (const row of rows.filter((entry) => !placed.has(entry))) parts.push(`<tr><td>${escape(names[row.id] ?? row.id)}</td><td>${pill(row.state)}</td><td>${escape(clean(row.saw) || clean(row.why))}</td></tr>`);
  parts.push('</tbody></table>');
  const unseen = rows.filter((row) => row.state === 'unchecked' && row.why);
  if (unseen.length) parts.push(`<h3 style="margin-top:32px">What couldn't be seen</h3><ul class="plain">${unseen.map((row) => `<li>${escape(names[row.id] ?? row.id)}${row.part ? ` (${escape(partName(row.part).toLowerCase())})` : ''}: <span class="why">${escape(clean(row.why))}.</span></li>`).join('')}</ul>`);
  parts.push(`<h3 style="margin-top:32px">What this audit doesn't check, and why</h3><ul class="plain">${NOT_CHECKED.map(([what, why]) => `<li>${escape(what)}: <span class="why">${escape(why)}</span></li>`).join('')}</ul></section>`);

  if (Object.keys(drafts).length) {
    parts.push('<section id="drafts"><h2>Drafts</h2><p class="lead">Written for you to read, change and paste by hand. Nothing has been posted.</p>');
    for (const [name, text] of Object.entries(drafts)) parts.push(`<div class="draft">${markdown(text)}<p class="why">From drafts/${escape(name)}</p></div>`);
    parts.push('</section>');
  }
  if (offerList.length) {
    parts.push('<section id="next"><h2>What I can do next</h2><p class="lead">Ask in the same chat, by number or in your own words.</p><ul class="plain">');
    for (const offer of offerList) parts.push(`<li class="offer">${escape(offer.label)}${offer.drafted ? ' <span class="why">(drafted: see Drafts)</span>' : ''}</li>`);
    parts.push('</ul></section>');
  }
  parts.push(`<footer>Read from Google Search and Google Maps on ${escape(date)}, signed out unless it says otherwise. Each fix's source is Google's own page or a published study; the full list of checks and their sources is in the plugin's catalogue.</footer>`);
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escape(business)}: Google Business Profile audit</title>\n<style>${CSS.trim()}</style>\n</head>\n<body>\n<main class="page">\n${parts.join('\n')}\n</main>\n</body>\n</html>\n`;
}

/** The chat's summary and menu. */
export function summary({ business, rows, fixes, listings = null, place = null, drafts = [] }) {
  const list = ordered(rows, fixes);
  const count = (state) => list.filter((fix) => fix.state === state).length;
  const found = listings?.listings?.length;
  const menu = [
    `Fixes (${list.length})`,
    ...(list.some((fix) => (fix.steps ?? []).length) ? ['Google\'s steps for your merges and moves'] : []),
    `What was checked (${rows.length}), and what couldn't be seen`,
    ...offers(rows, drafts).map((offer) => `${offer.label}: ${offer.drafted ? 'drafted' : 'ask for it'}`),
  ];
  return [
    `${business}'s Google profile: ${found ? `${plural(found, 'listing')} found; the main one has ` : ''}${plural(place?.count ?? 0, 'review')}.`,
    `${plural(list.length, 'fix', 'fixes')}: ${count('fail')} to do first, ${count('warn')} worth doing, ${plural(count('advise'), 'suggestion')}. Nothing was changed on Google.`,
    'The report: report.html in this audit\'s folder (open it in your browser; it prints cleanly too).',
    'Want to look at any of these here?',
    ...menu.map((line, index) => `${index + 1}. ${line}`),
  ].join('\n');
}

/** One part of the report as plain text, for the chat. */
export function show(part, { rows, fixes, steps, drafts = {}, catalogue = null }) {
  const names = Object.fromEntries((catalogue?.checks ?? []).map((check) => [check.id, check.name]));
  if (part === 'fixes') return ordered(rows, fixes).map((fix) => [`${fix.n}. ${clean(fix.title)} [${LABEL[fix.state]}]`, `   What we saw: ${clean(fix.saw)}`, `   Why: ${clean(fix.why)}`, `   How: ${clean(fix.how)}${(fix.steps ?? []).length ? ` (Google's steps: ${fix.steps.map((step) => steps[step]?.title ?? step).join(', ')})` : ''}`, `   Source: ${clean(fix.source?.title)}${fix.source?.url ? ` ${fix.source.url}` : ''}${fix.source?.strength ? `. ${clean(fix.source.strength)}` : ''}`].join('\n')).join('\n\n') || 'No fixes.';
  if (part === 'steps') return [...new Set(ordered(rows, fixes).flatMap((fix) => fix.steps ?? []))].filter((step) => steps[step]).map((step) => [`${steps[step].title} (${steps[step].pages.map((page) => page.url).join(', ')})`, ...steps[step].steps.map((line, index) => `  ${index + 1}. ${line}`)].join('\n')).join('\n\n') || 'No fix needs Google\'s steps.';
  if (part === 'checked') return [...rows.map((row) => `- ${names[row.id] ?? row.id}${row.part ? ` (${partName(row.part).toLowerCase()})` : ''}: ${LABEL[row.state]}. ${clean(row.saw) || clean(row.why)}`), '', 'Not checked:', ...NOT_CHECKED.map(([what, why]) => `- ${what}: ${why}`)].join('\n');
  if (part === 'drafts') return Object.entries(drafts).map(([name, text]) => `drafts/${name}\n\n${text.trim()}`).join('\n\n') || 'No drafts yet.';
  throw new Error(`gbp-report: --show takes fixes, steps, checked or drafts, not "${part}"`);
}

const readJson = (file) => (existsSync(file) ? decode(JSON.parse(readFileSync(file, 'utf8'))) : null);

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
  const listings = readJson(join(dir, 'data/listings.json'));
  const site = readJson(join(dir, 'data/site.json'));
  const input = { business: checked.business ?? 'The business', rows: checked.rows ?? [], fixes, steps, drafts, catalogue, listings, place: profile?.place ?? null, site: site?.servedAt ?? site?.site ?? null, profileUrl: profile?.url ?? null, date: new Date(checked.checked_at ?? Date.now()).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }) };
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
  console.log(summary({ ...input, drafts: Object.keys(drafts) }));
}
