#!/usr/bin/env node
/**
 * Drafts the mechanical half of the files every page shares, from what the run already holds, so nobody copies it by
 * hand:
 *
 *   src/content/business.ts   the phone, email, licences, address, social profiles, logo, reviews and enquiry form,
 *                             from capture/inventory.json, plan.json and reviews.json
 *   src/content/data.ts       the menu (the plan's navServices, then the services page, and the links the original's
 *                             header carries to another site for a job other than booking) and the footer's links
 *                             (every page a visitor may want, legal pages included), labelled with the original's link
 *                             words
 *   src/content/related.ts    four cards a page: the plan's pinned pages, then the most relevant others. None for
 *                             home, the contact page or a services page whose cards list every service
 *   src/app/theme.css         the plan's two brand colours as token values, each pair of text and ground at 4.5:1
 *   src/app/layout.tsx        the plan's two typefaces
 *   public/images/<logo>      the plan's logo file
 *
 * The plan step runs it once plan.json passes its check, then checks and settles the draft. In a preview, the menu
 * and the related cards name built pages only, and the footer adds the legal stubs.
 *
 * It is a draft. Each value is copied, not judged: check it against the capture. What a script cannot decide is
 * written as TODO, which is not a value, so the typecheck fails until every one is settled. It prints each TODO and
 * each value to check with its reason, the theme's contrast, and the weights each face has in next/font.
 *
 * Once business.ts exists, the shared files are written: every file is left as it is (a full build carrying on from a
 * preview keeps its design), and it prints the plan's pages that data.ts and related.ts do not name yet. Only the
 * logo is copied again.
 *
 *   node scripts/foundation.mjs [--project <folder>] [--force]     --force writes all five again
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// -- colour ----------------------------------------------------------------------------------------------------

const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const hex = (parts) => `#${parts.map((part) => Math.round(Math.min(255, Math.max(0, part))).toString(16).padStart(2, '0')).join('')}`;
/** `a` with `share` of `b` mixed in. */
export const mix = (a, b, share) => hex(rgb(a).map((part, at) => part + (rgb(b)[at] - part) * share));
const luminance = (colour) => {
  const [r, g, b] = rgb(colour).map((part) => (part / 255 <= 0.03928 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** `colour`, moved toward `toward` a step at a time until it reads at `ratio` on every one of `grounds`. */
export function readable(colour, grounds, toward = '#000000', ratio = 4.5) {
  let out = colour;
  for (let step = 0; step < 40 && grounds.some((ground) => contrast(out, ground) < ratio); step++) out = mix(out, toward, 0.06);
  return out;
}

/** A red, an orange or a yellow: mixed into a dark or a pale ground it gives brown, olive or pink. */
export function warm(colour) {
  const [r, g, b] = rgb(colour).map((part) => part / 255);
  const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
  if (hi - lo < 0.12) return false; // a grey has no hue to speak of
  const hue = hi === r ? (((g - b) / (hi - lo)) % 6) * 60 : hi === g ? ((b - r) / (hi - lo) + 2) * 60 : ((r - g) / (hi - lo) + 4) * 60;
  return (hue + 360) % 360 < 75 || (hue + 360) % 360 > 320;
}

/** The brand's two colours as the theme's token values. */
export function palette(action, accent) {
  // A warm colour stays on what is clicked: the grounds are a grey with a hint of it.
  const tone = warm(action) ? mix('#5c6168', action, 0.2) : action;
  const ink = mix('#10151c', tone, 0.1);
  const muted = mix('#ffffff', tone, 0.04);
  const tintStrong = mix('#ffffff', tone, 0.1);
  const dark = mix('#0c1016', tone, 0.22);
  const onWhite = (colour) => readable(colour, ['#ffffff', muted, tintStrong]);
  const textAction = onWhite(action);
  return {
    '--site-hero-bg': mix('#ffffff', tone, 0.06),
    '--surface-muted': muted,
    '--surface-tint': muted,
    '--surface-tint-strong': tintStrong,
    '--surface-dark': dark,
    '--surface-dark-soft': mix(dark, '#ffffff', 0.06),
    '--surface-dark-hover': mix(dark, '#ffffff', 0.12),
    '--surface-inverse': mix(dark, '#000000', 0.3),
    '--text-primary': ink,
    '--text-secondary': mix(ink, '#ffffff', 0.1),
    '--text-control': ink,
    '--text-muted': onWhite(mix(ink, '#ffffff', 0.3)),
    '--text-subtle': onWhite(mix(ink, '#ffffff', 0.38)),
    '--text-action': textAction,
    '--text-on-dark-muted': readable(mix('#ffffff', dark, 0.16), [dark], '#ffffff'),
    '--text-on-dark-subtle': readable(mix('#ffffff', dark, 0.3), [dark], '#ffffff'),
    '--link': textAction,
    '--link-hover': ink,
    '--border-default': mix('#ffffff', ink, 0.16),
    '--border-strong': mix('#ffffff', ink, 0.3),
    '--border-focus': textAction,
    '--border-on-dark': mix(dark, '#ffffff', 0.18),
    '--border-on-dark-strong': mix(dark, '#ffffff', 0.5),
    '--action-primary': action,
    '--text-on-brand': contrast('#ffffff', action) >= 4.5 ? '#ffffff' : contrast(ink, action) >= 4.5 ? ink : '#000000',
    '--accent': accent,
    '--accent-on-dark': readable(accent, [dark], '#ffffff', 3),
    '--eyebrow-accent': textAction,
    '--focus-ring': `color-mix(in srgb, ${textAction} 55%, transparent)`,
    '--ring-field': `0 0 0 3px color-mix(in srgb, ${textAction} 18%, transparent)`,
  };
}

const SERIF = /serif|fraunces|playfair|lora|merriweather|garamond|bitter|crimson|spectral|newsreader|literata|dm serif|libre baskerville|cormorant/i;
const fallback = (face) => (SERIF.test(face) && !/sans/i.test(face) ? 'Georgia, serif' : 'Arial, sans-serif');

export function themeCss(brand) {
  const tokens = palette(brand.action, brand.accent);
  const lines = Object.entries(tokens).map(([name, value]) => `  ${name}: ${value};`);
  return `/* DRAFT from plan.json's brand, written by \`npm run foundation\`: ${brand.action} for what is clicked, ${brand.accent} as the accent,
   ${brand.headingFont} headings and ${brand.bodyFont} text. Only values change, never names (docs/token-contract.md). Each pair of
   text and ground below was computed to meet 4.5:1; \`npm run check:look\` measures the built pages. Change the
   shapes, weights and sizes to suit the brand. */

[data-site] {
  --font-body: var(--font-sans), '${brand.bodyFont}', ${fallback(brand.bodyFont)};
  --font-heading: var(--font-head), '${brand.headingFont}', ${fallback(brand.headingFont)};
  font-family: var(--font-body);

  --weight-heavy: 600;
  --weight-black: 700;

  --site-heading-tracking: -0.015em;
${lines.join('\n')}

  --radius-s: 4px;
  --radius-m: 8px;
  --radius-l: 12px;
}
`;
}

/** What the drafted theme is and why, with the contrast of its text colours on their grounds. */
export function themeSummary(brand) {
  const tokens = palette(brand.action, brand.accent);
  const light = ['#ffffff', tokens['--surface-muted'], tokens['--surface-tint-strong']];
  const dark = [tokens['--surface-dark']];
  const low = (name, grounds) => Math.min(...grounds.map((ground) => contrast(tokens[name], ground))).toFixed(1);
  return [
    `${brand.action} for what is clicked, ${brand.accent} as the accent; the grounds ${warm(brand.action) ? 'a grey with a hint of the action colour, as it is warm' : 'tinted with the action colour'}.`,
    `Contrast, lowest on a light ground: text-primary ${low('--text-primary', light)}, text-muted ${low('--text-muted', light)}, text-subtle ${low('--text-subtle', light)}, text-action ${low('--text-action', light)};`,
    `text-on-brand ${low('--text-on-brand', [brand.action])} on the button; on dark, text-on-dark-muted ${low('--text-on-dark-muted', dark)}, accent-on-dark ${low('--accent-on-dark', dark)};`,
    `accent ${low('--accent', ['#ffffff'])} on white (decoration: text only at 4.5).`,
    "Not drafted: --site-cta-on-dark and --site-text-on-cta-on-dark, the button on a dark band (the library's white and blue).",
  ].join(' ');
}

/** next/font's weights for each face, from its own list in node_modules; null where that list is not installed. */
export function fontWeights(project, faces) {
  const file = join(project, 'node_modules/next/dist/compiled/@next/font/dist/google/font-data.json');
  if (!existsSync(file)) return null;
  const data = JSON.parse(readFileSync(file, 'utf8'));
  return Object.fromEntries(faces.map((face) => [face, data[face]?.weights ?? null]));
}

/** The weights layout.tsx asks of its `head` and `body` faces. */
export function askedWeights(source) {
  const asked = (role) => {
    const call = new RegExp(`const ${role} = \\w+\\(\\{([^}]*)\\}`).exec(source)?.[1] ?? '';
    const weight = /weight:\s*(\[[^\]]*\]|'[^']*')/.exec(call)?.[1] ?? '';
    return weight.match(/\d+|variable/g) ?? [];
  };
  return { head: asked('head'), body: asked('body') };
}

/** The weights each face has, and any layout.tsx asks for that it lacks: next/font fails the build on one. */
export function fontSummary(weights, asked, brand) {
  const span = (list) => {
    const numbers = list.filter((weight) => /^\d+$/.test(weight)).map(Number);
    const run = numbers.length > 2 && numbers.every((weight, at) => at === 0 || weight - numbers[at - 1] === 100);
    return [run ? `${numbers[0]}-${numbers.at(-1)}` : numbers.join(' '), ...list.filter((weight) => !/^\d+$/.test(weight))].join(' ');
  };
  const faces = [['head', brand.headingFont], ['body', brand.bodyFont]];
  const has = [...new Set(faces.map(([, face]) => face))].map((face) => `${face} ${weights[face] ? span(weights[face]) : '(not a face next/font knows)'}`);
  const lacks = faces.flatMap(([role, face]) => (weights[face] ? asked[role].filter((weight) => !weights[face].includes(weight)).map((weight) => `${face} ${weight}`) : []));
  return `next/font has ${has.join('; ')}.${lacks.length ? ` It asks for ${lacks.join(', ')}, which the build fails on.` : ''}`;
}

/** What business.ts asks of whoever checks it: each TODO, and each value to check, with its reason. */
export function draftNotes(source, { todoOnly = false } = {}) {
  const notes = [];
  let running = false; // a comment on lines of its own runs on from one line to the next
  for (const line of source.split('\n')) {
    const alone = /^\s*\/\/ (.+)$/.exec(line);
    if (alone && !todoOnly) {
      if (running) notes[notes.length - 1] += ` ${alone[1]}`;
      else notes.push(`check: ${alone[1]}`);
      running = true;
      continue;
    }
    running = false;
    const todo = /^\s*(\w+): TODO,(?:\s*\/\/ (.+))?$/.exec(line);
    const check = /^\s*(\w+): .*?,\s*\/\/ (.+)$/.exec(line);
    if (todo) notes.push(`TODO ${todo[1]}${todo[2] ? `: ${todo[2]}` : ''}`);
    else if (check && !todoOnly) notes.push(`check ${check[1]}: ${check[2]}`);
  }
  return notes;
}

// -- facts -----------------------------------------------------------------------------------------------------

const STATES = 'WA|NSW|VIC|QLD|SA|TAS|NT|ACT';
const STREET = 'Road|Rd|Street|St|Avenue|Ave|Drive|Dr|Way|Highway|Hwy|Place|Pl|Court|Ct|Crescent|Cres|Parade|Pde|Terrace|Tce|Boulevard|Blvd|Lane|Ln|Close|Cl|Circuit|Cct|Loop|Rise|Grove|Gr|Square|Mews|Promenade|Esplanade|Walk|Trail|Link|Retreat|Gardens|Entrance|Pass|Bend|Turn|View|Vista|Chase|Ramble|Approach|Heights|Circle';

/** An Australian address as written, in the parts the site keeps. Empty parts where it cannot tell. */
export function parseAddress(text) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').replace(/,?\s*Australia\.?$/i, '').trim();
  const tail = new RegExp(`^(.*?)[,\\s]+(${STATES})[,\\s]*(\\d{4})?$`, 'i').exec(clean);
  if (!tail) return { street: '', suburb: '', state: '', postcode: '' };
  const [, whole, state, postcode = ''] = tail;
  // A post office box is where mail goes, not where the business is: it is the note, never the street.
  const box = /\b(?:P\.?\s?O\.?|G\.?P\.?O\.?|Locked\s+Bag)\s*(?:Box)?\s*\d+\b/i.exec(whole);
  const front = box ? whole.replace(box[0], '').replace(/^[,\s]+|[,\s]+$/g, '').replace(/\s*,\s*,/g, ',') : whole;
  if (box) {
    return { street: '', suburb: front.trim(), state: state.toUpperCase(), postcode, note: box[0].replace(/\s+/g, ' ') };
  }
  const split = new RegExp(`^(.*\\b(?:${STREET})\\b\\.?)[,\\s]+(.+)$`, 'i').exec(front) ?? /^(.*),\s*([^,]+)$/.exec(front);
  return split
    ? { street: split[1].replace(/,$/, '').trim(), suburb: split[2].replace(/^,/, '').trim(), state: state.toUpperCase(), postcode }
    : { street: '', suburb: front.trim(), state: state.toUpperCase(), postcode };
}

/** A vector image's size as its markup gives it: `width` and `height`, else the `viewBox`. Zeros where it gives neither. */
export function svgSize(markup) {
  const tag = /<svg\b[^>]*>/i.exec(String(markup ?? ''))?.[0] ?? '';
  const attr = (name) => Number.parseFloat(new RegExp(`\\s${name}=["']([\\d.]+)(?:px)?["']`, 'i').exec(tag)?.[1] ?? '');
  const box = /\sviewBox=["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i.exec(tag);
  const [width, height] = [attr('width') || Number(box?.[1] ?? 0), attr('height') || Number(box?.[2] ?? 0)];
  return { width: Math.round(width) || 0, height: Math.round(height) || 0 };
}

/** The business's own mailbox before a person's: `office@` and its like, else the first found. */
export function mainEmail(emails) {
  const list = emails.map((entry) => (typeof entry === 'string' ? entry : entry.email)).filter(Boolean);
  return list.find((email) => /^(info|office|admin|hello|enquir(y|ies)|contact|sales|mail|reception|accounts?|quotes?|bookings?)@/i.test(email)) ?? list[0];
}

export function phoneHref(number) {
  const digits = String(number).replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return `tel:${digits}`;
  if (/^(13|18)/.test(digits)) return `tel:${digits}`;
  return digits.startsWith('0') ? `tel:+61${digits.slice(1)}` : `tel:${digits}`;
}

const TYPES = { text: 'text', email: 'email', tel: 'tel', textarea: 'textarea', select: 'select', checkbox: 'checkbox', radio: 'radio', file: 'file', date: 'date', time: 'time', 'datetime-local': 'datetime', number: 'text', url: 'text', search: 'text' };
const AUTO = { email: 'email', tel: 'tel' };

/** A link to a business's own profile, not to the network's front door or a share button (twitter.com/home). */
export function isProfile(address) {
  try {
    const path = new URL(address).pathname.replace(/\/+$/, '');
    return path !== '' && !/^\/(home|login|signup|share|sharer|sharer\.php|intent|explore)(\/|$)/i.test(path);
  } catch {
    return false;
  }
}

/** A captured form's fields in the shape the enquiry form takes. Hidden fields, buttons and CAPTCHAs are left out. */
export function formFields(form) {
  const used = new Set();
  return (form?.fields ?? [])
    .filter((field) => TYPES[field.type] && !/captcha|honeypot|^g-recaptcha/i.test(`${field.name} ${field.label}`))
    .map((field) => {
      const label = String(field.label || field.placeholder || field.name || '').replace(/\s*\((required|optional)\)\s*$/i, '').replace(/\s*\*+\s*$/, '').trim();
      let name = (field.name || label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'field';
      while (used.has(name)) name += '-2';
      used.add(name);
      // A plain text field that asks for a phone number or an email takes that keyboard on a phone.
      const asks = `${field.name} ${label}`;
      const type = TYPES[field.type] === 'text' && /\b(phone|mobile|tel)\b/i.test(asks) ? 'tel' : TYPES[field.type] === 'text' && /\be-?mail\b/i.test(asks) ? 'email' : TYPES[field.type];
      const multi = type === 'checkbox' && (field.options?.length ?? 0) > 1;
      return {
        name,
        label,
        type: multi ? 'checkboxes' : type,
        ...(field.required ? { required: true } : {}),
        ...(field.options?.length && ['select', 'radio', 'checkboxes'].includes(multi ? 'checkboxes' : type) ? { options: field.options } : {}),
        ...(AUTO[type] ? { autoComplete: AUTO[type] } : /name/i.test(label) && type === 'text' ? { autoComplete: 'name' } : {}),
      };
    });
}

const SHORT_FORM = [
  { name: 'name', label: 'Name', type: 'text', required: true, autoComplete: 'name', half: true },
  { name: 'phone', label: 'Phone', type: 'tel', required: true, autoComplete: 'tel', half: true },
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
  { name: 'message', label: 'Message', type: 'textarea', required: true },
];

const NETWORKS = { facebook: 'facebook', instagram: 'instagram', youtube: 'youtube', x: 'x', twitter: 'x', linkedin: 'linkedin', tiktok: 'tiktok' };
const quote = (value) => {
  const text = String(value).replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
  return text.includes("'") && !text.includes('"') ? `"${text}"` : `'${text.replace(/'/g, "\\'")}'`;
};
const literal = (value, indent = '  ') => {
  if (Array.isArray(value)) return `[${value.map((item) => literal(item, indent)).join(', ')}]`;
  if (value && typeof value === 'object') return `{ ${Object.entries(value).map(([key, item]) => `${/^[a-z_$][\w$]*$/i.test(key) ? key : quote(key)}: ${literal(item, indent)}`).join(', ')} }`;
  return typeof value === 'string' ? quote(value) : String(value);
};

/**
 * A Google profile's reviews link without the map pin's coordinates, which can give away a street address the business
 * does not publish: the path's `@<lat>,<lng>,<zoom>`, and the `!3d<lat>!4d<lng>` pair in its `data=`, each message
 * around that pair counted down to match. Any other link is kept as it is.
 */
export function reviewsLink(url) {
  let link;
  try {
    link = new URL(url);
  } catch {
    return url;
  }
  if (!/(^|\.)google\.[a-z.]+$/.test(link.hostname)) return url;
  // `data=` is a flat list of `!<field><type><value>`; a message (`m`) holds the next <value> entries, nested ones too.
  const parse = (tokens, at, count) => {
    const nodes = [];
    while (at < tokens.length && nodes.reduce((sum, node) => sum + node.size, 0) < count) {
      const token = tokens[at++];
      const message = /^(\d+)m(\d+)$/.exec(token);
      if (!message) nodes.push({ token, size: 1 });
      else {
        const [children, next] = parse(tokens, at, Number(message[2]));
        at = next;
        nodes.push({ field: message[1], children, size: 1 + children.reduce((sum, node) => sum + node.size, 0) });
      }
    }
    return [nodes, at];
  };
  const isPin = (node) => node.children?.length === 2 && /^3d/.test(node.children[0].token ?? '') && /^4d/.test(node.children[1].token ?? '');
  const write = (nodes) =>
    nodes
      .filter((node) => !isPin(node))
      .map((node) => {
        if (!node.children) return `!${node.token}`;
        const inner = write(node.children);
        return `!${node.field}m${inner.split('!').length - 1}${inner}`;
      })
      .join('');
  const segments = link.pathname
    .split('/')
    .filter((segment) => !/^@-?\d+(\.\d+)?,-?\d+(\.\d+)?(,[\d.]+[a-z]+)?$/i.test(segment))
    .map((segment) => {
      if (!segment.startsWith('data=')) return segment;
      const tokens = segment.slice('data='.length).split('!').slice(1);
      return `data=${write(parse(tokens, 0, Infinity)[0])}`;
    });
  for (const key of ['ll', 'sll']) link.searchParams.delete(key);
  return `${link.origin}${segments.join('/')}${link.search}${link.hash}`;
}

/** business.ts as a draft. `facts` is what the caller read: the plan, the inventory, the reviews and the logo's size. */
export function businessTs({ plan, inventory, reviews, logo }) {
  const site = new URL(plan.site);
  const phones = inventory.contact?.phones ?? [];
  const emails = inventory.contact?.emails ?? [];
  const addresses = inventory.contact?.addresses ?? [];
  const written = typeof addresses[0] === 'string' ? addresses[0] : (addresses[0]?.address ?? addresses[0]?.text ?? '');
  const address = parseAddress(written);
  const place = [address.street, address.suburb, address.state, address.postcode].filter(Boolean).join(' ');
  const social = {};
  for (const entry of inventory.socials ?? []) {
    const key = NETWORKS[String(entry.network ?? '').toLowerCase()];
    if (key && !social[key] && isProfile(entry.url)) social[key] = entry.url;
  }
  // The form the plan gives the enquiry band: the first form a job with a place covers. No form: the short one.
  const covered = (plan.jobs ?? []).filter((job) => job.new).flatMap((job) => job.covers ?? []).map((ref) => /^forms\[(\d+)\]$/.exec(ref)?.[1]).filter(Boolean);
  const form = (inventory.forms ?? [])[Number(covered[0] ?? 0)];
  const fields = form ? formFields(form) : [];
  const licences = inventory.contact?.licences ?? [];
  const note = (text) => ` // ${text}`;
  const out = [
    "import type { Business } from '@/lib/business';",
    '',
    '/**',
    ' * DRAFT, written by `npm run foundation` from capture/inventory.json, plan.json and reviews.json. Every value is',
    ' * copied, not judged: check each against the capture. A line that says TODO is not a value, so the typecheck',
    ' * fails until it is settled. Delete this note when the file is checked.',
    ' */',
    'export const business: Business = {',
    `  slug: ${quote(site.hostname.replace(/^www\./, '').replace(/\./g, '-'))},`,
    `  name: TODO,${note("the business's name, as it writes it")}`,
    `  url: ${quote(plan.site)},`,
    phones[0] ? `  phone: ${quote(phones[0].number)},\n  phoneHref: ${quote(phoneHref(phones[0].number))},` : `  phone: TODO,${note('no phone number in the inventory')}\n  phoneHref: TODO,`,
    ...(phones.length > 1 ? [`  // The inventory has ${phones.length} numbers (${phones.map((phone) => phone.number).join(', ')}): the first is used. Which is the main one? More than one line: \`phones\`.`] : []),
    ...(emails[0] ? [`  email: ${quote(mainEmail(emails))},`] : []),
    ...(emails.length > 1 ? [`  // The inventory has ${emails.length} emails (${emails.map((entry) => entry.email).join(', ')}): the business's own mailbox is used where one is named, else the first.`] : []),
    ...(licences.length
      ? [`  licences: ${literal(licences.map(({ label, number }) => (label ? { label, number } : { number })))},${note(`as written: ${licences.map((entry) => `"${entry.as_written?.[0] ?? entry.number}"`).join('; ')}. Keep each that is the business's own, its label in the site's words; delete the rest`)}`]
      : []),
    `  bookingUrl: TODO,${note("the main thing a visitor does: a booking system's address where the site has one, else '/<contact page>/#enquiry'")}`,
    `  bookingAction: TODO,${note("{ label: 'Get a quote', icon: 'quote', callFirst: true, barLabel: 'Quote' } for a trade; 'calendar' for a booking system")}`,
    `  address: ${literal(address)},${note(written ? `as written: "${written}". Check the split` : 'the inventory found no street address: fill it from the capture, or leave the parts empty where the site shows none')}`,
    ...(place ? [`  mapEmbed: ${quote(`https://maps.google.com/maps?q=${encodeURIComponent(place)}&t=m&z=14&output=embed&iwloc=near`)},`, `  mapLink: ${quote(`https://maps.google.com/?q=${encodeURIComponent(place).replace(/%20/g, '+')}`)},`] : []),
    `  hours: TODO,${note('from the capture, in the shape OpeningHours takes; [] where the site shows none')}`,
    "  timeZone: 'Australia/Perth', // change for a business elsewhere",
    ...(Object.keys(social).length ? [`  social: ${literal(social)},`] : []),
    `  logo: ${literal(logo)},`,
    `  schemaType: TODO,${note("the schema.org type that fits: 'Plumber', 'Electrician', 'HomeAndConstructionBusiness', 'LocalBusiness' ...")}`,
    `  regulatedHealth: ${Boolean(plan.regulatedHealth)},`,
  ];
  if (reviews && !plan.regulatedHealth) {
    out.push('  // Google reviews, word for word as collected (reviews.json). An `about: TODO` is followed by what the review is about,', "  // in its own words: make it the service or category pages that is, read one by one, or delete it where no page is.", '  reviews: {', `    rating: ${reviews.rating},`, `    count: ${reviews.count},`, `    url: ${quote(reviewsLink(reviews.url))},`, '    fiveStar: [');
    for (const review of reviews.fiveStar ?? []) {
      // reviews.json gives a review's subject in its own words; its pages are the plan's to name.
      const said = typeof review.about === 'string' ? review.about.replace(/\s+/g, ' ').trim() : '';
      const about = said ? `, about: TODO, }, // ${said}` : `${review.about?.length ? `, about: ${literal(review.about)}` : ''} },`;
      out.push(`      { author: ${quote(review.author)}, date: ${quote(review.date)}, text: ${quote(review.text)}${about}`);
    }
    out.push('    ],', '  },');
  }
  out.push('  enquiryForm: {');
  out.push(form ? `    // The original's form on ${(form.pages ?? []).slice(0, 2).join(', ')}, field for field. Check labels, order and required marks; add the plan's other fields.` : '    // The original has no form: the short one.');
  out.push('    fields: [');
  for (const field of form ? fields : SHORT_FORM) out.push(`      ${literal(field)},`);
  out.push('    ],', `    submitLabel: ${quote(form?.submit?.trim() || 'Send enquiry')},`, '  },', '};', '');
  return out.join('\n');
}

const importName = (face) => face.trim().replace(/\s+/g, '_');

/** layout.tsx with the plan's two faces in place of whichever two it loads. */
export function layoutWithFonts(source, brand) {
  const head = importName(brand.headingFont);
  const body = importName(brand.bodyFont);
  const names = head === body ? head : `${head}, ${body}`;
  return source
    .replace(/import \{[^}]+\} from 'next\/font\/google';/, `import { ${names} } from 'next/font/google';`)
    .replace(/const head = \w+\(/, `const head = ${head}(`)
    .replace(/const body = \w+\(/, `const body = ${body}(`);
}

// -- the menu, the footer and the related block -----------------------------------------------------------------

/** An address as a path to compare: no host, no query, no trailing slash. */
export function pathKey(address) {
  try {
    return decodeURI(new URL(address, 'https://site.invalid').pathname).replace(/\/+$/, '') || '/';
  } catch {
    return String(address).replace(/[?#].*$/, '').replace(/\/+$/, '') || '/';
  }
}
const lastPart = (path) => pathKey(path).split('/').pop().replace(/\.\w+$/, '');
const folderOf = (path) => {
  const parts = pathKey(path).split('/').filter(Boolean);
  return parts.length >= 2 ? parts[0] : '';
};

/** Link words as a menu shows them: an all-capitals label in sentence case. */
export function tidyLabel(text) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').replace(/[\s:»›→>]+$/, '').trim();
  if (/[a-z]/.test(clean) || !/[A-Z]/.test(clean)) return clean;
  return (clean.charAt(0) + clean.slice(1).toLowerCase()).replace(/\bfaq(s?)\b/gi, 'FAQ$1');
}

const GENERIC = /^(\(no text\)|read more|learn more|more|more info|find out more|see more|view more|view all|click here|here|go)$/i;
/** A capture line that is one link: its role (`[li]`, `[li, hidden]`), its words, then `-> address`. */
const LINK_LINE = /^(?:\[[^\]]+\] )?(.+?) -> (\S+)$/;

/**
 * The words the original links each of its own pages with, in the order first met: path -> words. `texts` are the
 * capture's text files (shared.txt first, so the menu's words win), `host` the original's.
 */
export function linkWords(texts, host) {
  const words = new Map();
  let home = false;
  for (const text of texts) {
    for (const line of String(text ?? '').split('\n')) {
      const match = LINK_LINE.exec(line.trim());
      if (!match) continue;
      let url;
      try {
        url = new URL(match[2]);
      } catch {
        continue;
      }
      if (!/^https?:$/.test(url.protocol) || url.hostname.replace(/^www\./, '') !== host) continue;
      const label = tidyLabel(match[1]);
      const key = pathKey(url.pathname);
      if (key === '/' && /^home$/i.test(label)) home = true;
      if (!label || label.length > 40 || GENERIC.test(label) || words.has(key)) continue;
      words.set(key, label);
    }
  }
  return { words, home };
}

const SOCIAL = /(^|\.)(facebook|instagram|youtube|twitter|x|linkedin|tiktok|pinterest)\.com$|(^|\.)youtu\.be$/i;
const BOOKING = /\b(book|booking|bookings|appointments?|reserv\w*)\b/i;

/**
 * The links the original's header carries to another site for a job other than booking (an online store, gift
 * cards), in its order: `{ label, href }`. Booking is the header's button, and a social profile the footer's.
 */
export function headerLinks(text, host) {
  const links = [];
  let header = false;
  for (const line of String(text ?? '').split('\n')) {
    const section = /^--- (\w+) ---$/.exec(line.trim());
    if (section) header = section[1] === 'header';
    const match = header && LINK_LINE.exec(line.trim());
    if (!match) continue;
    let url;
    try {
      url = new URL(match[2]);
    } catch {
      continue;
    }
    const label = tidyLabel(match[1]);
    if (!/^https?:$/.test(url.protocol) || url.hostname.replace(/^www\./, '') === host || SOCIAL.test(url.hostname)) continue;
    if (!label || label.length > 40 || GENERIC.test(label) || BOOKING.test(label) || links.some((link) => link.href === match[2])) continue;
    links.push({ label, href: match[2] });
  }
  return links;
}

// By the last part of a page's path, or its label written as one.
const LEGAL = /(^|-)(privacy|terms|disclaimer|accessibility|refunds?|returns)(-|$)|polic(y|ies)|^legal(-|$)/i;
const CONTACT = /^(contact(-?(us|me))?|get-in-touch|enquir(e|y|ies))$/i;
const HUB = /^(our-)?(services|treatments|therapies|what-we-do)$/i;
const slug = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/**
 * The plan's pages, each with what the menu, the footer and the related block need: its label, and whether it is the
 * contact page, the services page (`hub`), a legal page or a page of a group; and the original's header links to
 * other sites (`outside`). `capture` holds site-map.json (`map`) and the text files the original's link words come
 * from (`texts`: shared.txt, then the home page's).
 */
export function sitePages(plan, { map = null, texts = [] } = {}) {
  const host = new URL(plan.site).hostname.replace(/^www\./, '');
  const { words, home } = linkWords(texts.slice(0, 1), host);
  const more = linkWords(texts.slice(1), host).words;
  const records = new Map();
  for (const record of map?.pages ?? []) for (const address of [record.url, record.servedAt].filter(Boolean)) records.set(pathKey(address), record);
  const menuOrder = [...words.keys()];
  // A title's own part, not the one most titles carry (the business's name).
  const parts = (title) => String(title ?? '').split(/\s+[|–—-]\s+/).map((part) => part.trim()).filter(Boolean);
  const carried = new Map();
  for (const record of map?.pages ?? []) for (const part of new Set(parts(record.title))) carried.set(part, (carried.get(part) ?? 0) + 1);
  const titleOf = (record) => parts(record?.title).find((part) => carried.get(part) <= Math.max(2, (map?.pages ?? []).length * 0.3)) ?? '';
  const pages = (plan.pages ?? []).filter((page) => typeof page.path === 'string').map((page, at) => {
    const key = pathKey(page.path);
    const record = records.get(key) ?? (page.from ?? []).map((address) => records.get(pathKey(address))).find(Boolean);
    const fromPath = lastPart(page.path).replace(/[-_]+/g, ' ');
    const label = page.name || words.get(key) || more.get(key) || titleOf(records.get(key)) || (fromPath ? fromPath.charAt(0).toUpperCase() + fromPath.slice(1) : 'Home');
    return {
      path: page.path,
      kind: page.kind,
      stub: Boolean(page.stub),
      blocks: page.blocks ?? [],
      at,
      label,
      group: Boolean(record?.group),
      isNew: !records.has(key),
      menu: menuOrder.indexOf(key),
      contact: page.kind === 'page' && CONTACT.test(lastPart(page.path)),
      legal: page.kind === 'page' && (LEGAL.test(lastPart(page.path)) || LEGAL.test(slug(label))),
    };
  });
  const services = pages.filter((page) => page.kind === 'service');
  for (const page of pages) {
    const under = services.filter((service) => pathKey(service.path).startsWith(`${pathKey(page.path)}/`)).length;
    page.hub = page.kind === 'page' && !page.contact && (HUB.test(lastPart(page.path)) || under >= 2);
  }
  return { pages, home, outside: headerLinks(texts.find((text) => /^--- header ---$/m.test(text ?? '')), host) };
}

const navLink = (page) => ({ label: page.label, href: page.path });
const lower = (label) => label.split(' ').map((word) => (/^[A-Z0-9&'’-]{2,}$/.test(word) ? word : word.charAt(0).toLowerCase() + word.slice(1))).join(' ');

/**
 * The menu: the plan's navServices, then the services page; the other pages the original's menu links, in its order;
 * the original's header links to another site, unless the menu names that job already; contact last.
 */
export function menuDraft({ pages, home, outside = [] }, plan) {
  const shown = pages.filter((page) => !page.stub && !page.group);
  const find = (path) => shown.find((page) => pathKey(page.path) === pathKey(path));
  const hub = shown.find((page) => page.hub);
  const listed = (plan.navServices ?? []).map(find).filter(Boolean);
  const nav = home ? [{ label: 'Home', href: '/' }] : [];
  if (listed.length) nav.push({ label: hub?.label ?? 'Services', href: hub?.path ?? '#services', items: [...listed.map(navLink), ...(hub ? [{ label: `All ${lower(hub.label)}`, href: hub.path }] : [])] });
  else if (hub) nav.push(navLink(hub));
  const top = shown.filter((page) => page.kind === 'page' && !listed.includes(page) && !page.hub && !page.contact && !page.legal && (page.menu !== -1 || page.isNew));
  top.sort((a, b) => (a.menu === -1 ? Infinity : a.menu) - (b.menu === -1 ? Infinity : b.menu) || a.at - b.at);
  const contact = shown.filter((page) => page.contact).map(navLink);
  nav.push(...top.map(navLink));
  const named = new Set([...nav, ...contact].flatMap((item) => [item, ...(item.items ?? [])]).map((item) => slug(item.label)));
  nav.push(...outside.filter((link) => !named.has(slug(link.label))), ...contact);
  return nav;
}

/** The footer's links: every service, navServices first, then every other page, home first, contact and the legal pages last. */
export function footerDraft({ pages }, plan, nav) {
  // In a preview, a stub is linked only where it is a legal page.
  const shown = pages.filter((page) => !page.group && (!page.stub || page.legal));
  const navAt = (page) => {
    const at = nav.findIndex((item) => item.href === page.path);
    return at === -1 ? Infinity : at;
  };
  const find = (path) => shown.find((page) => !page.stub && pathKey(page.path) === pathKey(path));
  const listed = (plan.navServices ?? []).map(find).filter(Boolean);
  const services = [...new Set([...listed, ...shown.filter((page) => page.kind === 'service' && !page.stub)])];
  const hub = shown.find((page) => page.hub);
  const others = shown.filter((page) => !services.includes(page) && !(services.length && page === hub));
  const last = (page) => (page.kind === 'home' ? 0 : page.legal ? 3 : page.contact ? 2 : 1);
  others.sort((a, b) => last(a) - last(b) || navAt(a) - navAt(b) || a.at - b.at);
  const columns = [];
  if (services.length) columns.push({ label: hub?.label ?? 'Services', links: [...services.map(navLink), ...(hub ? [{ label: `All ${lower(hub.label)}`, href: hub.path }] : [])] });
  columns.push({ label: null, links: others.map((page) => (page.kind === 'home' ? { label: 'Home', href: page.path } : navLink(page))) });
  return columns;
}

const wordSet = (text) => new Set(String(text ?? '').toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);

/**
 * The related block's plan: four cards a page, the plan's pinned pages first, then the pages that share its folder or
 * its words, the menu's services before other services, then the hub and the other pages; contact and legal pages
 * last. None for home, the contact page or a services page whose cards list every service. Built pages only.
 */
export function relatedDraft({ pages }, plan) {
  const linkable = pages.filter((page) => !page.stub && page.kind !== 'home');
  const find = (path) => linkable.find((page) => pathKey(page.path) === pathKey(path));
  const pinned = [...new Set((plan.pinned ?? []).map(find).filter(Boolean))];
  const nav = (plan.navServices ?? []).map(pathKey);
  const tier = (page) => (nav.includes(pathKey(page.path)) ? 0 : page.kind === 'service' ? 1 : page.hub ? 2 : 3);
  const rank = (page) => tier(page) * 10000 + (tier(page) === 0 ? nav.indexOf(pathKey(page.path)) : page.at);
  // A word most pages carry (the trade, the town) tells nothing.
  const carried = new Map();
  const own = new Map(linkable.map((page) => [page, wordSet(`${page.label} ${page.path}`)]));
  for (const set of own.values()) for (const word of set) carried.set(word, (carried.get(word) ?? 0) + 1);
  const score = (page, other) => {
    const shared = [...own.get(page)].filter((word) => own.get(other).has(word) && carried.get(word) <= Math.max(2, linkable.length / 2)).length;
    return (folderOf(page.path) && folderOf(page.path) === folderOf(other.path) ? 3 : 0) + 2 * Math.min(shared, 3);
  };
  const by = {};
  const none = [];
  for (const page of linkable) {
    const skip = page.contact ? 'the contact page' : page.hub && page.blocks.includes('cards') ? 'its cards list every service' : null;
    if (skip) {
      none.push(`${page.path} (${skip})`);
      continue;
    }
    const rest = linkable
      .filter((other) => other !== page && !pinned.includes(other))
      .map((other) => ({ other, late: other.contact || other.legal ? 1 : 0, score: score(page, other) }))
      .sort((a, b) => a.late - b.late || b.score - a.score || rank(a.other) - rank(b.other))
      .map((entry) => entry.other);
    by[page.path] = [...pinned.filter((other) => other !== page), ...rest].slice(0, 4).map((other) => other.path);
  }
  const topics = Object.fromEntries([...new Set(Object.values(by).flat())].map((path) => [path, lower(find(path).label).replace(/ and /gi, ' & ')]));
  return { topics, by, none };
}

const objectLines = (entries, indent) => entries.map(([key, value]) => `${indent}${quote(key)}: ${literal(value)},`);

/** data.ts as a draft: the menu and the footer's links copied, and what needs the business's words left as TODO. */
export function dataTs({ nav, columns, hub, social, badges, signup, licences = 0 }) {
  const linkLine = (link, indent) => `${indent}{ label: ${quote(link.label)}, href: ${quote(link.href)} },`;
  const out = [
    "import { defineSite, type SiteSettings } from '@/lib/site-content';",
    '',
    "import { business } from './business';",
    "import { related } from './related';",
    '',
    '/**',
    ' * DRAFT, written by `npm run foundation` from plan.json and the capture. The menu and the footer\'s links are',
    " * copied, not judged: check each against the original's. A line that says TODO is not a value, so the typecheck",
    ' * fails until it is settled. Delete this note when the file is checked.',
    ' */',
    'const settings: SiteSettings = {',
    "  // The plan's navServices, then the services page; then the other pages the original's menu links, in its order, contact last. Each label is the original's link words, else the page's name or title: short, saying where it goes.",
    '  nav: [',
  ];
  for (const item of nav) {
    if (/^https?:/.test(item.href)) out.push("    // The original's header links here for a job other than booking: keep a way in as easy to find, or say why not in plan.json's owner.");
    if (!item.items) {
      out.push(linkLine(item, '    '));
      continue;
    }
    out.push('    {', `      label: ${quote(item.label)},`, `      href: ${quote(item.href)},`, '      items: [', ...item.items.map((link) => linkLine(link, '        ')), '      ],', '    },');
  }
  out.push(
    '  ],',
    '  footer: {',
    "    blurb: TODO, // what the business does and where, in a sentence or two of its own facts",
    '    // Every page a visitor may want, legal pages included. In a preview, the built pages and the legal stubs.',
    '    columns: [',
  );
  for (const column of columns) {
    out.push('      {', column.label ? `        label: ${quote(column.label)},` : "        label: TODO, // this column's heading, in the site's words (\"The clinic\", \"Company\")", '        links: [', ...column.links.map((link) => linkLine(link, '          ')), '        ],', '      },');
  }
  out.push('    ],');
  if (social) out.push("    social: true, // the inventory's social profiles: business.ts lists them");
  if (badges) out.push(`    // photos.txt has ${badges} badge${badges === 1 ? '' : 's'}: footer.badges, and enquiry.badges where the original shows them by its form.`);
  if (signup) out.push("    // The plan places a newsletter sign-up: footer.signup, in the original's words.");
  out.push(
    '  },',
    '  services: {',
    `    kicker: TODO, // the trust line over every service page's h1: the business's strongest reason to trust it that is true of every service${licences ? ", such as a licence in business.ts's licences" : ''}`,
    ...(hub ? [`    crumb: { name: ${quote(hub.label)}, path: ${quote(hub.path)} },`] : []),
    '  },',
    '  panel: {',
    "    title: TODO, // the call panel's heading, beside a page's words (\"Talk to a plumber\")",
    '  },',
    '  enquiry: {',
    "    title: TODO, // the enquiry band's invitation on a fixed page; a service page's is \"Ask us about <its menuLabel>\"",
    "    text: TODO, // the line under it: what the form asks for, and no promise the original does not make",
    '  },',
    '};',
    '',
    'export const site = defineSite({ business, settings, related });',
    '',
  );
  return out.join('\n');
}

/** related.ts as a draft. */
export function relatedTs({ topics, by, none }) {
  return [
    "import type { RelatedSettings } from '@/lib/site-content';",
    '',
    '/** DRAFT, written by `npm run foundation` from plan.json. Delete this note when the file is checked. */',
    'export const related: RelatedSettings = {',
    "  // Each card's page, by its menu label in lower case: the block's heading lists them (\"Hot water systems, gas fitting and the team\"). A name keeps its capitals.",
    '  topics: {',
    ...objectLines(Object.entries(topics), '    '),
    '  },',
    "  // Four cards a page: the plan's pinned pages, then those sharing its folder or words, the menu's services first.",
    `  // None for home${none.length ? `, ${none.join(', ')}` : ''}: give none to a page whose own cards list every service.`,
    '  by: {',
    ...objectLines(Object.entries(by), '    '),
    '  },',
    '};',
    '',
  ].join('\n');
}

/** The menu, the footer and the related block, drafted from the plan and the capture in `project`. */
export function sharedDraft(project, plan, inventory) {
  const at = (...parts) => join(project, ...parts);
  const text = (file) => (existsSync(at(file)) ? readFileSync(at(file), 'utf8') : '');
  const map = existsSync(at('capture/site-map.json')) ? JSON.parse(text('capture/site-map.json')) : null;
  const homeFile = (map?.pages ?? []).find((record) => pathKey(record.url) === '/')?.file;
  const site = sitePages(plan, { map, texts: [text('capture/shared.txt'), homeFile ? text(`capture/${homeFile}`) : ''] });
  const nav = menuDraft(site, plan);
  const columns = footerDraft(site, plan, nav);
  const related = relatedDraft(site, plan);
  const badges = text('photos.txt').split('\n').filter((line) => line.split(' | ')[2]?.trim() === 'badge').length;
  const signup = (plan.jobs ?? []).some((job) => job.new && /newsletter|sign[- ]?up|subscribe/i.test(`${job.job} ${job.new}`));
  return {
    data: dataTs({
      nav,
      columns,
      hub: site.pages.find((page) => page.hub && !page.stub),
      social: (inventory.socials ?? []).some((entry) => NETWORKS[String(entry.network ?? '').toLowerCase()] && isProfile(entry.url)),
      badges,
      signup,
      licences: (inventory.contact?.licences ?? []).length,
    }),
    related: relatedTs(related),
    linked: [...new Set(columns.flatMap((column) => column.links.map((link) => link.href)))],
    carded: Object.keys(related.by),
  };
}

/** The paths `source` does not name, quoted as a path is. */
export const unnamed = (source, paths) => paths.filter((path) => !source.includes(`'${path}'`) && !source.includes(`"${path}"`));

/** Drafts the shared files in `project`. Returns what it wrote, the logo and the TODO lines left, or `missing`. */
export function draft(project, { force = false } = {}) {
  const at = (...parts) => join(project, ...parts);
  const read = (file) => JSON.parse(readFileSync(at(file), 'utf8'));
  const missing = ['plan.json', 'capture/inventory.json'].find((file) => !existsSync(at(file)));
  if (missing) return { missing };
  const plan = read('plan.json');
  const wrote = [];

  // The logo.
  const logoFile = basename(plan.brand.logo);
  mkdirSync(at('public/images'), { recursive: true });
  if (existsSync(at(plan.brand.logo))) copyFileSync(at(plan.brand.logo), at('public/images', logoFile));
  const images = existsSync(at('capture/images.json')) ? Object.values(read('capture/images.json')) : [];
  const found = images.find((image) => image.file === logoFile) ?? {};
  // The capture does not measure a vector image: its own markup says how big it is.
  const size = found.width || !/\.svg$/i.test(logoFile) || !existsSync(at(plan.brand.logo)) ? found : svgSize(readFileSync(at(plan.brand.logo), 'utf8'));
  const logo = { src: `/images/${logoFile}`, width: size.width ?? 0, height: size.height ?? 0 };

  const kept = existsSync(at('src/content/business.ts')) && !force;
  const inventory = read('capture/inventory.json');
  const shared = sharedDraft(project, plan, inventory);
  if (!kept) {
    mkdirSync(at('src/content'), { recursive: true });
    writeFileSync(at('src/content/business.ts'), businessTs({ plan, inventory, reviews: existsSync(at('reviews.json')) ? read('reviews.json') : null, logo }));
    writeFileSync(at('src/content/data.ts'), shared.data);
    writeFileSync(at('src/content/related.ts'), shared.related);
    wrote.push('src/content/business.ts', 'src/content/data.ts', 'src/content/related.ts');
    writeFileSync(at('src/app/theme.css'), themeCss(plan.brand));
    wrote.push('src/app/theme.css');
    if (existsSync(at('src/app/layout.tsx'))) {
      writeFileSync(at('src/app/layout.tsx'), layoutWithFonts(readFileSync(at('src/app/layout.tsx'), 'utf8'), plan.brand));
      wrote.push('src/app/layout.tsx');
    }
  }
  // Each content file's TODOs and values to check; once written, its TODOs alone, and the plan's pages it does not name.
  const files = ['business.ts', 'data.ts', 'related.ts'].map((name) => {
    const source = existsSync(at('src/content', name)) ? readFileSync(at('src/content', name), 'utf8') : '';
    const left = !kept ? [] : name === 'data.ts' ? unnamed(source, shared.linked) : name === 'related.ts' ? unnamed(source, shared.carded) : [];
    return { name, todo: (source.match(/: TODO,/g) ?? []).length, notes: draftNotes(source, { todoOnly: kept }), unnamed: source ? left : [] };
  });
  const weights = !kept && wrote.includes('src/app/layout.tsx') ? fontWeights(project, [plan.brand.headingFont, plan.brand.bodyFont]) : null;
  const fonts = weights ? fontSummary(weights, askedWeights(readFileSync(at('src/app/layout.tsx'), 'utf8')), plan.brand) : null;
  return { wrote, kept, logo: logoFile, sized: Boolean(size.width), files, theme: kept ? null : themeSummary(plan.brand), fonts };
}

/** What a person reads of one content file: its TODOs, what to check, and the plan's pages it does not name yet. */
export function fileReport({ name, todo, notes, unnamed: left }) {
  const head = todo ? `${name}: ${todo} TODO to settle (the typecheck fails until each is)` : `${name}: no TODO left`;
  const missing = !left.length ? '' : name === 'related.ts' ? `. No cards yet for ${left.join(', ')}` : `. It links none of ${left.join(', ')}: the menu and the footer may want them`;
  const tail = notes.length ? (missing ? '. To check:' : ', and what to check:') : '.';
  return [`${head}${missing}${tail}`, ...notes.map((note) => `  ${note}`)];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log('usage: node scripts/foundation.mjs [--project <folder>] [--force]   drafts business.ts, data.ts, related.ts, theme.css and the fonts from the plan and the capture');
    process.exit(0);
  }
  const flag = process.argv.indexOf('--project');
  const done = draft(resolve(flag === -1 ? '.' : process.argv[flag + 1]), { force: process.argv.includes('--force') });
  if (done.missing) {
    console.error(`foundation: ${done.missing} is missing`);
    process.exit(2);
  }
  const what = done.kept ? 'src/content/business.ts exists, so every file is left as it is (--force writes them again)' : `drafted ${done.wrote.join(', ')}`;
  const lines = [`foundation: ${what}; logo copied to public/images/${done.logo}${done.sized ? '' : ' (its size is not in the capture: set width and height)'}.`];
  for (const file of done.files) lines.push(...fileReport(file));
  if (done.theme) lines.push(`theme.css: ${done.theme}`);
  if (done.fonts) lines.push(`layout.tsx: ${done.fonts}`);
  console.log(lines.join('\n'));
}
