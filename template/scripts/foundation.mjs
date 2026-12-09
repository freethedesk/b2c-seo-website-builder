#!/usr/bin/env node
/**
 * Drafts the mechanical half of a site's foundation from what the run already holds, so nobody copies it by hand:
 *
 *   src/content/business.ts   the phone, email, address, social profiles, logo, reviews and enquiry form, from
 *                             capture/inventory.json, plan.json and reviews.json
 *   src/app/theme.css         the plan's two brand colours as token values, each pair of text and ground at 4.5:1
 *   src/app/layout.tsx        the plan's two typefaces
 *   public/images/<logo>      the plan's logo file
 *
 * It is a draft. Each value is copied, not judged: check it against the capture. What a script cannot decide is
 * written as TODO, which is not a value, so the typecheck fails until every one is settled. It prints each TODO and
 * each value to check with its reason, the theme's contrast, and the weights each face has in next/font.
 *
 * Once business.ts exists, the foundation is written: business.ts, theme.css and layout.tsx are left as they are
 * (a full build carrying on from a preview keeps its design). Only the logo is copied again.
 *
 *   node scripts/foundation.mjs [--project <folder>] [--force]     --force writes all three again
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
const quote = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
const literal = (value, indent = '  ') => {
  if (Array.isArray(value)) return `[${value.map((item) => literal(item, indent)).join(', ')}]`;
  if (value && typeof value === 'object') return `{ ${Object.entries(value).map(([key, item]) => `${/^[a-z_$][\w$]*$/i.test(key) ? key : quote(key)}: ${literal(item, indent)}`).join(', ')} }`;
  return typeof value === 'string' ? quote(value) : String(value);
};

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
    out.push('  // Google reviews, word for word as collected (reviews.json). Give each its `about`: the service or category pages', '  // it is plainly about, read one by one. A review about the business in general has none.', '  reviews: {', `    rating: ${reviews.rating},`, `    count: ${reviews.count},`, `    url: ${quote(reviews.url)},`, '    fiveStar: [');
    for (const review of reviews.fiveStar ?? []) out.push(`      { author: ${quote(review.author)}, date: ${quote(review.date)}, text: ${quote(review.text)}${review.about?.length ? `, about: ${literal(review.about)}` : ''} },`);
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

/** Drafts the foundation in `project`. Returns what it wrote, the logo and the TODO lines left, or `missing`. */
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
  if (!kept) {
    mkdirSync(at('src/content'), { recursive: true });
    writeFileSync(at('src/content/business.ts'), businessTs({ plan, inventory: read('capture/inventory.json'), reviews: existsSync(at('reviews.json')) ? read('reviews.json') : null, logo }));
    wrote.push('src/content/business.ts');
    writeFileSync(at('src/app/theme.css'), themeCss(plan.brand));
    wrote.push('src/app/theme.css');
    if (existsSync(at('src/app/layout.tsx'))) {
      writeFileSync(at('src/app/layout.tsx'), layoutWithFonts(readFileSync(at('src/app/layout.tsx'), 'utf8'), plan.brand));
      wrote.push('src/app/layout.tsx');
    }
  }
  const source = existsSync(at('src/content/business.ts')) ? readFileSync(at('src/content/business.ts'), 'utf8') : '';
  const todo = (source.match(/: TODO,/g) ?? []).length;
  const notes = draftNotes(source, { todoOnly: kept });
  const weights = !kept && wrote.includes('src/app/layout.tsx') ? fontWeights(project, [plan.brand.headingFont, plan.brand.bodyFont]) : null;
  const fonts = weights ? fontSummary(weights, askedWeights(readFileSync(at('src/app/layout.tsx'), 'utf8')), plan.brand) : null;
  return { wrote, kept, logo: logoFile, sized: Boolean(size.width), todo, notes, theme: kept ? null : themeSummary(plan.brand), fonts };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log('usage: node scripts/foundation.mjs [--project <folder>] [--force]   drafts business.ts, theme.css and the fonts from the plan and the inventory');
    process.exit(0);
  }
  const flag = process.argv.indexOf('--project');
  const done = draft(resolve(flag === -1 ? '.' : process.argv[flag + 1]), { force: process.argv.includes('--force') });
  if (done.missing) {
    console.error(`foundation: ${done.missing} is missing`);
    process.exit(2);
  }
  const what = done.kept ? 'src/content/business.ts exists, so it, theme.css and layout.tsx are left as they are (--force writes them again)' : `drafted ${done.wrote.join(', ')}`;
  const lines = [`foundation: ${what}; logo copied to public/images/${done.logo}${done.sized ? '' : ' (its size is not in the capture: set width and height)'}.`];
  const settle = `business.ts: ${done.todo} TODO to settle (the typecheck fails until each is)${done.notes.length ? ', and what to check:' : '.'}`;
  lines.push(done.todo || done.notes.length ? settle : 'business.ts: no TODO left.', ...done.notes.map((note) => `  ${note}`));
  if (done.theme) lines.push(`theme.css: ${done.theme}`);
  if (done.fonts) lines.push(`layout.tsx: ${done.fonts}`);
  console.log(lines.join('\n'));
}
