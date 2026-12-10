/**
 * What a captured site does, read from its saved pages so no agent has to read the whole site: its forms and their
 * fields, booking systems, downloads, logins, maps, add-ons, contact details and social profiles, its thin and duplicate
 * pages, and the services it names. The pages are untrusted input: they are parsed as data, never run.
 */
import * as cheerio from 'cheerio';

import {
  ABBREVIATIONS, ADDONS, ADDRESS, ADMIN_LOGIN, BOOKING_HOSTS, BOOK_TEXT, BUILDER_HANDLES, CREDIT, DOC_EXT, DOC_HOSTS, EMAIL,
  FORM_HOSTS, FRAME_NAMES, FRAME_ROLES, GENERIC, GENERIC_START, HAS_PLACE, HIDDEN_STYLE, LICENCE_NUMBER, LICENCE_PREFIX,
  LICENCE_WORD, LOGIN_HOSTS, LOGIN_PATH, LIBRARIES, LOGIN_TEXT, MAP_HOSTS, NOT_EMAIL, NOT_VISITOR, NOT_PHONE_BEFORE,
  NOT_PROFILE, PHONE, PLACEHOLDER, PO_BOX, SOCIAL_HOSTS,
  SHOPIFY_APPS, SPAM_TRAP, STATES, STOP, TRAP_LABEL,
} from './inventory-lists.mjs';
import { cloudflareEmail } from './read.mjs';

export const THIN_WORDS = 150;
const EMPTY_WORDS = 30;
const DUPLICATE = 0.6;
const SHINGLE = 5;
const MAX_COMPARED = 800;

const squash = (text) => (text ?? '').replace(/\s+/g, ' ').trim();
const decoded = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};
const parse = (url) => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};
const join = (href, base) => parse(new URL(href, base).href)?.href ?? href;
const absolute = (href, base) => {
  try {
    return join(href, base);
  } catch {
    return href;
  }
};
const hostOf = (url) => (parse(url)?.host ?? '').toLowerCase().replace(/^www\./, '');
const pathOf = (url) => parse(url)?.pathname ?? '';
/** A link without its query, for grouping: tracking and session parameters make one link look like many. */
const short = (url) => {
  const parsed = parse(url);
  return parsed ? `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, '') : url;
};

/* ---------------------------------------------------------------------------------------------- reading one page */

const strings = (node, out = []) => {
  if (node.type === 'text') out.push(node.data);
  else if (node.children) for (const child of node.children) strings(child, out);
  return out;
};
/** An element's text with a space between its parts. */
const textOf = (node) => (node ? squash(strings(node).join(' ')) : '');
const linesOf = (node) => strings(node).map(squash).filter(Boolean);
const ancestors = (node) => {
  const chain = [];
  for (let parent = node.parent; parent; parent = parent.parent) if (parent.type === 'tag') chain.push(parent);
  return chain;
};
const closest = (node, names) => ancestors(node).find((parent) => names.includes(parent.name));

const rot13 = (text) => text.replace(/[a-z]/gi, (c) => String.fromCharCode(((c.charCodeAt(0) & 31) + 12) % 26 + 1 + (c.charCodeAt(0) & 96)));

export { cloudflareEmail };

/** Every schema.org PostalAddress in a JSON-LD document, as one line. */
function postalAddresses(node, out = []) {
  if (Array.isArray(node)) node.forEach((item) => postalAddresses(item, out));
  else if (node && typeof node === 'object') {
    if (node['@type'] === 'PostalAddress' || 'streetAddress' in node) {
      const line = ['streetAddress', 'addressLocality', 'addressRegion', 'postalCode']
        .map((key) => node[key])
        .filter((part) => part && (typeof part === 'string' || typeof part === 'number'))
        .map((part) => squash(String(part)))
        .join(', ');
      if (line && /\d/.test(line)) out.push(line);
    }
    for (const value of Object.values(node)) if (value && typeof value === 'object') postalAddresses(value, out);
  }
  return out;
}

/** The previous piece of short text before an element, in page order. */
function textBefore(node) {
  let at = node;
  for (;;) {
    if (at.prev) {
      at = at.prev;
      while (at.children?.length) at = at.children.at(-1);
    } else if (at.parent) at = at.parent;
    else return null;
    if (at.type === 'text' && squash(at.data) && squash(at.data).length < 60) return at;
  }
}

/** A site search, not a form a visitor writes to the business with. */
function isSearch(fields, action, role) {
  if (role === 'search' || /search|[?&]s=/i.test(action)) return true;
  return fields.some((f) => f.type === 'search') || (fields.length <= 2 && fields.some((f) => ['s', 'q', 'search'].includes(f.name)));
}

export function readHtml(html, url) {
  const $ = cheerio.load(html);
  const title = squash($('title').first().text());
  const ldAddresses = [];
  $('script[type*="ld+json" i]').each((_, el) => {
    try {
      postalAddresses(JSON.parse($(el).html() ?? ''), ldAddresses);
    } catch {
      /* Not valid JSON: nothing to read. */
    }
  });
  const frames = $('iframe').toArray().map((f) => f.attribs.src || f.attribs['data-src'] || f.attribs['data-lazy-src']).filter(Boolean).map((src) => absolute(src, url));
  const scripts = [...$('script[src]').toArray().map((s) => s.attribs.src), ...$('link[rel="modulepreload"][href]').toArray().map((l) => l.attribs.href)].map((src) => absolute(src, url));
  /* A Shopify theme names each app it carries in a comment. */
  /* Shopify Inbox writes its button's words and greeting into the page. */
  let chat;
  try {
    const settings = JSON.parse($('#shopify-chat-app-embed-data').html() ?? 'null')?.settings;
    if (settings) chat = { ...(settings.buttonLabel ? { label: settings.buttonLabel } : {}), ...(settings.greetingMessage ? { greeting: settings.greetingMessage } : {}) };
  } catch {
    /* Not valid JSON: nothing to read. */
  }
  const apps = [...new Set([...html.matchAll(/BEGIN app (?:block|embed): shopify:\/\/apps\/([^/\s]+)\/blocks\/([^/\s]+)/g)].map((m) => `${m[1]}/${m[2]}`))];
  /* An address WordPress's Email Encoder hid: ROT13 in an attribute, or a script that writes it into an empty span. */
  $('a[data-enc-email]').each((_, a) => {
    const address = rot13(a.attribs['data-enc-email'].replace(/\[at\]/g, '@'));
    if (new RegExp(`^${EMAIL.source}$`).test(address)) a.attribs.href = `mailto:${address}`;
  });
  $('script:not([src])').each((_, el) => {
    for (const [, id, coded] of ($(el).html() ?? '').matchAll(/getElementById\(["']([\w-]+)["']\)\.innerHTML\s*=\s*decodeURIComponent\(["']((?:%[0-9a-f]{2})+)["']\)/gi)) {
      const address = decodeURIComponent(coded);
      const target = $(`[id="${id}"]`).first();
      if (target.length && !squash(target.text()) && new RegExp(`^${EMAIL.source}$`).test(address)) target.text(address);
    }
  });
  /* A map a site builder draws by script from the place it names in the page: Duda's inline map (data-address),
     Squarespace's map block (its data-context location). */
  const places = [];
  $('[data-address], [addresstodisplay], [data-lat][data-lng]').each((_, el) => {
    const named = `${el.attribs.class ?? ''} ${el.attribs.id ?? ''} ${el.attribs['data-type'] ?? ''} ${el.attribs['data-element-type'] ?? ''}`;
    if (!/map/i.test(named)) return;
    const place = squash(el.attribs['data-address'] || el.attribs.addresstodisplay || '');
    const [lat, lng] = [Number(el.attribs['data-lat']), Number(el.attribs['data-lng'])];
    if (place || (lat && lng)) places.push({ place, ...(lat && lng ? { lat, lng } : {}) });
  });
  $('[data-context]').each((_, el) => {
    if (!/location/.test(el.attribs['data-context']) || !$(el).closest('.sqs-block-map, .map-block, [data-definition-name*="map"]').length) return;
    try {
      const where = JSON.parse(el.attribs['data-context']).location ?? {};
      const place = [where.addressTitle, where.addressLine1, where.addressLine2, where.addressCountry].filter((part) => typeof part === 'string' && part.trim()).join(', ');
      const [lat, lng] = [Number(where.markerLat ?? where.mapLat), Number(where.markerLng ?? where.mapLng)];
      if (place || (lat && lng)) places.push({ place: squash(place), ...(lat && lng ? { lat, lng } : {}) });
    } catch {
      /* Not JSON: nothing to read. */
    }
  });

  $('script, style, noscript, template, svg').remove();
  $('[data-cfemail]').each((_, el) => {
    $(el).replaceWith(cloudflareEmail(el.attribs['data-cfemail']).replace(/[&<>]/g, ''));
  });
  $('a[href*="/cdn-cgi/l/email-protection#"]').each((_, a) => {
    a.attribs.href = `mailto:${cloudflareEmail(a.attribs.href.split('#')[1] ?? '')}`;
  });

  /* The site's header, nav or footer. A <header> or <footer> inside an article or section is that block's own, and
     an element that holds the page's main content or its H1 is not the frame, whatever it is called. */
  const frameCache = new Map();
  const isFrame = (el) => {
    if (el.type !== 'tag') return false;
    if (!frameCache.has(el)) {
      const names = [(el.attribs.id ?? '').toLowerCase(), ...(el.attribs.class ?? '').toLowerCase().split(/\s+/)];
      let named = FRAME_ROLES.has((el.attribs.role ?? '').toLowerCase()) || names.some((name) => FRAME_NAMES.has(name)) || el.name === 'nav';
      named ||= (el.name === 'header' || el.name === 'footer') && !closest(el, ['article', 'main', 'section']);
      frameCache.set(el, named && !$(el).find('main, article, h1').length);
    }
    return frameCache.get(el);
  };
  const inFrame = (el) => isFrame(el) || ancestors(el).some(isFrame);

  /* The label a visitor sees for a field: its <label>, a wrapping label, aria-label, else its placeholder. */
  const fieldLabel = (field, loose) => {
    if (field.attribs.id) {
      const label = $('label').toArray().find((candidate) => candidate.attribs.for === field.attribs.id);
      if (label && textOf(label)) return textOf(label);
    }
    const wrapping = !loose && closest(field, ['label']);
    if (wrapping && textOf(wrapping)) return textOf(wrapping);
    for (const attr of ['aria-label', 'placeholder', 'title', 'data-placeholder']) {
      if (squash(field.attribs[attr])) return squash(field.attribs[attr]);
    }
    if (loose) return '';
    // Builders that set the label as text just before the field (a <div>, a <p>).
    const before = textBefore(field);
    return before && closest(field, ['form']) && closest(before, ['form']) ? squash(before.data) : '';
  };

  /* A form's fields and its submit text. Radio buttons and checkboxes of one name are one field, their labels its
     options. `loose` fields have no form around them, so nothing is read from their surroundings. */
  const readFields = (elements, loose = false) => {
    const fields = [];
    const groups = new Map();
    let submit = '';
    for (const el of elements) {
      const kind = el.name === 'textarea' ? 'textarea' : el.name === 'select' ? 'select' : (el.attribs.type ?? 'text').toLowerCase();
      if (el.name === 'button' || kind === 'submit' || kind === 'image') {
        if (el.name !== 'button' || (el.attribs.type ?? 'submit').toLowerCase() === 'submit') {
          submit ||= squash(el.name === 'button' ? textOf(el) : el.attribs.value) || '(no text)';
        }
        continue;
      }
      if (['hidden', 'button', 'reset'].includes(kind) || el.attribs['aria-hidden'] === 'true' || (el.attribs.class ?? '').includes('honeypot')) continue;
      const name = el.attribs.name ?? '';
      // Spam traps: named as one, or moved off screen or hidden by their own style or a wrapper's.
      if (SPAM_TRAP.test(name)) continue;
      const styles = [el, ...(loose ? [] : ancestors(el).slice(0, 3))].map((node) => node.attribs.style ?? '').join(' ');
      if (HIDDEN_STYLE.test(styles)) continue;
      const raw = fieldLabel(el, loose);
      if (TRAP_LABEL.test(raw)) continue;
      const required = 'required' in el.attribs || el.attribs['aria-required'] === 'true' || raw.includes('*') || (el.attribs.class ?? '').toLowerCase().includes('required');
      const label = raw.replaceAll('*', '').trim();
      if ((kind === 'radio' || kind === 'checkbox') && name) {
        let group = groups.get(name);
        if (!group) {
          const fieldset = !loose && closest(el, ['fieldset']);
          const legend = fieldset && $(fieldset).find('legend')[0];
          group = { label: legend ? textOf(legend) : '', name, type: kind, required, options: [] };
          groups.set(name, group);
          fields.push(group);
        }
        group.options.push(label || (el.attribs.value ?? ''));
        group.required ||= required;
        continue;
      }
      const field = { label, name, type: kind, required };
      if (kind === 'select') field.options = $(el).find('option').toArray().map(textOf).filter(Boolean);
      fields.push(field);
    }
    // A one-option checkbox group reads better as its label (an "I agree" box).
    for (const field of fields) {
      if (field.type === 'checkbox' && field.options?.length === 1 && !field.label) {
        field.label = field.options[0];
        delete field.options;
      }
    }
    return { fields, submit };
  };

  const forms = [];
  $('form').each((_, form) => {
    const { fields, submit } = readFields($(form).find('input, select, textarea, button').toArray());
    if (!fields.length || isSearch(fields, form.attribs.action ?? '', (form.attribs.role ?? '').toLowerCase())) return;
    forms.push({ fields, submit, action_host: hostOf(absolute(form.attribs.action || url, url)), embedded: false });
  });
  // Fields with no <form>, as builders and script-sent forms set them: one form per page if a visitor writes in it.
  const loose = $('input, select, textarea').toArray().filter((el) => !closest(el, ['form']));
  if (loose.length) {
    const { fields } = readFields(loose, true);
    if (fields.filter((f) => f.type !== 'checkbox' && f.type !== 'radio').length >= 2 && !isSearch(fields, '', '')) {
      const buttons = $('button').toArray().filter((b) => !closest(b, ['form'])).map(textOf);
      forms.push({ fields, submit: buttons.find((text) => /send|submit|enquire|request|book|get/i.test(text)) ?? '', action_host: '(sent by script)', embedded: false });
    }
  }

  const links = $('a[href]').toArray()
    .filter((a) => !/^(#|javascript:)/.test(a.attribs.href.trim()))
    .map((a) => ({
      href: absolute(a.attribs.href.trim(), url),
      text: textOf(a) || squash($(a).find('img').toArray().map((img) => img.attribs.alt ?? '').join(' ')) || squash(a.attribs['aria-label']),
      frame: inFrame(a),
      credit: CREDIT.test(textOf(a.parent).slice(0, 120)),
    }));
  const headings = $('h1, h2, h3, h4').toArray().filter(textOf)
    .map((h) => ({ level: h.name, text: textOf(h), frame: inFrame(h), form: Boolean(closest(h, ['form'])) }));
  const items = $('li').toArray().filter((li) => !$(li).find('li, p').length && textOf(li))
    .map((li) => ({ text: textOf(li), frame: inFrame(li), link: $(li).find('a').length > 0, form: Boolean(closest(li, ['form'])) }));

  const body = $('body')[0] ?? $.root()[0];
  const allLines = linesOf(body);
  $(body).find('*').toArray().filter(isFrame).forEach((el) => $(el).remove());
  const bodyLines = linesOf(body);
  return {
    url, title, h1: headings.filter((h) => h.level === 'h1' && /[A-Za-z]/.test(h.text)).map((h) => h.text),
    headings, items, bodyLines, allLines, links, frames, scripts, apps, chat, forms, ldAddresses, places,
  };
}

/* ------------------------------------------------------------------------------------------ what the pages hold */

/**
 * Each page's own words: its body without the lines that repeat across most of the site. A line is left out only as
 * many times as most pages carry it, from the page's end: a page's own repeat of a shared line ("Closed" in its own
 * hours) stays.
 */
function stripBoilerplate(pages) {
  const carried = new Map();
  for (const page of pages) {
    const counts = new Map();
    for (const line of page.bodyLines) counts.set(line, (counts.get(line) ?? 0) + 1);
    for (const [line, n] of counts) {
      if (!carried.has(line)) carried.set(line, []);
      carried.get(line).push(n);
    }
  }
  const limit = pages.length >= 4 ? Math.max(3, Math.floor(pages.length / 2)) : pages.length + 1;
  const shared = new Map();
  for (const [line, counts] of carried) if (counts.length >= limit) shared.set(line, counts.sort((a, b) => b - a)[limit - 1]);
  for (const page of pages) {
    const left = new Map(shared);
    const own = [];
    for (let at = page.bodyLines.length - 1; at >= 0; at--) {
      const line = page.bodyLines[at];
      if (left.get(line) > 0) left.set(line, left.get(line) - 1);
      else own.push(line);
    }
    page.body = own.reverse().join(' ');
    page.words = (page.body.match(/[A-Za-z0-9][\p{L}\p{N}_'’-]*/gu) ?? []).length;
  }
}

function shingles(text) {
  const words = text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
  const set = new Set();
  for (let i = 0; i + SHINGLE <= words.length; i++) set.add(words.slice(i, i + SHINGLE).join(' '));
  return set;
}

function findDuplicates(pages) {
  const sets = pages.filter((page) => page.words >= EMPTY_WORDS).slice(0, MAX_COMPARED).map((page) => [page.url, shingles(page.body)]);
  const pairs = [];
  for (let i = 0; i < sets.length; i++) {
    for (let j = i + 1; j < sets.length; j++) {
      const [a, b] = [sets[i][1], sets[j][1]];
      if (!a.size || !b.size) continue;
      let shared = 0;
      for (const item of a) if (b.has(item)) shared++;
      const score = shared / (a.size + b.size - shared);
      if (score >= DUPLICATE) pairs.push({ a: sets[i][0], b: sets[j][0], jaccard: Math.round(score * 100) / 100 });
    }
  }
  return pairs.sort((x, y) => y.jaccard - x.jaccard);
}

export function bookingSystem(url) {
  const host = hostOf(url);
  const path = pathOf(url).toLowerCase() || '/';
  for (const [key, name] of Object.entries(BOOKING_HOSTS)) {
    const slash = key.indexOf('/');
    const [keyHost, keyPath] = slash === -1 ? [key, ''] : [key.slice(0, slash), key.slice(slash + 1)];
    const part = new RegExp(`(^|\\.)${keyHost.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\.|$)`);
    if (part.test(host) && path.startsWith(`/${keyPath}`)) return name;
  }
  return null;
}

/** One entry per key, with the pages it is on and every link text it was given. */
function add(bucket, key, pageUrl, fields) {
  const { text, ...rest } = fields;
  if (!bucket.has(key)) bucket.set(key, { ...rest, pages: [], texts: [] });
  const entry = bucket.get(key);
  if (!entry.pages.includes(pageUrl)) entry.pages.push(pageUrl);
  if (text && !entry.texts.includes(text)) entry.texts.push(text);
  return entry;
}

function outsideLinks(pages, siteHost, savedDocuments) {
  const [booking, downloads, logins, maps, socials, forms, addons] = Array.from({ length: 7 }, () => new Map());
  /** An outside script or frame that does something on the page: named where it is known, by its host where not. */
  const addon = (src, how, pageUrl) => {
    const host = hostOf(src);
    if (!host || host === siteHost || host.endsWith(`.${siteHost}`) || LIBRARIES.test(src) || bookingSystem(src) || MAP_HOSTS.test(src)) return;
    const known = ADDONS.find(([pattern]) => pattern.test(src));
    const [name, kind] = known ? [known[1], known[2]] : [host, 'unknown'];
    add(addons, name, pageUrl, { name, kind, visitor: !NOT_VISITOR.has(kind), how, url: short(src) });
  };
  for (const page of pages) {
    const url = page.url;
    for (const { href, text, credit } of page.links) {
      if (!/^https?:/i.test(href) || !parse(href)) continue;
      const host = hostOf(href);
      const own = host === siteHost;
      const system = bookingSystem(href);
      if (system) add(booking, short(href), url, { system, how: 'link', url: short(href), text });
      else if (!own && BOOK_TEXT.test(text) && !(host in SOCIAL_HOSTS) && !MAP_HOSTS.test(href)) {
        add(booking, short(href), url, { system: `unknown (${host})`, how: 'link', url: short(href), text });
      }
      const path = decoded(pathOf(href));
      if (DOC_EXT.test(path) || DOC_HOSTS.test(href)) {
        const file = path.split('/').pop();
        add(downloads, short(href), url, { url: short(href), file, own_host: own, text, saved: Boolean(file && savedDocuments.has(file)) });
      }
      if (!ADMIN_LOGIN.test(path) && (LOGIN_TEXT.test(text) || LOGIN_PATH.test(path) || (!own && LOGIN_HOSTS.test(host)))) {
        add(logins, short(href), url, { url: short(href), text });
      }
      if (MAP_HOSTS.test(href)) {
        const entry = add(maps, href.slice(0, 300), url, { how: 'link', url: href.slice(0, 300), text });
        if (decoded(href).includes('<')) entry.note = 'a broken link: its address is pasted embed code';
      }
      const social = Object.entries(SOCIAL_HOSTS).find(([key]) => host === key || host.endsWith(`.${key}`))?.[1];
      const trimmed = path.replace(/^\/+|\/+$/g, '');
      if (social && !NOT_PROFILE.test(href) && trimmed) {
        const entry = add(socials, short(href).toLowerCase(), url, { network: social, url: short(href), text });
        if (BUILDER_HANDLES.has(trimmed.toLowerCase().split('/').pop())) entry.note = "the site builder's or a placeholder profile, not the business's";
        else if (credit) entry.note = "the web designer's credit, not the business's";
      }
    }
    // What a page's own scripts drew (drawn.mjs): its frames and scripts are read like the page's own.
    const frames = [...new Set([...page.frames, ...(page.drawn?.frames ?? [])])];
    const scripts = [...new Set([...page.scripts, ...(page.drawn?.scripts ?? [])])];
    for (const src of frames) addon(src, 'iframe', url);
    for (const src of scripts) addon(src, 'script', url);
    for (const app of page.apps ?? []) {
      const [handle] = app.split('/');
      const [name, kind] = SHOPIFY_APPS[handle] ?? [`Shopify app: ${handle}`, 'app'];
      add(addons, name, url, { name, kind, visitor: !NOT_VISITOR.has(kind), how: 'Shopify app block', url: app });
    }
    const inbox = addons.get('Shopify Inbox');
    if (inbox && page.chat && !inbox.greeting) Object.assign(inbox, page.chat);
    const mapsBefore = [...maps.values()].filter((entry) => entry.pages.includes(url)).length;
    for (const src of frames) {
      const system = bookingSystem(src);
      if (system) {
        add(booking, short(src), url, { system, how: 'iframe', url: short(src) });
        if (FORM_HOSTS.has(system)) add(forms, short(src), url, { embedded: true, host: hostOf(src), system, url: short(src) });
      }
      if (MAP_HOSTS.test(src)) add(maps, src.slice(0, 300), url, { how: 'embed', url: src.slice(0, 300) });
    }
    for (const src of scripts) {
      const system = bookingSystem(src);
      if (system) {
        add(booking, short(src), url, { system, how: 'script', url: short(src) });
        if (FORM_HOSTS.has(system)) add(forms, short(src), url, { embedded: true, host: hostOf(src), system, url: short(src) });
      }
    }
    // A map a builder draws from the place it names: the place is what a rebuild needs.
    const placeMap = (spot, how) => {
      const query = spot.place || `${spot.lat},${spot.lng}`;
      add(maps, `place:${query.toLowerCase()}`, url, { how, url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`, place: spot.place || null, ...(spot.lat && spot.lng ? { lat: spot.lat, lng: spot.lng } : {}) });
    };
    for (const spot of page.places ?? []) placeMap(spot, 'drawn by script from the place in the page');
    // What Chrome drew counts only where the page as served showed no map.
    if (!page.places?.length && [...maps.values()].filter((entry) => entry.pages.includes(url)).length === mapsBefore) {
      for (const spot of page.drawn?.maps ?? []) {
        if (spot.how === 'embed' && spot.url) add(maps, spot.url.slice(0, 300), url, { how: 'embed, drawn by script', url: spot.url.slice(0, 300), ...(spot.place ? { place: spot.place } : {}) });
        else if (spot.place || (spot.lat && spot.lng)) placeMap(spot, 'drawn by script');
      }
    }
    // The map library alone, where nothing says what it shows.
    if ([...maps.values()].filter((entry) => entry.pages.includes(url)).length === mapsBefore) {
      for (const src of scripts) if (src.includes('maps.googleapis.com') || src.includes('api.mapbox.com')) add(maps, short(src), url, { how: 'script (a map drawn by script)', url: short(src) });
    }
    // A chat button a script drew, from a service the lists do not know.
    for (const { label } of page.drawn?.launchers ?? []) {
      if ([...addons.values()].some((entry) => entry.kind === 'chat' && entry.pages.includes(url))) continue;
      add(addons, 'Chat button', url, { name: 'Chat button', kind: 'chat', visitor: true, how: 'drawn by script', ...(label ? { label } : {}) });
    }
  }
  const list = (bucket) => [...bucket.values()].map(({ texts, ...entry }) => (texts.length ? { ...entry, texts } : entry));
  return { booking: list(booking), downloads: list(downloads), logins: list(logins), maps: list(maps), socials: list(socials), addons: list(addons), embeddedForms: list(forms) };
}

/** A guess at what a form is for, from its fields: a login, a newsletter sign-up, else an enquiry. */
function formKind(fields) {
  if (fields.some((f) => f.type === 'password')) return 'login';
  const typed = fields.filter((f) => f.type !== 'checkbox' && f.type !== 'radio');
  const asksEmail = typed.some((f) => f.type === 'email' || f.name.toLowerCase().includes('mail'));
  return !fields.some((f) => f.type === 'textarea') && typed.length <= 3 && asksEmail ? 'sign-up (an email and little else)' : 'enquiry';
}

/** Every form once: the same fields, sent to the same place, are the same form, whichever page carries it. */
function collectForms(pages) {
  const forms = new Map();
  for (const page of pages) {
    for (const form of page.forms) {
      const key = JSON.stringify([form.action_host, form.fields.map((f) => [f.type, f.name || f.label])]);
      if (!forms.has(key)) forms.set(key, { kind: formKind(form.fields), ...form, pages: [] });
      forms.get(key).pages.push(page.url);
    }
  }
  return [...forms.values()];
}

export function normalPhone(raw) {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('61') && digits.length === 11) digits = `0${digits.slice(2)}`;
  if (digits.length === 10 && digits[0] === '0' && '23478'.includes(digits[1])) {
    return digits[1] === '4' ? `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}` : `(${digits.slice(0, 2)}) ${digits.slice(2, 6)} ${digits.slice(6)}`;
  }
  if (digits.length === 10 && ['1300', '1800'].includes(digits.slice(0, 4))) return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  if (digits.length === 6 && digits.startsWith('13')) return `${digits.slice(0, 2)} ${digits.slice(2, 4)} ${digits.slice(4)}`;
  return null;
}

const normalAddress = (raw) =>
  raw.toLowerCase().replace(/[^\p{L}\p{N}_\s/-]/gu, ' ').split(/\s+/).filter(Boolean).map((word) => ABBREVIATIONS[word] ?? word).join(' ').replace('western australia', 'wa');

/* What may sit between a licence's word and its number ("Licence No: ", "BRN # "); a line ending so runs on. */
const LICENCE_GAP = /[\s:#.\u2013-]*(?:\b(?:no|nos|number)\b[\s:#.\u2013-]*)?$/i;
const LICENCE_RUNS_ON = /(?:[:#]|\b(?:no\.?|number|licen[cs]es?|registration|BRN|REC|QBCC))\s*$/i;
const LABEL_WORD = /^(?:&|\p{L}[\p{L}'\u2019&.-]*)$/u;
const NOT_LABEL = new Set(['&', 'a', 'all', 'an', 'and', 'are', 'by', 'full', 'fully', 'hold', 'holds', 'i', 'is', 'my', 'our', 'the', 'under', 'us', 'we', 'with']);
const capital = (word) => /^\p{Lu}/u.test(word);

/**
 * The licence and registration numbers in a page's text (`lines`), each `{ number, label?, as_written }` as the page
 * writes it. A number after a word for one takes the words before it as its label ("Electrical Contractor Licence
 * EC1234", "BRN: 4321"), unless a lower-case word comes between ("registered and insured"); a year straight after the
 * word is not one ("Registered 2019"). With no such word, only a trade's own prefix counts ("EC1234"), unlabelled.
 */
export function findLicences(lines) {
  // A line that ends on the word or a colon runs on to the next: "BRN:" and "4321" are often two pieces of text.
  const text = lines.reduce((out, line) => (out ? `${out}${LICENCE_RUNS_ON.test(out) ? ' ' : ' | '}${line}` : line), '');
  const found = [];
  for (const match of text.matchAll(LICENCE_NUMBER)) {
    const number = match[0];
    const segment = text.slice(0, match.index).split('|').pop();
    const gap = LICENCE_GAP.exec(segment)[0];
    const run = [];
    for (const word of segment.slice(0, segment.length - gap.length).split(/\s+/).filter(Boolean).reverse()) {
      if (run.length === 5 || !LABEL_WORD.test(word)) break;
      run.unshift(word);
    }
    const at = run.findIndex((word) => LICENCE_WORD.test(word) && (!/^(brn|rec|qbcc)$/i.test(word) || word === word.toUpperCase()));
    const named = at !== -1 && run.slice(at + 1).every(capital) && !(/^(19|20)\d\d$/.test(number) && !/[:#]|\bno\b|number/i.test(gap));
    if (named) {
      let from = Math.max(0, at - 3);
      while (from < at && (NOT_LABEL.has(run[from].toLowerCase()) || (!capital(run[from]) && run.slice(from + 1).some(capital)))) from += 1;
      const label = run.slice(from).join(' ');
      found.push({ number, label, as_written: `${label}${gap}${number}` });
    } else if (LICENCE_PREFIX.test(number)) {
      const piece = squash(`${segment}${text.slice(match.index).split('|')[0]}`);
      const spot = piece.indexOf(number);
      found.push({ number, as_written: piece.length > 80 ? squash(piece.slice(Math.max(0, spot - 40), spot + number.length + 40)) : piece });
    }
  }
  return found;
}

function collectContact(pages) {
  const [phones, emails, addresses, licences] = [new Map(), new Map(), new Map(), new Map()];
  for (const page of pages) {
    const url = page.url;
    for (const licence of findLicences(page.allLines)) {
      const entry = add(licences, licence.number.replace(/[\s-]/g, '').toUpperCase(), url, { number: licence.number });
      if (licence.label) entry.label ??= licence.label;
      entry.as_written ??= [];
      if (entry.as_written.length < 3 && !entry.as_written.includes(licence.as_written)) entry.as_written.push(licence.as_written);
    }
    for (const { href } of page.links) {
      const scheme = href.split(':', 1)[0].toLowerCase();
      if (['tel', 'fax', 'callto'].includes(scheme)) {
        // One tel: link can carry two numbers ("tel:(08) 9000 0000  Mobile: 0400 000 000").
        for (const match of decoded(href.slice(scheme.length + 1)).matchAll(PHONE)) {
          const number = normalPhone(match[0]);
          if (!number) continue;
          const entry = add(phones, number, url, { number, tap_to_call: false });
          entry.tap_to_call ||= scheme !== 'fax';
          if (scheme === 'fax') entry.fax = true;
        }
      } else if (scheme === 'mailto') {
        const address = decoded(href.slice(7)).split('?')[0].trim().toLowerCase();
        if (new RegExp(`^${EMAIL.source}$`).test(address) && !NOT_EMAIL.test(address)) add(emails, address, url, { email: address });
      }
    }
    const text = page.allLines.join(' | ');
    for (const match of text.matchAll(PHONE)) {
      const before = text.slice(Math.max(0, match.index - 14), match.index);
      if (NOT_PHONE_BEFORE.test(before)) continue;
      const number = normalPhone(match[0]);
      if (!number) continue;
      const entry = add(phones, number, url, { number, tap_to_call: false });
      if (/\bfax\W*$/i.test(before)) entry.fax = true;
      entry.as_written ??= [];
      if (!entry.as_written.includes(squash(match[0]))) entry.as_written.push(squash(match[0]));
    }
    for (const match of text.matchAll(EMAIL)) {
      const address = match[0].toLowerCase().replace(/\.+$/, '');
      if (!NOT_EMAIL.test(address)) add(emails, address, url, { email: address });
    }
    // Lines joined with commas, so "12 Smith St" and "Mandurah WA 6210" on two lines read as one address.
    const joined = page.allLines.join(', ');
    const found = [...joined.matchAll(ADDRESS), ...joined.matchAll(PO_BOX)].map((match) => match[0]);
    for (const candidate of [...found, ...page.ldAddresses]) {
      const raw = squash(candidate).replace(/^[ ,|]+|[ ,|]+$/g, '');
      const structured = page.ldAddresses.includes(raw);
      if (!HAS_PLACE.test(raw) && !structured) continue;
      const entry = add(addresses, normalAddress(raw), url, { address: raw });
      if (structured) entry.in_structured_data = true;
    }
  }
  // A shorter reading of the same address ("12 Smith St, Mandurah") folds into the longer one.
  for (const key of [...addresses.keys()].sort((a, b) => a.length - b.length)) {
    const longer = [...addresses.keys()].find((other) => other !== key && other.startsWith(key) && other.length > key.length);
    if (!longer) continue;
    for (const page of addresses.get(key).pages) if (!addresses.get(longer).pages.includes(page)) addresses.get(longer).pages.push(page);
    addresses.delete(key);
  }
  const byPages = (bucket) => [...bucket.values()].map(({ texts, ...entry }) => entry).sort((a, b) => b.pages.length - a.pages.length);
  return { phones: byPages(phones), emails: byPages(emails), addresses: byPages(addresses), licences: byPages(licences) };
}

function tokens(text) {
  const words = text.toLowerCase().replaceAll('&', ' and ').match(/[a-z0-9]+/g) ?? [];
  return new Set(words.filter((word) => !STOP.has(word)).map((word) => (word.endsWith('s') && word.length > 3 ? word.slice(0, -1) : word)));
}
/** A menu or heading text without its decoration: ticks, emoji and trailing punctuation. */
const cleanName = (text) => text.replace(/^[^\p{L}\p{N}_(]+|[\s:\-–|»›,]+$/gu, '').trim();
const compact = (text) => text.toLowerCase().replace(/[^a-z]/g, '');
const within = (small, big) => [...small].every((item) => big.has(item));

/**
 * Whether a menu item, heading or list item could name a service: short, not a sentence, not the site's own
 * furniture (Home, Contact Us), not a sales line, a place or the business's name.
 */
function candidate(text, brand) {
  const words = text.split(/\s+/).filter(Boolean);
  const named = Boolean(brand) && (compact(text).includes(brand) || (compact(text).length >= 6 && brand.startsWith(compact(text))));
  return (
    text.length > 2 && text.length <= 60 && words.length >= 1 && words.length <= 6 && !GENERIC.test(text) && !GENERIC_START.test(text) &&
    !/[.?!]$/.test(text) && text.split(',').length <= 2 && !new RegExp(`^(${STATES})$`).test(text) && text.toLowerCase() !== 'australia' &&
    !/\d{3,}|@|https?:|©|\[email|\b(call|click|we|you|our|us|my|i)\b/i.test(text) &&
    !/^[\w ]{1,20}:\s/.test(text) && // "Email: ...", "Phone: ...": a label and its value
    /[A-Za-z]{3,}/.test(text) && tokens(text).size > 0 && !named
  );
}

/**
 * How a page shows it is about a name, best first: its address names it and little else, its H1 does, or only its
 * title (old titles list every service, so that is weak). With the share of the address or H1 the name fills.
 */
function matchLevel(want, name, page) {
  const segment = decoded(pathOf(page.url)).replace(/\/+$/, '').split('/').pop();
  const inPath = tokens(segment.replace(/[-_.]/g, ' '));
  const squeezed = compact(name).endsWith('s') ? compact(name).slice(0, -1) : compact(name);
  if (within(want, inPath) && want.size * 3 >= inPath.size) return [0, want.size / inPath.size, 'address'];
  if (squeezed.length >= 6 && compact(segment).includes(squeezed)) return [0, squeezed.length / compact(segment).length, 'address'];
  const inH1 = tokens(page.h1.join(' '));
  if (within(want, inH1) && want.size * 4 >= inH1.size) return [1, want.size / inH1.size, 'h1'];
  if (within(want, tokens(page.title))) return [2, 0, 'title'];
  return null;
}

/** Names the site lists in its menus, headings, lists and footers, and whether a page seems to be about each. */
function namedServices(pages, siteHost) {
  const brand = compact(siteHost.split('.')[0]);
  const found = new Map();
  for (const page of pages) {
    const seen = new Map();
    const note = (text, where) => seen.set(`${cleanName(text)}\n${where}`, [cleanName(text), where]);
    for (const link of page.links) if (link.frame && hostOf(link.href) === siteHost) note(link.text, 'menu');
    for (const heading of page.headings) if (heading.level !== 'h1' && !heading.form) note(heading.text, heading.frame ? 'footer' : 'heading');
    for (const item of page.items) if (!item.form) note(item.text, item.frame && item.link ? 'menu' : item.frame ? 'footer' : 'list');
    for (const [text, where] of seen.values()) {
      if (!candidate(text, brand)) continue;
      const key = [...tokens(text)].sort().join(' ');
      if (!found.has(key)) found.set(key, { name: text, where: [], on: new Set() });
      const entry = found.get(key);
      if (!entry.where.includes(where)) entry.where.push(where);
      entry.on.add(page.url);
    }
  }
  const rank = { menu: 0, heading: 1, list: 2, footer: 3 };
  const out = [...found].map(([key, { name, where, on }]) => {
    const want = new Set(key.split(' '));
    const hits = pages.map((page) => [matchLevel(want, name, page), page.url]).filter(([level]) => level).sort((a, b) => a[0][0] - b[0][0] || b[0][1] - a[0][1]);
    return {
      name, where, mentioned_on: on.size, page: hits[0]?.[1] ?? null, matched_by: hits[0]?.[0][2] ?? null,
      ...(hits.length > 1 ? { also: hits.slice(1, 4).map(([, url]) => url) } : {}),
    };
  });
  const best = (entry) => Math.min(...entry.where.map((where) => rank[where]));
  return out.sort((a, b) => best(a) - best(b) || b.mentioned_on - a.mentioned_on || (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1)).slice(0, 120);
}

/** A page list naming every page becomes ["(all pages)"]: a phone in the footer of 80 pages is one fact. */
function everyPage(node, total) {
  if (Array.isArray(node)) node.forEach((item) => everyPage(item, total));
  else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === 'pages' && Array.isArray(value) && total > 1 && value.length === total) node[key] = ['(all pages)'];
      else everyPage(value, total);
    }
  }
}

/**
 * `pages` are `readHtml` results (each may carry `group`); `savedDocuments` the file names the capture kept.
 * Returns the inventory as written to inventory.json.
 */
/**
 * The forms a page's scripts drew (drawn.mjs), where the page as served lacks them: a builder's form is data in the
 * page until its script draws the fields. A drawn form that matches one the page already has is that form.
 */
export function drawnForms(page) {
  const said = (form) => new Set(form.fields.map((field) => (field.name || field.label).toLowerCase()).filter(Boolean));
  const known = page.forms.map(said);
  const out = [];
  for (const form of page.drawn?.forms ?? []) {
    // A builder names a field afresh on each page (email-yui_3_17_2_1_1528..., a uuid): such a name says nothing.
    const fields = form.fields
      .filter((field) => !SPAM_TRAP.test(field.name) && !TRAP_LABEL.test(field.label))
      .map((field) => (/yui_|[0-9a-f]{8}-[0-9a-f]{4}-|\d{6,}/i.test(field.name) && field.label ? { ...field, name: '' } : field));
    if (!fields.length || isSearch(fields, form.action_host === '(sent by script)' ? '' : form.action_host, form.role)) continue;
    const names = said({ fields });
    const overlap = (set) => [...names].filter((name) => set.has(name)).length;
    if (known.some((set) => overlap(set) * 2 >= Math.max(1, Math.min(set.size, names.size)))) continue;
    known.push(names);
    out.push({ fields, submit: form.submit, action_host: form.action_host || '(sent by script)', embedded: false, drawn: true });
  }
  return out;
}

export function buildInventory(pages, { site, savedDocuments = new Set() }) {
  const siteHost = hostOf(site);
  for (const page of pages) page.forms = [...page.forms, ...drawnForms(page)];
  stripBoilerplate(pages);
  const { embeddedForms, ...links } = outsideLinks(pages, siteHost, savedDocuments);
  // A placeholder line on a short page only: "wall under construction" is a caption on a long one.
  const placeholder = (page) => page.words < THIN_WORDS && PLACEHOLDER.test(page.body);
  const inventory = {
    site,
    pages: pages.map((page) => ({ url: page.url, title: page.title, h1: page.h1, words: page.words, thin: page.words < THIN_WORDS, ...(page.group ? { group: page.group } : {}) })),
    duplicates: findDuplicates(pages),
    ...(pages.length > MAX_COMPARED ? { duplicates_note: `Only the first ${MAX_COMPARED} pages were compared with each other.` } : {}),
    empty: pages.filter((page) => page.words < EMPTY_WORDS || placeholder(page)).map((page) => ({ url: page.url, words: page.words, placeholder: placeholder(page) })),
    forms: [...collectForms(pages), ...embeddedForms],
    ...links,
    contact: collectContact(pages),
    named_services_note:
      'A heuristic, not a verdict: short names from menus, headings, lists and footers (where), on how many pages, ' +
      'and the page that seems to be about each: matched_by address (its URL names it), h1, or title (weak: old ' +
      'titles list every service). Judge which are services and whether the page really covers one.',
    named_services: namedServices(pages, siteHost),
  };
  everyPage(Object.entries(inventory).filter(([key]) => key !== 'pages').map(([, value]) => value), pages.length);
  return inventory;
}

/** The lists a plan points into by position (`forms[0]`), and what makes an entry the same entry. */
const POSITIONED = {
  forms: (form) => (form.embedded ? form.url : JSON.stringify([form.action_host, (form.fields ?? []).map((field) => [field.type, field.name || field.label])])),
  booking: (entry) => entry.url,
  downloads: (entry) => entry.url,
  logins: (entry) => entry.url,
  maps: (entry) => entry.url,
  addons: (entry) => entry.name,
};

/**
 * The inventory read again over more pages, with every entry an earlier one had kept at its position, so the plan's
 * `forms[0]` still names the same form. New entries go at the end. An earlier entry no longer found stays in its
 * place, marked `"gone": true`.
 */
export function keepPositions(previous, inventory) {
  for (const [list, keyOf] of Object.entries(POSITIONED)) {
    const before = previous?.[list];
    if (!Array.isArray(before) || !Array.isArray(inventory[list])) continue;
    const now = new Map(inventory[list].map((entry) => [keyOf(entry), entry]));
    const kept = before.map((entry) => {
      const key = keyOf(entry);
      const found = now.get(key);
      now.delete(key);
      return found ?? { ...entry, gone: true };
    });
    inventory[list] = [...kept, ...now.values()];
  }
  return inventory;
}
