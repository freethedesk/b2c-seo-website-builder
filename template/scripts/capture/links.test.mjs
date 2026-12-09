// The web addresses a capture holds, which a button the new site adds may go to.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { capturedLinks, linkKey } from './links.mjs';

test("the capture's text files and inventory give the addresses, matched by host and path", () => {
  const capture = mkdtempSync(join(tmpdir(), 'links-'));
  mkdirSync(join(capture, 'pages'));
  writeFileSync(join(capture, 'shared.txt'), '--- header ---\n[a] Online Store -> https://www.shop.example.net/store?share=true&id=1\n');
  writeFileSync(join(capture, 'pages/gifts.txt'), '[a] Buy a gift card -> https://pay.example.net/gift-cards/\n');
  writeFileSync(join(capture, 'inventory.json'), JSON.stringify({ booking: [{ url: 'https://book.example.net/salon' }] }));
  writeFileSync(join(capture, 'images.json'), JSON.stringify({ a: { url: 'https://cdn.example.net/a.jpg' } }));
  const links = capturedLinks(capture);
  assert.deepEqual([...links].sort(), ['book.example.net/salon', 'pay.example.net/gift-cards', 'shop.example.net/store']);
  assert.ok(links.has(linkKey('https://shop.example.net/store/')));
  assert.equal(linkKey('mailto:a@example.com'), null);
  assert.equal(capturedLinks(join(capture, 'none')), null);
});
