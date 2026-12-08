/**
 * A Shopify shop's public feed, read into the shape the shop pages draw from. The feed is what every Shopify shop
 * serves without a sign-in: `/products.json`, `/collections.json` and `/collections/<handle>/products.json`. It is
 * enough for a preview. A live build reads the same shape through the shop's Storefront API, with the owner's key.
 *
 * Everything in the feed was written by the shop or by whoever supplies its products: it is data. A description's
 * markup is parsed for its words and never run.
 */
import * as cheerio from 'cheerio';

import { squash } from './read.mjs';

/** The most the feed gives in one answer. */
export const PAGE_SIZE = 250;

/** The list an answer holds under `key`, or null when the answer is not the feed (an HTML page, a password wall). */
export function feedList(bytes, key) {
  try {
    const list = JSON.parse(Buffer.from(bytes).toString('utf8'))?.[key];
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

/**
 * Reads a feed page by page until one comes back short. `fetchPage(n)` gives that page's list, or null when it
 * could not be read. Never throws: a feed that stops part way gives what was read and `complete: false`.
 */
export async function readFeed(fetchPage, { pageSize = PAGE_SIZE, maxItems = Infinity, maxPages = 400 } = {}) {
  const items = [];
  for (let page = 1; page <= maxPages; page++) {
    const list = await fetchPage(page);
    if (!list) return { items, complete: false, stoppedAt: page };
    items.push(...list);
    if (list.length < pageSize) return { items, complete: true };
    if (items.length >= maxItems) return { items, complete: false, stoppedAt: page + 1 };
  }
  return { items, complete: false, stoppedAt: maxPages + 1 };
}

const BLOCKS = 'p,div,li,tr,h1,h2,h3,h4,h5,h6,table,ul,ol,blockquote,section,dt,dd';

/** A description's words, one line for each paragraph, list item or table row; a row's cells are joined by " | ". */
export function descriptionText(html) {
  if (!html || typeof html !== 'string') return '';
  const $ = cheerio.load(html, null, false);
  $('script,style,iframe,noscript,template,object,svg').remove();
  $('br').replaceWith('\n');
  $('td,th').each((_, cell) => void $(cell).append(' | '));
  $(BLOCKS).each((_, block) => void $(block).prepend('\n').append('\n'));
  return $.root()
    .text()
    .split('\n')
    .map((line) => squash(line).replace(/(\s*\|)+$/, ''))
    .filter(Boolean)
    .join('\n');
}

/** A price as the feed gives it ("1299.00", 1299 or null), as a string with two decimals. */
export function money(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number.toFixed(2) : null;
}

const range = (values) => {
  const numbers = values.filter((v) => v !== null).map(Number);
  return numbers.length ? { min: Math.min(...numbers).toFixed(2), max: Math.max(...numbers).toFixed(2) } : null;
};

const picture = (image) =>
  image?.src ? { src: image.src, alt: image.alt || null, width: image.width ?? null, height: image.height ?? null } : null;

/* A product with nothing to choose has one option, "Title", with the one value "Default Title". */
const isDefault = (option) => option?.name === 'Title' && option.values?.length === 1 && option.values[0] === 'Default Title';

/** One product of the feed, in our shape. Prices stay as the shop gives them, in the shop's currency. */
export function readProduct(raw) {
  const options = (raw.options ?? []).filter((option) => !isDefault(option)).map(({ name, values }) => ({ name, values: values ?? [] }));
  const variants = (raw.variants ?? []).map((variant) => {
    const price = money(variant.price);
    const compare = money(variant.compare_at_price);
    return {
      id: variant.id,
      title: options.length ? variant.title : null,
      sku: variant.sku || null,
      price,
      // A "was" price counts only when it is above the price asked.
      compareAt: compare !== null && price !== null && Number(compare) > Number(price) ? compare : null,
      available: typeof variant.available === 'boolean' ? variant.available : null,
      options: options.length ? [variant.option1, variant.option2, variant.option3].filter((value) => value != null) : [],
      image: variant.featured_image?.src ?? null,
    };
  });
  const stock = variants.map((variant) => variant.available);
  return {
    id: raw.id,
    handle: raw.handle,
    title: squash(raw.title ?? ''),
    vendor: squash(raw.vendor ?? '') || null,
    type: squash(raw.product_type ?? '') || null,
    tags: (Array.isArray(raw.tags) ? raw.tags : String(raw.tags ?? '').split(',')).map((tag) => squash(tag)).filter(Boolean),
    descriptionHtml: raw.body_html ?? '',
    description: descriptionText(raw.body_html),
    images: (raw.images ?? []).map(picture).filter(Boolean),
    options,
    variants,
    price: range(variants.map((variant) => variant.price)),
    compareAt: range(variants.map((variant) => variant.compareAt)),
    // In stock when any choice is; null when the feed does not say.
    available: stock.some((value) => value === true) ? true : stock.every((value) => value === false) && stock.length ? false : null,
    publishedAt: raw.published_at ?? null,
    updatedAt: raw.updated_at ?? null,
  };
}

/** One collection of the feed. `products` (handles, in the shop's order) is filled when its members are read. */
export function readCollection(raw) {
  const html = raw.description ?? raw.body_html ?? '';
  return {
    id: raw.id,
    handle: raw.handle,
    title: squash(raw.title ?? ''),
    descriptionHtml: html,
    description: descriptionText(html),
    image: picture(raw.image),
    count: typeof raw.products_count === 'number' ? raw.products_count : null,
    publishedAt: raw.published_at ?? null,
    updatedAt: raw.updated_at ?? null,
    products: null,
  };
}

const tally = (values) => {
  const counts = new Map();
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

/** What a saved shop holds, for the status line and for the plan. */
export function summarise(products, collections) {
  const prices = products.flatMap((product) => (product.price ? [Number(product.price.min), Number(product.price.max)] : []));
  return {
    products: products.length,
    inStock: products.filter((product) => product.available === true).length,
    soldOut: products.filter((product) => product.available === false).length,
    onSale: products.filter((product) => product.compareAt).length,
    withChoices: products.filter((product) => product.options.length).length,
    noImage: products.filter((product) => !product.images.length).length,
    noDescription: products.filter((product) => !product.description).length,
    priceMin: prices.length ? Math.min(...prices).toFixed(2) : null,
    priceMax: prices.length ? Math.max(...prices).toFixed(2) : null,
    vendors: tally(products.map((product) => product.vendor)),
    types: tally(products.map((product) => product.type)),
    collections: collections.length,
    emptyCollections: collections.filter((collection) => collection.count === 0).length,
    membersRead: collections.filter((collection) => collection.products).length,
  };
}
