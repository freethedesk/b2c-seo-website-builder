#!/usr/bin/env node
/**
 * The set-up report (commands/audit-gbp.md, where the business has no Google Business Profile): gbp-audit/<business>/
 * setup.html, the profile the owner should create, a card a field in the order Google's set-up asks for them, each
 * labelled Confirmed, Inferred or Not present, each copyable field with a copy button. Everything in it comes from
 * data/setup.json, which the gbp-setup agent writes; the photos and verification cards are the same for every
 * business. The look is the audit report's (references/gbp/report). Node's own modules only. `--help` gives the rules.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { coverHtml, DESCRIPTION_MOST, escape, page, pasteHtml, pasteProblems, resetIds } from './gbp-report.mjs';

/** The tag on the website link, so the profile's visits show as its own in Analytics (the profile-link-tagged check). */
export const LINK_TAG = 'utm_source=google&utm_medium=organic&utm_campaign=gbp';
export const LABELS = { confirmed: 'Confirmed', inferred: 'Inferred', 'not-present': 'Not present' };
/** Google takes 20 service areas and 10 categories, the main one and 9 more. */
export const AREAS_MOST = 20;
export const EXTRA_MOST = 9;

/**
 * The fields in Google's order: key, card title, what the value is (text, items, hours, categories, answer), and what to
 * put there when it is Not present.
 */
export const FIELDS = [
  ['name', 'Business name', 'text', 'Your business name as customers know it, from your sign or paperwork.'],
  ['categories', 'Business category', 'categories', 'The one category that best names what you do, then others that fit.'],
  ['visit', 'Do customers visit your location?', 'answer', null],
  ['address', 'Business address', 'text', 'The street address customers come to.'],
  ['areas', 'Service areas', 'items', 'The suburbs you serve, up to 20.'],
  ['phone', 'Phone number', 'text', 'A local number customers can call.'],
  ['website', 'Website', 'text', 'Your website\'s address, if you have one.'],
  ['hours', 'Opening hours', 'hours', 'The hours you are open, day by day.'],
  ['services', 'Services', 'items', 'Each service you offer, with a line about it.'],
  ['description', 'Description', 'text', 'A few sentences on what you do, for whom, where, and what sets you apart.'],
  ['opening_date', 'Opening date', 'text', 'The month and year you opened.'],
  ['links', 'Booking and social links', 'items', 'A booking page, and your Facebook or Instagram page, if you have them.'],
];
/** The fields setup.json must hold; the address only where customers visit. */
export const REQUIRED = FIELDS.map(([key]) => key).filter((key) => key !== 'address');

export const PHOTOS_PUT = 'Some photos of your work and team, and your shop if customers visit.';
export const PHOTOS_MORE = ['Logo: your logo, square, on a plain background.', 'Cover photo: the one picture that best shows your business.'];
/** Google's verification (https://support.google.com/business/answer/7107242, read 20 Dec 2026). */
export const VERIFY = {
  url: 'https://support.google.com/business/answer/7107242',
  steps: [
    'Google chooses how you verify, and you can\'t change it. Most often it is a short video you record on your phone.',
    'For a video, show in one take: where you are (your sign, or the street), your work (tools, vehicle, stock), and that you run it (unlocking the door or van, or your paperwork).',
    'Google then reviews it, for up to 5 business days. The profile shows once it passes.',
  ],
};

export const HELP = `usage: node scripts/gbp-setup.mjs --dir <audit folder>
Writes <dir>/setup.html, the set-up report for a business with no Google Business Profile, from data/setup.json, and
prints the chat's summary. It refuses (exit 1) a setup.json that lacks a field, gives a label other than confirmed,
inferred or not-present, an inferred field with no basis, a confirmed or inferred field with no value, more than
${AREAS_MOST} service areas or ${EXTRA_MOST} extra categories, or a description over ${DESCRIPTION_MOST} characters or with a link or price.
setup.json: { "business", "site", "made_at", "fields": { <key>: { "label", "basis", ...its value } } }, the keys in
Google's order:
  name, phone, website, description, opening_date, address   "text". website is the site's own address: the
                                                              report adds the tracking tag (${LINK_TAG}).
  categories                   "main"; "extra": [{ "text", "note" }], ${EXTRA_MOST} at most, the ones we recommend;
                               "maybe": [{ "text", "note" }], optional, ones that might fit for the owner to pick,
                               each "note" why it is there. No category in two places, nor the main again.
  visit                        "answer": "yes" or "no", never not-present. No: a service-area profile; the address
                               is then left out.
  address                      only where visit is yes.
  areas                        "items": [{ "text": "<suburb> <state>", "note" }], ${AREAS_MOST} at most, nearest first.
  hours                        "hours": [{ "day", "opens", "closes" } or { "day", "closed": true }], Monday first.
  services                     "items": [{ "text", "detail", "google": true where it is Google's own service name }].
  links                        "items": [{ "text": "<url>", "note": "Booking" | "Facebook" | ... }].
label: confirmed (stated on the site or found for certain), inferred (a best guess: "basis" says in a few words what
it rests on), or not-present (nothing to go on: the card says what to put there; "put" overrides that line). A
field's "note" is a line under its value. The photos and verification cards are added by the report.`;

const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const hasValue = (field, kind) => {
  if (kind === 'text') return Boolean(clean(field.text));
  if (kind === 'items') return Array.isArray(field.items) && field.items.length > 0 && field.items.every((item) => clean(item?.text));
  if (kind === 'hours') return Array.isArray(field.hours) && field.hours.length > 0;
  if (kind === 'categories') return Boolean(clean(field.main));
  return ['yes', 'no'].includes(field.answer);
};
/** Whether customers visit: the address card shows only then. */
const visits = (setup) => setup?.fields?.visit?.answer === 'yes';

const sameName = (text) => clean(text).toLowerCase();
/** What is wrong with the categories' lists: an item with no name, a maybe with no note, a category given twice. */
function categoryProblems(field) {
  const out = [];
  if (field.extra !== undefined && !Array.isArray(field.extra)) out.push('fields.categories.extra is a list');
  if (field.maybe !== undefined && !Array.isArray(field.maybe)) out.push('fields.categories.maybe is a list');
  const extra = Array.isArray(field.extra) ? field.extra : [];
  const maybe = Array.isArray(field.maybe) ? field.maybe : [];
  if (extra.some((item) => !clean(item?.text))) out.push('fields.categories: each extra is { "text", "note" }');
  if (maybe.some((item) => !clean(item?.text) || !clean(item?.note))) out.push('fields.categories: each maybe is { "text", "note" }, the note saying why it might fit');
  const seen = new Map([[sameName(field.main), 'the main category']]);
  for (const [list, items] of [['extra', extra], ['maybe', maybe]]) {
    for (const item of items) {
      const name = sameName(item?.text);
      if (!name) continue;
      if (seen.has(name)) out.push(`fields.categories: "${clean(item.text)}" is in ${list} and is already ${seen.get(name)}: give each category once`);
      else seen.set(name, `in ${list}`);
    }
  }
  return out;
}

/** What is wrong with a setup.json: each line a problem; none, it can be rendered. */
export function validate(setup) {
  const out = [];
  if (!clean(setup?.business)) out.push('setup.json has no "business"');
  const fields = setup?.fields;
  if (!fields || typeof fields !== 'object') return [...out, 'setup.json has no "fields"'];
  const needed = visits(setup) ? [...REQUIRED, 'address'] : REQUIRED;
  for (const key of needed) if (!fields[key]) out.push(`fields.${key} is missing`);
  for (const key of Object.keys(fields)) if (!FIELDS.some(([name]) => name === key)) out.push(`fields.${key} is no field: the fields are ${FIELDS.map(([name]) => name).join(', ')}`);
  for (const [key, , kind] of FIELDS) {
    const field = fields[key];
    if (!field || (key === 'address' && !visits(setup))) continue;
    if (!(field.label in LABELS)) {
      out.push(`fields.${key}: label "${field.label}" is not confirmed, inferred or not-present`);
      continue;
    }
    if (key === 'visit' && field.label === 'not-present') out.push('fields.visit is never not-present: answer "no" unless the site shows customers come to you, labelled inferred');
    if (field.label === 'inferred' && !clean(field.basis)) out.push(`fields.${key} is inferred with no "basis": say in a few words what the guess rests on`);
    if (field.label !== 'not-present' && !hasValue(field, kind)) out.push(`fields.${key} is ${field.label} with no value: give its ${kind === 'categories' ? '"main"' : kind === 'answer' ? '"answer" (yes or no)' : `"${kind}"`}, or label it not-present`);
    if (field.label === 'not-present') continue;
    if (key === 'areas' && (field.items?.length ?? 0) > AREAS_MOST) out.push(`fields.areas has ${field.items.length} suburbs: Google takes ${AREAS_MOST}`);
    if (key === 'categories' && (field.extra?.length ?? 0) > EXTRA_MOST) out.push(`fields.categories has ${field.extra.length} extra categories: Google takes ${EXTRA_MOST} beside the main one`);
    if (key === 'categories') out.push(...categoryProblems(field));
    if (key === 'hours' && field.hours.some((day) => !clean(day?.day) || !(day.closed || (clean(day.opens) && clean(day.closes))))) out.push('fields.hours: each day has "day", and "opens" and "closes", or "closed": true');
    if (key === 'description') out.push(...pasteProblems({ id: 'profile-description', paste: [{ label: 'Description', text: field.text }] }).map((line) => `fields.description: ${line.replace(/^.*?paste 1:?\s*/, '')}`));
  }
  return out;
}

/** The site's address with the tracking tag, keeping any query it has. */
export function tagged(url) {
  const text = clean(url);
  if (!text || /[?&]utm_/i.test(text)) return text;
  const [base, hash = ''] = text.split('#');
  return `${base}${base.includes('?') ? '&' : '?'}${LINK_TAG}${hash ? `#${hash}` : ''}`;
}

const tag = (label) => `<span class="tag tone-${label}">${LABELS[label]}</span>`;
const titleHtml = (title, label) => {
  const words = title.split(' ');
  const last = words.pop();
  return `<h3 class="card__title">${words.length ? `${escape(words.join(' '))} ` : ''}<span class="card__end">${escape(last)}${label ? ` ${tag(label)}` : ''}</span></h3>`;
};
const none = (text) => `<div class="paste"><p class="paste__none">${escape(text)}</p></div>`;

/**
 * The categories card's two lists: the ones we recommend (the main one, then the extras), and the ones that might fit,
 * each with why it is there, for the owner to pick from.
 */
export function categoriesHtml(field) {
  const extra = field.extra ?? [];
  const maybe = field.maybe ?? [];
  const parts = ['<p class="label">We recommend</p>', pasteHtml({ label: 'Main category', items: [{ text: field.main }] })];
  if (extra.length) parts.push(pasteHtml({ label: 'Additional categories', items: extra }));
  if (maybe.length) {
    const room = EXTRA_MOST - extra.length;
    const note = maybe.length > room ? `Google takes ${EXTRA_MOST} besides the main one: room for ${room} of these.` : null;
    parts.push('<p class="label setup__group">Might fit: pick the ones you do</p>', pasteHtml({ label: 'Add each one that names work you do', items: maybe, note }));
  }
  return parts.join('');
}

/** One field's card: its title and label, what the label rests on, then the words to copy or what to put there. */
export function fieldHtml(key, field, setup) {
  const [, title, kind, put] = FIELDS.find(([name]) => name === key);
  const basis = field.label === 'inferred' ? `<p class="setup__basis"><strong>Our best guess:</strong> ${escape(clean(field.basis))}</p>` : clean(field.basis) ? `<p class="setup__basis">${escape(clean(field.basis))}</p>` : '';
  const note = clean(field.note) ? `<p class="setup__note">${escape(clean(field.note))}</p>` : '';
  let body;
  if (field.label === 'not-present') body = none(clean(field.put) || put);
  else if (kind === 'answer') {
    const yes = field.answer === 'yes';
    body = `<div class="paste"><p class="paste__text setup__answer">${yes ? 'Yes' : 'No'}</p><p class="paste__note">${yes ? 'Your address shows on Google Maps, and customers can find their way to you.' : 'Google makes a service-area profile: your address is not shown. Google may still ask for it, to verify you.'}</p></div>`;
  } else if (kind === 'categories') {
    body = categoriesHtml(field);
  } else if (kind === 'items') {
    const items = field.items.map((item) => ({ text: item.text, detail: item.detail, note: [key === 'services' ? (item.google ? "Google's own service: tick it" : 'Add it as a custom service') : '', clean(item.note)].filter(Boolean).join('. ') }));
    body = pasteHtml({ label: key === 'areas' ? `${items.length} ${items.length === 1 ? 'suburb' : 'suburbs'}, nearest first` : 'Ready to paste', items });
  } else if (kind === 'hours') body = pasteHtml({ label: 'Day by day', hours: field.hours });
  else {
    const text = key === 'website' ? tagged(field.text) : clean(field.text);
    const website = key === 'website' ? 'The tag on the end shows visits from your profile apart in Google Analytics.' : null;
    body = pasteHtml({ label: 'Ready to paste', text, note: website, ...(key === 'description' ? { limit: DESCRIPTION_MOST } : {}) });
  }
  return `<li class="card" id="field-${key}">${titleHtml(title, field.label)}${basis}<div class="card__paste">${body}</div>${note}</li>`;
}

/** The cards, in Google's order: the fields, then the photos and the verification. */
export function cardsHtml(setup) {
  const cards = FIELDS.filter(([key]) => key !== 'address' || visits(setup)).filter(([key]) => setup.fields[key]).map(([key]) => fieldHtml(key, setup.fields[key], setup));
  cards.push(`<li class="card" id="field-photos">${titleHtml('Photos', 'not-present')}${none(PHOTOS_PUT)}<ul class="setup__list">${PHOTOS_MORE.map((line) => `<li>${escape(line)}</li>`).join('')}</ul></li>`);
  cards.push(`<li class="card" id="field-verify">${titleHtml('Verification', null)}<ol class="steps">${VERIFY.steps.map((line) => `<li>${escape(line)}</li>`).join('')}</ol><p class="sources"><strong>Source.</strong> <a href="${VERIFY.url}" target="_blank" rel="noopener">Google: Verify your business on Google</a></p></li>`);
  return cards;
}

const TITLES = Object.fromEntries([...FIELDS.map(([key, title]) => [key, title]), ['photos', 'Photos'], ['verify', 'Verification']]);
const longDate = (value) => {
  const at = new Date(value ?? Date.now());
  return Number.isNaN(at.getTime()) ? String(value ?? '') : at.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};
const counted = (setup) => Object.fromEntries(Object.keys(LABELS).map((label) => [label, FIELDS.filter(([key]) => (key !== 'address' || visits(setup)) && setup.fields[key]?.label === label).map(([key]) => key)]));

/** setup.html: the profile to create, a card a field. */
export function setupHtml(setup) {
  resetIds();
  const cards = cardsHtml(setup);
  const keys = [...cards.join('').matchAll(/<li class="card" id="field-([a-z_]+)">/g)].map((match) => match[1]);
  const meta = `Everything to enter when you create your profile at <a href="https://business.google.com/add" target="_blank" rel="noopener">business.google.com/add</a>, in the order Google asks for it, from your own site on <strong>${escape(longDate(setup.made_at))}</strong>.`;
  const parts = [coverHtml({ business: clean(setup.business), site: /^https?:\/\//i.test(clean(setup.site)) ? clean(setup.site) : null, eyebrow: 'Google Business Profile set-up', second: 'Your Google profile, ready to fill in', meta })];
  parts.push(`<div class="contents-page"><nav class="contents" aria-label="Contents"><h2 class="contents__title">The fields</h2><ol>${keys.map((key, at) => `<li><a href="#field-${key}"><span class="contents__n">${at + 1}</span><span>${escape(TITLES[key])}</span></a></li>`).join('')}</ol></nav></div>`);
  const intro = [
    'Confirmed: your site states it. Inferred: our best guess, and what it rests on; check it before you paste it. Not present: we had nothing to go on, so the card says what to put there.',
    'Nothing was created on Google: the profile is yours to make.',
  ];
  const body = `<section class="section" id="section-1"><header class="section__open"><span class="section__num">01</span><span class="section__kicker">Your profile</span></header><h2>What to enter, in Google's order</h2><div class="intro">${intro.map((line) => `<p>${escape(line)}</p>`).join('')}</div><ol class="cards">\n${cards.join('\n')}\n</ol></section>`;
  parts.push(`<article class="report">${body}</article>`);
  return page(`${clean(setup.business)}: Google Business Profile set-up`, parts);
}

const maybeCount = (setup) => (setup.fields.categories?.label !== 'not-present' && setup.fields.categories?.maybe?.length) || 0;

/** The chat's summary. */
export function summary(setup) {
  const by = counted(setup);
  const name = (key) => (key === 'visit' ? 'whether customers visit' : TITLES[key].toLowerCase());
  return [
    `${clean(setup.business)} has no Google Business Profile yet. The set-up report lists everything to enter: ${by.confirmed.length} confirmed, ${by.inferred.length} inferred, ${by['not-present'].length + 1} not present.`,
    ...(by.inferred.length ? [`Inferred, to check: ${by.inferred.map(name).join(', ')}.`] : []),
    ...(maybeCount(setup) ? [`Categories: ${1 + (setup.fields.categories.extra?.length ?? 0)} recommended, ${maybeCount(setup)} more that might fit, for the owner to pick.`] : []),
    `Not present, for the owner to add: ${[...by['not-present'].map(name), 'photos'].join(', ')}.`,
    'The report: setup.html in this audit\'s folder (open it in your browser; it prints cleanly). Nothing was created on Google.',
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || !args.includes('--dir')) {
    console.log(HELP);
    process.exit(args.includes('--help') ? 0 : 2);
  }
  const dir = resolve(args[args.indexOf('--dir') + 1]);
  const file = join(dir, 'data/setup.json');
  if (!existsSync(file)) {
    console.error(`gbp-setup: no data/setup.json in ${dir}: the gbp-setup step writes it`);
    process.exit(2);
  }
  let setup;
  try {
    setup = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    console.error(`gbp-setup: data/setup.json is not JSON: ${error.message}`);
    process.exit(1);
  }
  const wrong = validate(setup);
  if (wrong.length) {
    for (const line of wrong) console.error(`gbp-setup: ${line}`);
    process.exit(1);
  }
  writeFileSync(join(dir, 'setup.html'), setupHtml(setup));
  console.log(summary(setup));
}
