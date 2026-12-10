// The picker's tiles, drawn by the library: a tile to a page of the site is a plain link; one to another site opens in
// a new tab, nofollow, as every outside link does (lib/outside.ts), so check:links passes it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { load } from 'cheerio';
import { createJiti } from 'jiti';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = fileURLToPath(new URL('../src', import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
const { PickerTiles } = await jiti.import(`${src}/components/site/blocks.tsx`);

test('a picker tile to another site opens in a new tab, nofollow; one to a page of the site does not', () => {
  const items = [{ label: 'A blocked drain', href: '/services/blocked-drains/' }, { label: 'Shop online', href: 'https://shop.example.com/' }];
  const $ = load(renderToStaticMarkup(createElement(PickerTiles, { items, closing: { label: 'Book a service', href: 'https://book.example.com/' } })));
  const tiles = $('a').map((_, el) => [[$(el).attr('href'), $(el).attr('target') ?? '', $(el).attr('rel') ?? '', $(el).text().slice(-1)]]).get();
  assert.deepEqual(tiles, [
    ['/services/blocked-drains/', '', '', '→'],
    ['https://shop.example.com/', '_blank', 'nofollow noopener', '↗'],
    ['https://book.example.com/', '_blank', 'nofollow noopener', '↗'],
  ]);
});
