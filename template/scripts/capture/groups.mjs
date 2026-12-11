/**
 * Splits a site's addresses into one-off pages and groups that share a layout (posts, products, suburb pages), by
 * address and sitemap, so it costs nothing; the pages saved from each group show how alike they really are.
 */
const INLINE = new Set([
  'a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'kbd', 'mark', 'q', 's', 'samp',
  'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr', 'font', 'img', 'picture', 'source', 'label',
  'input', 'button', 'script', 'style', 'noscript', 'svg', 'path', 'template', 'link', 'meta',
]);

function decoded(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** A path's parts, lower case, with a number written as '#': /2024/05/a-post/ is ['#', '#', 'a-post']. */
const partsOf = (url) =>
  decoded(new URL(url).pathname).split('/').filter(Boolean).map((part) => (/^\d+$/.test(part) ? '#' : part.toLowerCase()));

/** The type a sitemap's name gives its pages ('post', 'product'), or '' for a site's own pages: page, pages, main. */
export function sitemapType(name = '') {
  let words = name.toLowerCase().replace(/\.xml(\.gz)?$/, '').split(/[^a-z]+/).filter((w) => w && !['sitemap', 'wp', 'index', 'xml'].includes(w));
  if (words[0] === 'posts' && words.length > 1) words = words.slice(1); // WordPress's own: wp-sitemap-posts-<type>-1.xml
  const type = words.join('-').replace(/s$/, '');
  return ['page', 'main'].includes(type) ? '' : type;
}

/* A box a site names as its menu or header: <nav class="main-menu">, <ul id="navigation">, <div id="header">. */
const MENU_WORDS = new Set(['nav', 'navbar', 'navigation', 'menu', 'menubar', 'mainmenu', 'mainnav', 'topmenu', 'topnav', 'navmenu', 'header', 'masthead']);
const named = (el, words) =>
  `${el.attribs.id ?? ''} ${el.attribs.class ?? ''}`.toLowerCase().split(/[\s_-]+/).some((word) => words.has(word));
const FOOTER = new Set(['footer', 'colophon']);
const PAGE = 'main, article, h1, footer, [role=main], [role=contentinfo]';

/**
 * The addresses a page's main menu links to: its header and navigation, by tag, role or name, never its footer. A box
 * that holds the page's main content, an article or its H1 is not a menu, whatever it is called (a body classed
 * "menu-closed"); the boxes inside it still can be.
 */
export function menuLinks($, base) {
  const links = new Set();
  $('header, nav, [role=banner], [role=navigation], [id], [class]').each((_, el) => {
    if (['html', 'body', 'main', 'article', 'footer'].includes(el.name)) return;
    if (!['header', 'nav'].includes(el.name) && !['banner', 'navigation'].includes(el.attribs.role) && !named(el, MENU_WORDS)) return;
    const box = $(el);
    if (box.find(PAGE).length) return;
    if (box.parents('footer, article, [role=contentinfo]').length) return;
    // A wrapper classed for its footer ("et_pb_footer_columns4" on the body) holds the whole page: only a footer box counts.
    if ([el, ...box.parents().toArray()].some((up) => named(up, FOOTER) && !['html', 'body'].includes(up.name) && !$(up).find(PAGE).length)) return;
    box.find('a[href]').each((_, a) => {
      try {
        links.add(new URL(a.attribs.href, base).href);
      } catch {
        // Not an address.
      }
    });
  });
  return [...links];
}

/* Lists of posts by tag, category, author or month: a CMS makes them, and a rebuild usually leaves them out. */
const ARCHIVE = /^\/(tags?|categor(y|ies)|authors?|archives?|topics?)\/\*(\/[*#])*$|^\/#(\/#)*$|^\/page\/#$/;
export const looksLikeArchive = (pattern) => ARCHIVE.test(pattern);

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The addresses a group's pattern covers, as a test: '/blog/*', '/#/#/*', '/tiling-*' or '/*-perth'. */
export function patternTest(pattern) {
  const source = pattern.split('/').filter(Boolean).map((part) => {
    if (part === '*') return '[^/]+';
    if (part === '#') return '\\d+';
    return part.split('*').map(escape).join('[^/]+');
  }).join('/');
  const test = new RegExp(`^/${source}/?$`, 'i');
  return (url) => test.test(decoded(new URL(url).pathname));
}

/**
 * A group needs `min` pages; one found only by a shared word in the address needs `affixMin`, a weaker sign. A page
 * marked `menu` (the main menu links to it) is a main page, never a group's: it is not counted towards one either.
 */
export function groupPages(pages, { min = 12, affixMin = 40 } = {}) {
  const groups = [];
  let rest = pages.filter((page) => !page.menu).map((page) => ({ ...page, parts: partsOf(page.url) }));
  const ids = new Set();
  const take = (id, pattern, why, members) => {
    let unique = id || 'group';
    for (let n = 2; ids.has(unique); n++) unique = `${id}-${n}`;
    ids.add(unique);
    groups.push({ id: unique, pattern, why, urls: members.map((m) => m.url) });
    const taken = new Set(members);
    rest = rest.filter((page) => !taken.has(page));
  };
  const collect = (keyOf) => {
    const sets = new Map();
    for (const page of rest) {
      const key = keyOf(page);
      if (key) sets.set(key, [...(sets.get(key) ?? []), page]);
    }
    return [...sets].sort((a, b) => b[1].length - a[1].length);
  };

  // 1. A shared folder: /blog/*, /products/*, /2024/05/*.
  const folder = (page) => (page.parts.length > 1 ? `/${[page.parts[0], ...page.parts.slice(1).map((p) => (p === '#' ? '#' : '*'))].join('/')}` : null);
  for (const [pattern, members] of collect(folder)) {
    if (members.length >= min) take(members[0].parts[0] === '#' ? 'dated' : members[0].parts[0], pattern, 'address', members);
  }
  // 2. Pages at the top level that a sitemap lists as one type (posts, products).
  for (const [type, members] of collect((page) => sitemapType(page.sitemap))) {
    if (members.length >= min) take(type, `(${members[0].sitemap})`, 'sitemap', members);
  }
  // 3. Top-level pages whose addresses start or end with the same word: /tiling-<suburb>/.
  for (;;) {
    const single = (page) => (page.parts.length === 1 && page.parts[0].includes('-') ? page.parts[0].split('-') : null);
    const starts = collect((page) => single(page) && `${single(page)[0]}-*`);
    const ends = collect((page) => single(page) && `*-${single(page).at(-1)}`);
    const best = [starts[0], ends[0]].filter(Boolean).sort((a, b) => b[1].length - a[1].length)[0];
    if (!best || best[1].length < affixMin) break;
    take(`${best[0].replace(/[*-]/g, '')}-pages`, `/${best[0]}`, 'address', best[1]);
  }
  const grouped = new Set(groups.flatMap((group) => group.urls));
  return { groups, oneOff: pages.map((page) => page.url).filter((url) => !grouped.has(url)) };
}

/** Those the home page links first, then an even spread. */
export function pickSample(urls, count, preferred = new Set()) {
  const picked = urls.filter((url) => preferred.has(url)).slice(0, 2);
  const others = urls.filter((url) => !picked.includes(url));
  const want = Math.min(count, urls.length) - picked.length;
  for (let i = 0; i < want; i++) {
    const url = others[Math.floor((i * (others.length - 1)) / Math.max(1, want - 1))];
    if (!picked.includes(url)) picked.push(url);
  }
  return picked;
}

/** The set of tag paths in the body, text and inline tags left out. */
export function layoutSignature($) {
  const paths = new Set();
  const walk = (node, path, depth) => {
    for (const child of node.children ?? []) {
      if (child.type !== 'tag' || INLINE.has(child.name)) continue;
      const next = `${path}/${child.name}`;
      paths.add(next);
      if (depth < 9) walk(child, next, depth + 1);
    }
  };
  const body = $('body')[0];
  if (body) walk(body, '', 0);
  return paths;
}

const shingles = (text, size = 5) => {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const set = new Set();
  for (let i = 0; i + size <= words.length; i++) set.add(words.slice(i, i + size).join(' '));
  return set;
};

function alike(a, b) {
  if (!a.size && !b.size) return 1;
  let shared = 0;
  for (const item of a) if (b.has(item)) shared++;
  return shared / (a.size + b.size - shared);
}

function average(sets) {
  let total = 0;
  let pairs = 0;
  for (let i = 0; i < sets.length; i++) {
    for (let j = i + 1; j < sets.length; j++) {
      total += alike(sets[i], sets[j]);
      pairs++;
    }
  }
  return pairs ? Math.round((total / pairs) * 100) / 100 : null;
}

/** Lines also on the home page are menus and footer, so they are left out. `samples` are `{ signature, lines }`. */
export function groupStats(samples, homeLines = new Set()) {
  const texts = samples.map((sample) => sample.lines.filter((line) => !homeLines.has(line)).join(' '));
  return {
    layoutAlike: average(samples.map((sample) => sample.signature)),
    textAlike: average(texts.map((text) => shingles(text))),
    words: samples.length ? Math.round(texts.reduce((sum, text) => sum + text.split(/\s+/).filter(Boolean).length, 0) / samples.length) : 0,
  };
}
