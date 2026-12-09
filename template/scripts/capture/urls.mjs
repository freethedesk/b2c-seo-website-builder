/**
 * Addresses: which ones are pages of the site, what file each page is saved as, and what the sitemaps list.
 * The special cases each come from a real site that an earlier version of the capture got wrong.
 */
import { gunzipSync } from 'node:zlib';

import { get, sleep } from './net.mjs';

export const DOCS = /\.(pdf|docx?|xlsx?)$/i;

/** Where a file is kept: its host and top two folders. */
const placeOf = (address) => {
  const url = new URL(address);
  return `${url.host}/${url.pathname.split('/').slice(1, -1).slice(0, 2).join('/')}`;
};

/**
 * A site's files often sit on another host: its builder's storage, or a CDN. A document there is the site's own
 * when the site's images are kept in the same place. Returns the documents to save and the ones left alone.
 */
export function ownDocuments(documents, imageAddresses) {
  const places = new Set(imageAddresses.map(placeOf));
  const own = documents.filter((address) => places.has(placeOf(address)));
  return { own, others: documents.filter((address) => !own.includes(address)) };
}
const IMAGES = /\.(png|jpe?g|webp|gif|svg)(\?|$)/i;
/* Not pages: feeds, the CMS's own endpoints, and Cloudflare's email-protection links. */
const NOT_PAGE = /^\/(cdn-cgi|wp-admin|wp-json|wp-login\.php|xmlrpc\.php)(\/|$)|\/feed\/?$/i;
/* Not pages but actions: putting a product in the cart, the wish list or a comparison, and a comment's reply link. A
   shop links one from every product tile, and each answers with the page it was asked from. */
const ACTION =
  /[?&](add[-_]to[-_](cart|wishlist|compare|quote)|add_to_wishlist|remove[-_](item|from[-_](cart|wishlist|compare))|removed[-_]item|undo[-_]item|wishlist[-_]action|yith[-_]wcwl[-_]\w+|replytocom|_wpnonce|wc-ajax)=|[?&]action=[^&#]*(cart|wishlist|compare)/i;
export const isAction = (url) => {
  try {
    return ACTION.test(new URL(url, 'https://x.invalid').search);
  } catch {
    return false;
  }
};

export const bare = (hostname) => hostname.toLowerCase().replace(/^www\./, '');

function decoded(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** The file name a page is saved under, from its address. */
export function slugFor(url) {
  const parsed = new URL(url);
  const path = decoded(parsed.pathname).replace(/^\/+|\/+$/g, '');
  const query = parsed.search.slice(1);
  // WordPress on plain permalinks names every page by its query alone (/?page_id=243), and a root address named by
  // a taxonomy query (/?homes_tax=single-storey) is a page too: without the query they would all be "home".
  const keep = /(^|&)(page_id|p)=\d+/.test(query) || (!path && /(^|&)\w+_tax=/.test(query));
  const joined = [path, keep ? query : ''].filter(Boolean).join('-');
  // A page at /home/ is not the root, and WordPress's search page (/?s=) is the root with a query.
  if (joined.toLowerCase() === 'home') return 'home-path';
  if (!joined && /(^|&)s=/.test(query)) return 'search';
  return joined.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'home';
}

/** The site's addresses on one scheme and host, so http and www variants of a page are one page. */
export function createSite(origin) {
  const root = new URL(origin);
  const host = bare(root.hostname);
  const isSame = (url) => bare(new URL(url).hostname) === host;
  return {
    origin: root.origin,
    home: `${root.origin}/`,
    host,
    isSame,
    /** A page's address in the site's own form, or null when it is another site, a file or not a page. */
    clean(url, base) {
      let parsed;
      try {
        parsed = new URL(url, base ?? root.origin);
      } catch {
        return null;
      }
      if (!/^https?:$/.test(parsed.protocol) || bare(parsed.hostname) !== host) return null;
      parsed.hash = '';
      parsed.protocol = root.protocol;
      parsed.host = root.host;
      if (DOCS.test(parsed.pathname) || IMAGES.test(parsed.pathname + parsed.search) || NOT_PAGE.test(parsed.pathname) || ACTION.test(parsed.search)) return null;
      return parsed.href;
    },
    /** One key per page: /about and /about/ are the same page. */
    key(url) {
      const parsed = new URL(url);
      return `${parsed.pathname.replace(/\/+$/, '')}${parsed.search}`;
    },
  };
}

/* A sitemap's addresses, bare or wrapped in CDATA as some SEO plugins write them. */
const LOC = /<loc>\s*(?:<!\[CDATA\[\s*)?([^<\s\]]+)\s*(?:\]\]>\s*)?<\/loc>/g;
const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'" };

export function locsOf(xml) {
  return [...xml.matchAll(LOC)].map((m) => m[1].replace(/&(amp|lt|gt|quot|#39|apos);/g, (entity) => ENTITIES[entity]));
}

/* Sitemaps of archives, not pages: a CMS lists every tag, author and category as a page of its own. */
const NOT_PAGES = new RegExp(
  '(attachment|author|category|tag|product_cat|project_category|events_category|post_tag|format)-?sitemap' +
    '|sitemap-(categories|tags|archives|authors?)\\.xml|wp-sitemap-(taxonomies|users)-',
  'i',
);
export const isArchiveSitemap = (url) => NOT_PAGES.test(url);

/* A store's child sitemaps carry a query (sitemap_products_1.xml?from=..), so .xml is read off the path. */
const isXml = (url) => {
  try {
    return /\.xml(\.gz)?$/i.test(new URL(url).pathname);
  } catch {
    return false;
  }
};
const fileName = (url) => new URL(url).pathname.split('/').pop();

/**
 * Every page the site's sitemaps list, each with the sitemap that listed it. All the sitemaps are read, not the
 * first that answers: a stale hand-made sitemap.xml can sit beside a plugin's current one.
 */
export async function readSitemaps(origin, { maxFiles = 300, pause = 200 } = {}) {
  const queue = [];
  const robots = await get(`${origin}/robots.txt`, { timeout: 15_000, maxBytes: 1_000_000 });
  if (robots.ok) {
    for (const m of robots.bytes.toString('utf8').matchAll(/^\s*sitemap:\s*(\S+)/gim)) queue.push({ url: m[1], depth: 0 });
  }
  for (const name of ['sitemap.xml', 'sitemap_index.xml', 'wp-sitemap.xml']) queue.push({ url: `${origin}/${name}`, depth: 0 });

  const pages = [];
  const read = [];
  const skipped = [];
  const seen = new Set();
  while (queue.length && seen.size < maxFiles) {
    const { url, depth } = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    await sleep(pause);
    const res = await get(url, { timeout: 20_000 });
    if (!res.ok) continue;
    let xml;
    try {
      xml = (/\.gz$/i.test(new URL(url).pathname) ? gunzipSync(res.bytes) : res.bytes).toString('utf8');
    } catch {
      continue;
    }
    if (!xml.includes('<loc>')) continue;
    read.push(fileName(url));
    const locs = locsOf(xml);
    for (const loc of locs) if (!isXml(loc)) pages.push({ url: loc, sitemap: fileName(url) });
    if (depth >= 3) continue;
    const children = locs.filter(isXml);
    for (const child of children.filter(isArchiveSitemap)) skipped.push(fileName(child));
    // The pages sitemap first and posts last: where a limit applies, the site's own pages come before its posts.
    const order = (child) => (/\/page-?sitemap|\/sitemap-pages/.test(child) ? 0 : /\/post-?sitemap|\/sitemap-posts/.test(child) ? 2 : 1);
    const wanted = children.filter((child) => !isArchiveSitemap(child)).sort((a, b) => order(a) - order(b));
    queue.unshift(...wanted.map((child) => ({ url: child, depth: depth + 1 })));
  }
  return { pages, read, skipped: [...new Set(skipped)] };
}
