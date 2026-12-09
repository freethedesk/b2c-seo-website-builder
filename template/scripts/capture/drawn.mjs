/**
 * What a page shows once its own scripts have run: the forms, maps, notices, chat buttons and booking widgets that
 * site builders (Squarespace, Wix, Duda) leave out of the page as served and draw in the browser, and the colours the
 * page is drawn in. Each one-off page is opened in a hidden Chrome, after it has been downloaded, and read as a
 * visitor would see it. No AI, a few seconds a page; a page that fails or takes too long is left to the raw reading.
 *
 * The page is a site we do not control. Chrome runs it as a browser runs any page, in a profile of its own that is
 * removed afterwards; its images, video and fonts are not loaded; downloads and pop-up dialogs are refused; and what
 * it hands back is data, capped in size, never instructions.
 */
import { close, connect, launch, sleep } from '../chrome.mjs';
import { isPublicUrl } from './net.mjs';

/* Not loaded while a page is read: pictures, video and fonts change nothing the reading looks at. */
const BLOCKED = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'svg', 'ico', 'mp4', 'webm', 'mov', 'm4v', 'mp3', 'woff', 'woff2', 'ttf', 'otf', 'eot'].flatMap(
  (ext) => [`*.${ext}`, `*.${ext}?*`],
);
const DESKTOP = { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false };

/**
 * Runs inside the page (serialised; it can use nothing from this module). Returns plain data: forms, maps, notices,
 * chat buttons, frames and scripts, large background pictures with a selector for the box each sits on, and colours.
 */
/* eslint-disable no-undef */
function readThePage() {
  const squash = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
  const cut = (text, most = 300) => squash(text).slice(0, most);
  const shown = (el) => {
    if (!(el instanceof Element)) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const box = el.getBoundingClientRect();
    return box.width > 1 && box.height > 1;
  };

  /* Any CSS colour as #rrggbb, by painting it: modern colour spaces included. Transparent is null. */
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const paint = canvas.getContext('2d', { willReadFrequently: true });
  const known = new Map();
  const hex = (value) => {
    if (!value || value === 'transparent' || value === 'none') return null;
    if (known.has(value)) return known.get(value);
    paint.clearRect(0, 0, 1, 1);
    paint.fillStyle = '#010203';
    paint.fillStyle = value;
    let out = null;
    if (paint.fillStyle !== '#010203' || /^#010203$/i.test(value)) {
      paint.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
      out = a < 128 ? null : `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    }
    known.set(value, out);
    return out;
  };
  const groundOf = (el) => {
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const colour = hex(getComputedStyle(node).backgroundColor);
      if (colour) return colour;
    }
    return '#ffffff';
  };
  const tally = (map, key, by = 1) => key && map.set(key, (map.get(key) ?? 0) + by);
  /* The words a visitor sees in a box, as the site wrote them: no hidden copies, no capitals a stylesheet adds. */
  const seenText = (el) => {
    const parts = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) if (shown(node.parentElement)) parts.push(node.data);
    return squash(parts.join(' '));
  };
  const top = (map, most = 5) => [...map].sort((a, b) => b[1] - a[1]).slice(0, most);

  /* A selector for a box, to find the same box in the page as served: its id, else its tag and classes, under its
     parents' where those alone name more than one. Classes and ids a script makes up as it goes are left out. */
  const stable = (name) => name && !/\d{5,}|^(yui|ember|react|ng-|js-|is-|has-|active|visible|lazy|loaded|animated|swiper-slide-|slick-)/i.test(name);
  const selectorOf = (el) => {
    const parts = [];
    for (let node = el; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
      if (node.id && stable(node.id) && document.querySelectorAll(`#${CSS.escape(node.id)}`).length === 1) {
        parts.unshift(`#${CSS.escape(node.id)}`);
        break;
      }
      const classes = [...node.classList].filter(stable).slice(0, 4);
      let part = node.tagName.toLowerCase() + classes.map((name) => `.${CSS.escape(name)}`).join('');
      const twins = node.parentElement ? [...node.parentElement.children].filter((child) => child.tagName === node.tagName) : [];
      if (twins.length > 1 && !classes.length) part += `:nth-of-type(${twins.indexOf(node) + 1})`;
      parts.unshift(part);
      if (classes.length && document.querySelectorAll(parts.join(' > ')).length === 1) break;
      if (parts.length > 8) break;
    }
    return parts.join(' > ');
  };

  /* ------------------------------------------------------------------------------------------------ forms */
  const SKIP_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image']);
  /* A spam trap is drawn where no visitor sees it: off the page, see-through, or hidden from screen readers. */
  const trap = (field) => {
    if (field.closest('[aria-hidden="true"]')) return true;
    const box = field.getBoundingClientRect();
    if (box.right <= 0 || box.bottom + scrollY <= 0 || box.left >= document.documentElement.scrollWidth) return true;
    for (let node = field, depth = 0; node && depth < 4; node = node.parentElement, depth++) if (Number(getComputedStyle(node).opacity) < 0.05) return true;
    return false;
  };
  const textWithout = (el) => {
    const copy = el.cloneNode(true);
    copy.querySelectorAll('input, select, textarea, option, script, style').forEach((node) => node.remove());
    return squash(copy.textContent);
  };
  const titleNear = (field) => {
    // A builder's form sets its title beside the field, in the field's own wrapper.
    for (let wrapper = field.parentElement, depth = 0; wrapper && depth < 3; wrapper = wrapper.parentElement, depth++) {
      if (wrapper.matches('form')) break;
      const title = [...wrapper.querySelectorAll('label, legend, .title, [class*="label" i], [class*="title" i]')].find((el) => !el.contains(field) && textWithout(el));
      if (title) return textWithout(title);
    }
    return '';
  };
  const labelOf = (field) => {
    const own = [...(field.labels ?? [])].map(textWithout).filter(Boolean).join(' ');
    if (own) return own;
    const by = (field.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => (id ? document.getElementById(id)?.textContent ?? '' : '')).join(' ');
    return squash(field.getAttribute('aria-label')) || squash(by) || squash(field.getAttribute('placeholder')) || squash(field.getAttribute('title')) || titleNear(field);
  };
  const required = (field, label) => {
    if (field.required || field.getAttribute('aria-required') === 'true' || /\*|\(required\)/i.test(label)) return true;
    for (let node = field.parentElement, depth = 0; node && depth < 3; node = node.parentElement, depth++) {
      if (/(^|[\s_-])required([\s_-]|$)/i.test(node.className?.baseVal ?? node.className ?? '')) return true;
    }
    return false;
  };
  const readFields = (elements) => {
    const fields = [];
    const groups = new Map();
    for (const field of elements) {
      const type = field.tagName === 'SELECT' ? 'select' : field.tagName === 'TEXTAREA' ? 'textarea' : (field.getAttribute('type') ?? 'text').toLowerCase();
      if (SKIP_TYPES.has(type) || field.disabled) continue;
      const choice = type === 'radio' || type === 'checkbox';
      // A styled radio or checkbox hides its own box and shows its label.
      if (!shown(field) && !(choice && [...(field.labels ?? [])].some(shown))) continue;
      if (!choice && trap(field)) continue;
      const raw = labelOf(field);
      const label = cut(raw.replace(/\*|\(required\)/gi, ''), 160);
      const name = cut(field.getAttribute('name') ?? field.id ?? '', 80);
      if (choice && name) {
        let group = groups.get(name);
        if (!group) {
          const set = field.closest('fieldset, [role="radiogroup"], [role="group"]');
          const legend = set && (set.querySelector('legend') ?? null);
          const title = legend ? textWithout(legend) : squash(set?.getAttribute('aria-label')) || (set ? titleNear(set) : '');
          group = { label: cut(title, 160), name, type, required: false, options: [] };
          groups.set(name, group);
          fields.push(group);
        }
        const option = cut([...(field.labels ?? [])].map(textWithout).join(' ') || field.value, 120);
        if (option && group.options.length < 40) group.options.push(option);
        group.required ||= required(field, raw);
        continue;
      }
      const entry = { label, name, type, required: required(field, raw) };
      if (type === 'select') entry.options = [...field.options].map((option) => cut(option.textContent, 120)).filter(Boolean).slice(0, 60);
      fields.push(entry);
    }
    for (const field of fields) {
      if (field.type === 'checkbox' && field.options?.length === 1 && !field.label) {
        field.label = field.options[0];
        delete field.options;
      }
    }
    return fields;
  };
  const submitOf = (scope) => {
    const button = [...scope.querySelectorAll('button, input[type="submit"], [role="button"]')].find((el) => shown(el) && (el.tagName !== 'BUTTON' || (el.getAttribute('type') ?? 'submit') === 'submit'));
    return button ? cut(button.tagName === 'INPUT' ? button.value : seenText(button) || button.textContent, 80) : '';
  };
  const hostOf = (address) => {
    try {
      return new URL(address, location.href).host.toLowerCase().replace(/^www\./, '');
    } catch {
      return '';
    }
  };
  const forms = [];
  for (const form of document.querySelectorAll('form')) {
    const fields = readFields(form.querySelectorAll('input, select, textarea'));
    if (fields.length) forms.push({ fields, submit: submitOf(form), action_host: form.getAttribute('action') ? hostOf(form.getAttribute('action')) : '(sent by script)', role: form.getAttribute('role') ?? '' });
  }
  const loose = [...document.querySelectorAll('input, select, textarea')].filter((field) => !field.closest('form'));
  if (loose.length) {
    const fields = readFields(loose);
    if (fields.filter((field) => field.type !== 'checkbox' && field.type !== 'radio').length >= 2) {
      const buttons = [...document.querySelectorAll('button')].filter((button) => !button.closest('form') && shown(button)).map((button) => cut(seenText(button) || button.textContent, 80));
      forms.push({ fields, submit: buttons.find((text) => /send|submit|enquire|request|book|get/i.test(text)) ?? '', action_host: '(sent by script)', role: '' });
    }
  }

  /* ------------------------------------------------------------------------------------------------- maps */
  const MAP_FRAME = /(google\.[a-z.]+\/maps|maps\.google\.|openstreetmap\.org|api\.mapbox\.com|maps\.apple\.com|bing\.com\/maps|storepoint|mapquest)/i;
  const MAP_BOX = '.gm-style, .mapboxgl-map, .leaflet-container, [data-type="inlineMap"], .inlineMap, .sqs-block-map, .map-block, [class*="google-map" i], [class*="googlemap" i], wix-iframe[title*="map" i]';
  const maps = [];
  const placeOf = (box) => {
    const named = '[data-address], [addresstodisplay], [data-location], [data-lat][data-lng], [data-context*="location"]';
    const inside = box.matches(named) ? [] : [...box.querySelectorAll(named)].slice(0, 1);
    const ancestors = [];
    for (let node = box, depth = 0; node && node.nodeType === 1 && depth < 6; node = node.parentElement, depth++) ancestors.push(node);
    for (const node of [...inside, ...ancestors]) {
      const address = node.getAttribute('data-address') || node.getAttribute('addresstodisplay') || node.getAttribute('data-location');
      const lat = node.getAttribute('data-lat');
      const lng = node.getAttribute('data-lng');
      if (address || (lat && lng)) return { place: cut(address ?? '', 200), lat: lat ? Number(lat) : null, lng: lng ? Number(lng) : null };
      const context = node.getAttribute('data-context');
      if (context && /location/.test(context)) {
        try {
          const where = JSON.parse(context).location ?? {};
          const place = [where.addressTitle, where.addressLine1, where.addressLine2, where.addressCountry].filter(Boolean).join(', ');
          return { place: cut(place, 200), lat: where.markerLat ?? where.mapLat ?? null, lng: where.markerLng ?? where.mapLng ?? null };
        } catch {
          /* Not JSON: look further up. */
        }
      }
    }
    const link = box.querySelector('a[href*="maps.google"], a[href*="google.com/maps"]');
    const ll = link && /[?&](?:ll|q|center)=(-?\d+\.\d+),(-?\d+\.\d+)/.exec(link.href);
    return ll ? { place: '', lat: Number(ll[1]), lng: Number(ll[2]) } : { place: cut(box.getAttribute('aria-label') ?? box.getAttribute('title') ?? '', 200), lat: null, lng: null };
  };
  for (const frame of document.querySelectorAll('iframe')) {
    const src = frame.src || frame.getAttribute('data-src') || '';
    if (MAP_FRAME.test(src)) maps.push({ how: 'embed', url: src.slice(0, 400), place: cut(frame.getAttribute('title') ?? '', 200) });
  }
  const boxes = [...document.querySelectorAll(MAP_BOX)].filter((box) => !box.parentElement?.closest(MAP_BOX));
  for (const box of boxes.slice(0, 10)) {
    const spot = placeOf(box);
    if (spot.place || (spot.lat !== null && spot.lng !== null)) maps.push({ how: 'drawn by script', ...spot });
  }

  /* -------------------------------------------- one walk over every box: notices, chat buttons, pictures, colours */
  const NOTICE = /announcement|notice-?bar|site-?notice|promo-?bar|alert-?bar|notification-?bar|top-?banner|marquee/i;
  const CONSENT = /cookie|consent|gdpr|privacy-?banner|cc-window|onetrust|cmp/i;
  const CHAT = /chat|messag|whatsapp|messenger|live-?help|talk to us|ask us/i;
  const BUTTON = 'button, input[type="submit"], input[type="button"], [role="button"], a[class*="button" i], a[class*="btn" i]';
  const notices = [];
  const launchers = [];
  const backgrounds = [];
  const buttons = new Map();
  const links = new Map();
  const headings = new Map();
  const grounds = new Map();
  const named = (el) => `${el.id ?? ''} ${el.className?.baseVal ?? el.className ?? ''} ${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('data-testid') ?? ''}`;
  const page = document.documentElement.scrollHeight;
  let seen = 0;
  for (const el of document.body?.querySelectorAll('*') ?? []) {
    if (++seen > 6000) break;
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'svg', 'path', 'OPTION'].includes(el.tagName)) continue;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;
    const said = named(el);

    if (NOTICE.test(said) && !CONSENT.test(said) && !el.parentElement?.closest('[class*="announcement" i], [id*="announcement" i]') && notices.length < 6) {
      for (const line of (el.innerText ?? '').split('\n').map((text) => cut(text, 500))) {
        if (line.length > 2 && !/^(close|dismiss|×|x|ok|got it)$/i.test(line) && !notices.includes(line)) notices.push(line);
      }
    }
    if ((style.position === 'fixed' || style.position === 'sticky') && box.width <= 420 && box.height <= 220 && box.bottom > innerHeight * 0.55) {
      const label = cut(el.getAttribute('aria-label') || el.getAttribute('title') || seenText(el), 80);
      if (CHAT.test(`${said} ${label}`) && !CONSENT.test(said) && !launchers.some((entry) => entry.label === label || el.contains(entry.el) || entry.el.contains(el))) {
        launchers.push({ label, el });
      }
    }
    for (const where of [null, '::before', '::after']) {
      const image = (where ? getComputedStyle(el, where) : style).backgroundImage;
      const url = /url\(["']?([^"')]+)["']?\)/.exec(image ?? '')?.[1];
      if (!url || url.startsWith('data:') || box.width < 200 || box.height < 100 || backgrounds.length >= 30) continue;
      if (!backgrounds.some((entry) => entry.url === url && entry.selector === selectorOf(el))) {
        backgrounds.push({ url, selector: selectorOf(el), top: Math.round(box.top + scrollY), width: Math.round(box.width), height: Math.round(box.height) });
      }
    }
    const own = hex(style.backgroundColor);
    if (own && box.width >= innerWidth * 0.5 && box.height >= 60) tally(grounds, own, Math.round(box.width * Math.min(box.height, page)));
    if (el.closest('[class*="cookie" i], [id*="cookie" i], [class*="consent" i], [id*="consent" i]')) continue;
    if (el.matches(BUTTON)) {
      const ground = hex(style.backgroundColor);
      // #efefef is Chrome's own grey for a button the site never styled.
      if (ground && !(ground === '#efefef' && /^(BUTTON|INPUT)$/.test(el.tagName))) tally(buttons, `${ground} ${hex(style.color) ?? ''}`.trim());
    } else if (el.tagName === 'A' && !el.closest('header, nav, footer, [role="banner"], [role="navigation"], [role="contentinfo"]') && squash(el.textContent)) {
      tally(links, hex(style.color));
    }
    if (/^H[1-3]$/.test(el.tagName) && squash(el.textContent)) tally(headings, hex(style.color));
  }

  // The page's own ground covers what no wide box of its own colour does.
  const covered = [...grounds.values()].reduce((sum, n) => sum + n, 0);
  tally(grounds, groundOf(document.body ?? document.documentElement), Math.max(0, innerWidth * page - covered));

  /* The ground a box is drawn on, as a visitor sees it: whatever is drawn under its edge (its own background, a box
     laid behind it, or a photo it sits over), else its parents'. */
  const groundUnder = (el) => {
    el.scrollIntoView({ block: 'center' });
    const box = el.getBoundingClientRect();
    const x = Math.min(innerWidth - 2, Math.max(1, box.left + 4));
    const y = Math.min(innerHeight - 2, Math.max(1, box.top + Math.min(box.height / 2, 40)));
    for (const node of document.elementsFromPoint(x, y)) {
      // The box's own content (its logo, a link) is drawn on the ground, not as it.
      if (node !== el && el.contains(node) && node.getBoundingClientRect().width < box.width * 0.6) continue;
      const style = getComputedStyle(node);
      if (/url\(/.test(style.backgroundImage) || ['IMG', 'VIDEO', 'CANVAS', 'PICTURE'].includes(node.tagName)) return { ground: null, picture: true };
      const colour = hex(style.backgroundColor);
      if (colour) return { ground: colour };
    }
    return { ground: groundOf(el) };
  };

  const wide = (el) => el.getBoundingClientRect().width >= innerWidth * 0.6;
  const textColour = (scope) => {
    const counts = new Map();
    for (const el of scope.querySelectorAll('a, p, span, li, h1, h2, h3, h4, button')) {
      if (shown(el) && squash(el.textContent)) tally(counts, hex(getComputedStyle(el).color));
    }
    return top(counts, 1)[0]?.[0] ?? hex(getComputedStyle(scope).color);
  };
  scrollTo(0, 0);
  // The page's header and footer: the element named so first, a box whose class only says so (a builder's
  // `header-background` layer, empty) only when there is none, and only one that holds something.
  const boxNamed = (sets, fits) => {
    for (const set of sets) {
      const found = [...document.querySelectorAll(set)].filter((el) => shown(el) && wide(el) && el.querySelector('a, img, svg, p') && fits(el));
      if (found.length) return found;
    }
    return [];
  };
  const headerBox = boxNamed(['header, [role="banner"]', '#header, #masthead, .site-header, .header', '[class*="header" i]'], (el) => el.getBoundingClientRect().top + scrollY < 200 && !el.closest('main, article'))[0];
  const footerBox = boxNamed(['footer, [role="contentinfo"]', '#footer, .site-footer, .footer', '[class*="footer" i]'], () => true).at(-1);

  return {
    url: location.href,
    title: cut(document.title, 200),
    forms: forms.slice(0, 12),
    maps: maps.slice(0, 10),
    notices: notices.slice(0, 10),
    launchers: launchers.map(({ label }) => ({ label })),
    frames: [...document.querySelectorAll('iframe')].map((frame) => frame.src || frame.getAttribute('data-src') || '').filter((src) => /^https?:/.test(src)).slice(0, 60).map((src) => src.slice(0, 400)),
    scripts: [...document.scripts].map((script) => script.src).filter((src) => /^https?:/.test(src)).slice(0, 150).map((src) => src.slice(0, 400)),
    backgrounds,
    colours: {
      page: groundOf(document.body ?? document.documentElement),
      text: hex(getComputedStyle(document.body ?? document.documentElement).color),
      header: headerBox ? { ...groundUnder(headerBox), text: textColour(headerBox) } : null,
      footer: footerBox ? { ...groundUnder(footerBox), text: textColour(footerBox) } : null,
      buttons: top(buttons).map(([pair, count]) => [...pair.split(' '), count]),
      links: top(links),
      headings: top(headings),
      grounds: top(grounds),
    },
  };
}
/* eslint-enable no-undef */

/* Waits until the page has added nothing for half a second (its scripts have drawn), `most` ms at the outside. */
const quiet = (most) => `new Promise((done) => {
  let timer;
  const stop = () => { observer.disconnect(); clearTimeout(timer); done(); };
  const observer = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(stop, 500); });
  observer.observe(document, { subtree: true, childList: true, characterData: true });
  timer = setTimeout(stop, 500);
  setTimeout(stop, ${Number(most)});
})`;

/* Walk down the page so what loads on scroll (a lazy form, a map, a booking widget) is drawn, then back up. */
const scroll = (most) => `(async () => {
  const step = innerHeight * 0.8;
  const end = Math.min(document.documentElement.scrollHeight, 30000);
  for (let y = 0; y < end; y += step) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 100)); }
  scrollTo(0, 0);
  await ${quiet(most)};
})()`;

const text = (value, most = 300) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, most);
const list = (value, most) => (Array.isArray(value) ? value.slice(0, most) : []);

/** What came back from a page, cut to the shapes and sizes the capture expects: it was written by the page. */
export function tidyReading(raw) {
  const field = (entry) => ({
    label: text(entry?.label, 160),
    name: text(entry?.name, 80),
    type: text(entry?.type, 20) || 'text',
    required: Boolean(entry?.required),
    ...(Array.isArray(entry?.options) ? { options: list(entry.options, 60).map((option) => text(option, 120)) } : {}),
  });
  const colour = (value) => (/^#[0-9a-f]{6}$/.test(value ?? '') ? value : null);
  const pair = (value) => (value && typeof value === 'object' ? { ground: colour(value.ground), ...(value.picture === true ? { picture: true } : {}), text: colour(value.text) } : null);
  const counted = (rows, width) => list(rows, 5).filter((row) => Array.isArray(row) && row.length === width + 1).map((row) => [...row.slice(0, width).map(colour), Number(row[width]) || 0]);
  const c = raw?.colours ?? {};
  return {
    url: text(raw?.url, 400),
    forms: list(raw?.forms, 12).map((form) => ({ fields: list(form?.fields, 40).map(field), submit: text(form?.submit, 80), action_host: text(form?.action_host, 120), role: text(form?.role, 20) })),
    maps: list(raw?.maps, 10).map((entry) => ({
      how: entry?.how === 'embed' ? 'embed' : 'drawn by script',
      ...(entry?.url ? { url: text(entry.url, 400) } : {}),
      place: text(entry?.place, 200),
      ...(Number.isFinite(entry?.lat) && Number.isFinite(entry?.lng) ? { lat: entry.lat, lng: entry.lng } : {}),
    })),
    notices: list(raw?.notices, 10).map((line) => text(line, 500)).filter(Boolean),
    launchers: list(raw?.launchers, 5).map((entry) => ({ label: text(entry?.label, 80) })),
    frames: list(raw?.frames, 60).map((src) => text(src, 400)).filter((src) => /^https?:\/\//.test(src)),
    scripts: list(raw?.scripts, 150).map((src) => text(src, 400)).filter((src) => /^https?:\/\//.test(src)),
    backgrounds: list(raw?.backgrounds, 30)
      .filter((entry) => /^https?:\/\//.test(entry?.url ?? ''))
      .map((entry) => ({ url: text(entry.url, 600), selector: text(entry.selector, 400), top: Number(entry.top) || 0, width: Number(entry.width) || 0, height: Number(entry.height) || 0 })),
    colours: {
      page: colour(c.page),
      text: colour(c.text),
      header: pair(c.header),
      footer: pair(c.footer),
      buttons: counted(c.buttons, 2),
      links: counted(c.links, 1),
      headings: counted(c.headings, 1),
      grounds: counted(c.grounds, 1),
    },
  };
}

async function readOne({ send, once, on }, url, { settle, timeout }) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  let stopDialogs = () => {};
  try {
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    stopDialogs = on((msg) => {
      if (msg.method === 'Page.javascriptDialogOpening' && msg.sessionId === sessionId) send('Page.handleJavaScriptDialog', { accept: false }, sessionId).catch(() => {});
    });
    await send('Page.enable', {}, sessionId);
    await send('Network.enable', {}, sessionId);
    await send('Network.setBlockedURLs', { urls: BLOCKED }, sessionId).catch(() => {});
    await send('Emulation.setDeviceMetricsOverride', DESKTOP, sessionId);
    // A page that never finishes loading (a stream, a poll) is read as it stands after a while.
    const loaded = once('Page.loadEventFired', sessionId, Math.max(3000, timeout - 10_000));
    const went = await send('Page.navigate', { url }, sessionId);
    if (went.errorText) throw new Error(went.errorText);
    await loaded;
    await send('Runtime.evaluate', { expression: quiet(settle), awaitPromise: true }, sessionId).catch(() => {});
    await send('Runtime.evaluate', { expression: scroll(Math.min(settle, 2000)), awaitPromise: true }, sessionId).catch(() => {});
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: `(${readThePage.toString()})()`, returnByValue: true, awaitPromise: false, timeout: 10_000 }, sessionId);
    if (exceptionDetails) throw new Error(text(exceptionDetails.exception?.description ?? exceptionDetails.text, 200));
    return result.value;
  } finally {
    stopDialogs();
    await Promise.race([send('Target.closeTarget', { targetId }).catch(() => {}), sleep(3000)]);
  }
}

/**
 * Reads each page in `urls` as Chrome draws it. Returns `{ readings, error }`: a Map of address to its reading (or
 * `{ error }` for a page that failed), and `error` when Chrome itself could not be used. `under` is where Chrome's
 * profile goes (the project's .look/); `perPage` is the most one page may take; `settle` the most it waits after
 * loading for the page's scripts to stop drawing.
 */
export async function readDrawn(urls, { under = null, perPage = 25_000, settle = 4000, onPage = () => {} } = {}) {
  const readings = new Map();
  let browser;
  let conn;
  try {
    browser = await launch({ under });
    conn = await connect(browser.wsUrl);
    await conn.send('Browser.setDownloadBehavior', { behavior: 'deny' }).catch(() => {});
  } catch (error) {
    if (browser) await close(browser, conn);
    return { readings, error: error.message };
  }
  let error = null;
  try {
    for (const url of urls) {
      const started = Date.now();
      let reading;
      if (!isPublicUrl(url)) reading = { error: 'not a public web address' };
      else {
        let timer;
        try {
          const raw = await Promise.race([
            readOne(conn, url, { settle, timeout: perPage }),
            new Promise((_, reject) => {
              timer = setTimeout(() => reject(new Error(`took longer than ${Math.round(perPage / 1000)}s`)), perPage);
            }),
          ]);
          reading = tidyReading(raw);
          if (new URL(reading.url || url).host.replace(/^www\./, '') !== new URL(url).host.replace(/^www\./, '')) reading = { error: `went to another site (${reading.url})` };
        } catch (failure) {
          reading = { error: text(failure.message, 200) };
        } finally {
          clearTimeout(timer);
        }
      }
      reading.ms = Date.now() - started;
      readings.set(url, reading);
      onPage(url, reading);
      if (conn.ws.readyState !== WebSocket.OPEN) {
        error = 'Chrome stopped';
        break;
      }
    }
  } finally {
    await close(browser, conn);
  }
  return { readings, error };
}

/* ------------------------------------------------------------------------------------------- the site's colours */

const add = (map, key, by) => key && map.set(key, (map.get(key) ?? 0) + by);
const ranked = (map, most = 5) => {
  const total = [...map.values()].reduce((sum, n) => sum + n, 0) || 1;
  return [...map].sort((a, b) => b[1] - a[1]).slice(0, most).map(([key, n]) => [key, Math.round((n / total) * 100) / 100]);
};

/**
 * The original site's colours from its drawn pages: the header's and the footer's ground and text, the buttons, the
 * links, the headings, the body text and the page grounds, each with its share. The home page counts double: it is
 * the page most visitors see first. `readings` are `{ url, colours }`, home page first.
 */
export function siteColours(readings) {
  const tallies = { header: new Map(), headerText: new Map(), footer: new Map(), footerText: new Map(), buttons: new Map(), links: new Map(), headings: new Map(), text: new Map(), grounds: new Map() };
  const pages = readings.filter((reading) => reading?.colours);
  pages.forEach(({ colours: c }, at) => {
    const weight = at === 0 ? 2 : 1;
    add(tallies.header, c.header?.picture ? 'picture' : c.header?.ground, weight);
    add(tallies.headerText, c.header?.text, weight);
    add(tallies.footer, c.footer?.picture ? 'picture' : c.footer?.ground, weight);
    add(tallies.footerText, c.footer?.text, weight);
    add(tallies.text, c.text, weight);
    for (const [ground, colour, n] of c.buttons ?? []) add(tallies.buttons, `${ground}${colour ? ` on-it ${colour}` : ''}`, n * weight);
    for (const [colour, n] of c.links ?? []) add(tallies.links, colour, n * weight);
    for (const [colour, n] of c.headings ?? []) add(tallies.headings, colour, n * weight);
    // A page's grounds by the share of it each covers, so a long page does not outweigh the others.
    const area = (c.grounds ?? []).reduce((sum, [, n]) => sum + n, 0) || 1;
    for (const [colour, n] of c.grounds ?? []) add(tallies.grounds, colour, (n / area) * weight);
    if (!(c.grounds ?? []).length) add(tallies.grounds, c.page, weight);
  });
  const first = (map) => ranked(map, 1)[0]?.[0] ?? null;
  // A header laid over a photo has no ground colour of its own. A site whose pages have no header box has none.
  const frame = (ground, text) =>
    !ground.size && !text.size ? null : first(ground) === 'picture' ? { ground: null, picture: true, text: first(text) } : { ground: first(ground), text: first(text) };
  return {
    note:
      "The original site's colours, read from its pages as Chrome drew them. The new site's palette starts from the logo; a logo with too little colour " +
      'to build from (black, white or one grey) takes its palette from these (references/style.md). Each list is most used first, with its share.',
    pages: pages.length,
    header: pages.length ? frame(tallies.header, tallies.headerText) : null,
    footer: pages.length ? frame(tallies.footer, tallies.footerText) : null,
    buttons: ranked(tallies.buttons).map(([key, share]) => {
      const [ground, colour] = key.split(' on-it ');
      return { ground, text: colour ?? null, share };
    }),
    links: ranked(tallies.links).map(([colour, share]) => ({ colour, share })),
    headings: ranked(tallies.headings).map(([colour, share]) => ({ colour, share })),
    text: first(tallies.text),
    grounds: ranked(tallies.grounds).map(([colour, share]) => ({ colour, share })),
  };
}
