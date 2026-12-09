#!/usr/bin/env node
/**
 * Saves a shop's products and collections as data, so listing and product pages are drawn from it and no agent
 * writes a product page by hand. Today it reads a Shopify shop's public feed (scripts/capture/shopify.mjs).
 *
 *   node scripts/shop.mjs <site>                  save every product and every collection
 *   node scripts/shop.mjs members <handle,...>    save which products these collections hold, in the shop's order
 *                                                 (`all` for every collection that has products)
 *   node scripts/shop.mjs status                  print what is saved
 *
 *   --out <folder>     where to write (default: capture/shop)
 *   --pause <ms>       wait between requests (default: 1500)
 *   --max <n>          the most products to save (default: 20000)
 *
 * Writes, in the output folder:
 *   shop.json          the shop's address, name and currency, when it was read, and whether the read was whole
 *   products.json      every product: title, brand, type, tags, description, images, choices, prices, stock
 *   collections.json   every collection: title, description, image, its product count, and its products once read
 *
 * Prices and stock are as the shop showed them when it was read: shop.json carries the date.
 * The feed is untrusted input: it is parsed and saved, never run, and nothing is written outside the output folder.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { get, sleep } from './capture/net.mjs';
import { PAGE_SIZE, feedList, readCollection, readFeed, readProduct, summarise } from './capture/shopify.mjs';

const VALUE_FLAGS = new Set(['out', 'pause', 'max']);
const flags = {};
const words = [];
for (let i = 2; i < process.argv.length; i++) {
  const arg = process.argv[i];
  if (!arg.startsWith('--')) words.push(arg);
  else flags[arg.slice(2)] = VALUE_FLAGS.has(arg.slice(2)) ? process.argv[++i] : true;
}
if (flags.help) {
  console.log('usage: node scripts/shop.mjs <site> | members <handle,...|all> | status   [--out capture/shop] [--pause 1500] [--max 20000]');
  process.exit(0);
}
const command = ['members', 'status'].includes(words[0]) ? words.shift() : 'read';
const out = resolve(flags.out ?? 'capture/shop');
const pause = Number(flags.pause ?? 1500);
const maxProducts = Number(flags.max ?? 20000);
const file = (name) => join(out, name);

function die(message) {
  console.error(`shop: ${message}`);
  process.exit(1);
}
const load = (name) => (existsSync(file(name)) ? JSON.parse(readFileSync(file(name), 'utf8')) : null);
const save = (name, data) => {
  mkdirSync(out, { recursive: true });
  writeFileSync(file(name), `${JSON.stringify(data, null, 1)}\n`);
};

/** One page of a feed, after the pause every request but the first waits. */
let asked = 0;
async function page(origin, path, key, number) {
  if (asked++) await sleep(pause);
  const answer = await get(`${origin}${path}?limit=${PAGE_SIZE}&page=${number}`, { accept: 'application/json' });
  const list = answer.ok ? feedList(answer.bytes, key) : null;
  if (!list) console.error(`shop: ${path} page ${number}: ${answer.error ?? 'not a feed'}`);
  return list;
}

async function read(address) {
  if (!address) die('give the shop\'s address: node scripts/shop.mjs <site>');
  let origin;
  try {
    origin = new URL(/^https?:/i.test(address) ? address : `https://${address}`).origin;
  } catch {
    die(`not an address: ${address}`);
  }
  // The first request also finds the address the shop answers at (with or without www).
  const first = await get(`${origin}/products.json?limit=1`, { accept: 'application/json' });
  if (!first.ok || !feedList(first.bytes, 'products')) {
    die(`no Shopify feed at ${origin} (${first.error ?? 'the answer is not a product list'}). Other shop systems are not read yet.`);
  }
  origin = new URL(first.url).origin;
  asked = 1;

  const about = await sleep(pause).then(() => get(`${origin}/meta.json`, { accept: 'application/json' }));
  let meta = {};
  try {
    if (about.ok) meta = JSON.parse(about.bytes.toString('utf8')) ?? {};
  } catch {
    /* A shop without this file still has its feed. */
  }

  const products = await readFeed((n) => page(origin, '/products.json', 'products', n), { maxItems: maxProducts });
  const collections = await readFeed((n) => page(origin, '/collections.json', 'collections', n));
  const seen = new Set();
  const productList = products.items.map(readProduct).filter((product) => product.handle && !seen.has(product.handle) && seen.add(product.handle));
  const collectionList = collections.items.map(readCollection).filter((collection) => collection.handle);

  save('products.json', productList);
  save('collections.json', collectionList);
  save('shop.json', {
    platform: 'shopify',
    feed: 'public',
    site: origin,
    name: typeof meta.name === 'string' ? meta.name : null,
    currency: typeof meta.currency === 'string' ? meta.currency : null,
    moneyFormat: typeof meta.money_format === 'string' ? meta.money_format : null,
    readOn: new Date().toISOString().slice(0, 10),
    complete: products.complete && collections.complete,
    products: productList.length,
    collections: collectionList.length,
  });
  report();
  if (!products.complete || !collections.complete) die('the feed stopped part way: what was read is saved. Run it again later.');
}

async function members(handles) {
  const shop = load('shop.json');
  const collections = load('collections.json');
  const products = load('products.json');
  if (!shop || !collections || !products) die(`nothing saved in ${out}: read the shop first`);
  const wanted = handles === 'all' ? collections.filter((c) => c.count !== 0).map((c) => c.handle) : String(handles ?? '').split(',').map((h) => h.trim()).filter(Boolean);
  if (!wanted.length) die('name the collections: node scripts/shop.mjs members <handle,handle>');
  const known = new Set(products.map((product) => product.handle));
  let failed = 0;
  for (const handle of wanted) {
    const collection = collections.find((c) => c.handle === handle);
    if (!collection) {
      console.error(`shop: no collection "${handle}"`);
      failed++;
      continue;
    }
    const feed = await readFeed((n) => page(shop.site, `/collections/${encodeURIComponent(handle)}/products.json`, 'products', n));
    if (!feed.complete) {
      failed++;
      continue;
    }
    collection.products = [...new Set(feed.items.map((item) => item.handle).filter(Boolean))];
    // A product the first read missed (added since, or past --max) is saved with the rest.
    for (const item of feed.items) if (item.handle && !known.has(item.handle)) known.add(item.handle) && products.push(readProduct(item));
    save('collections.json', collections);
    console.log(`shop: ${handle}: ${collection.products.length} products`);
  }
  save('products.json', products);
  if (failed) die(`${failed} of ${wanted.length} collections could not be read`);
}

function report() {
  const shop = load('shop.json');
  if (!shop) die(`nothing saved in ${out}`);
  const s = summarise(load('products.json') ?? [], load('collections.json') ?? []);
  const top = (list, n) => list.slice(0, n).map(([name, count]) => `${name} ${count}`).join(', ') || 'none';
  console.log(`shop: ${shop.name ?? shop.site} (${shop.site}), read ${shop.readOn}${shop.complete ? '' : ', NOT WHOLE'}`);
  console.log(`  products: ${s.products} (${s.inStock} in stock, ${s.soldOut} sold out, ${s.onSale} on sale, ${s.withChoices} with choices)`);
  console.log(`  prices: ${s.priceMin} to ${s.priceMax} ${shop.currency ?? ''}`.trimEnd());
  console.log(`  missing: ${s.noImage} without a picture, ${s.noDescription} without a description`);
  console.log(`  brands: ${s.vendors.length} (${top(s.vendors, 8)})`);
  console.log(`  types: ${s.types.length} (${top(s.types, 8)})`);
  console.log(`  collections: ${s.collections} (${s.emptyCollections} empty, members read for ${s.membersRead})`);
}

if (command === 'read') await read(words[0]);
else if (command === 'members') await members(words[0]);
else report();
