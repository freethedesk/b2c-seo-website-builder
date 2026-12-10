#!/usr/bin/env node
/**
 * Lists what a captured site does into capture/inventory.json, so the plan can keep every job a visitor can do there.
 * An earlier inventory's entries keep their positions: the plan points at them (`forms[0]`).
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { THIN_WORDS, buildInventory, keepPositions, readHtml } from './capture/inventory.mjs';

if (process.argv.includes('--help')) {
  console.log('usage: node scripts/inventory.mjs [--capture capture]   writes capture/inventory.json: what the captured site does');
  process.exit(0);
}
const at = process.argv.indexOf('--capture');
const folder = resolve(at === -1 ? 'capture' : process.argv[at + 1]);
const indexFile = join(folder, 'index.json');
if (!existsSync(indexFile)) {
  console.error(`inventory: no capture at ${folder}: run "npm run capture -- <site>" first`);
  process.exit(2);
}
const index = JSON.parse(readFileSync(indexFile, 'utf8'));
const mapFile = join(folder, 'site-map.json');
const records = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, 'utf8')).pages : [];
const groupOf = new Map(records.map((record) => [record.servedAt ?? record.url, record.group]));
const drawnFile = join(folder, 'drawn.json');
let drawn = {};
try {
  drawn = existsSync(drawnFile) ? (JSON.parse(readFileSync(drawnFile, 'utf8')).pages ?? {}) : {};
} catch {
  /* An unreadable drawn.json: the pages as served stand alone. */
}

const pages = [];
const missing = [];
for (const [url, file] of Object.entries(index.pages)) {
  const html = join(folder, 'html', file.replace(/^pages\//, '').replace(/\.txt$/, '.html'));
  if (!existsSync(html)) {
    missing.push(url);
    continue;
  }
  const reading = drawn[url];
  pages.push({ ...readHtml(readFileSync(html, 'utf8'), url), group: groupOf.get(url) ?? null, ...(reading && !reading.error ? { drawn: reading } : {}) });
}
if (!pages.length) {
  console.error(`inventory: none of the ${missing.length} saved pages has its HTML in ${join(folder, 'html')}: run the capture again`);
  process.exit(2);
}

const resources = join(folder, 'resources');
const inventoryFile = join(folder, 'inventory.json');
let previous = null;
try {
  previous = existsSync(inventoryFile) ? JSON.parse(readFileSync(inventoryFile, 'utf8')) : null;
} catch {
  /* An unreadable earlier inventory is written over. */
}
const inventory = keepPositions(previous, buildInventory(pages, { site: index.site, savedDocuments: new Set(existsSync(resources) ? readdirSync(resources) : []) }));
if (missing.length) inventory.not_read = { note: 'These saved pages have no HTML on this machine, so they are not in the inventory.', pages: missing };
writeFileSync(inventoryFile, `${JSON.stringify(inventory, null, 1)}\n`);

const { contact, forms, named_services: services } = inventory;
const phones = contact.phones.filter((phone) => !phone.fax);
const lines = [
  `inventory: ${pages.length} pages of ${index.site} -> ${join(folder, 'inventory.json')}${missing.length ? ` (${missing.length} not read: no HTML)` : ''}`,
  `  thin (<${THIN_WORDS} words): ${inventory.pages.filter((page) => page.thin).length}, empty: ${inventory.empty.length}, near-duplicate pairs: ${inventory.duplicates.length}`,
  `  forms: ${forms.length}${forms.length ? ` (${forms.slice(0, 5).map((form) => (form.embedded ? `${form.system} embed` : `${form.kind.split(' (')[0]}, ${form.fields.length} fields${form.drawn ? ', drawn by script' : ''}`)).join(', ')})` : ''}`,
  `  booking: ${[...new Set(inventory.booking.map((entry) => entry.system))].sort().join(', ') || 'none'}`,
  `  downloads: ${inventory.downloads.length} (${inventory.downloads.filter((entry) => entry.saved).length} saved), logins: ${inventory.logins.length}, maps: ${inventory.maps.length}, socials: ${inventory.socials.length}`,
  `  add-ons a visitor uses: ${inventory.addons.filter((entry) => entry.visitor).map((entry) => `${entry.name} (${entry.kind})`).join(', ') || 'none'}`,
  `  phones: ${phones.slice(0, 4).map((phone) => phone.number + (phone.tap_to_call ? '' : ' (not tap-to-call)')).join(', ') || 'none'}`,
  `  emails: ${contact.emails.slice(0, 4).map((entry) => entry.email).join(', ') || 'none'}`,
  `  addresses: ${contact.addresses.length}${contact.addresses.length ? ` (${contact.addresses[0].address})` : ''}`,
  `  licences: ${contact.licences.slice(0, 4).map((entry) => entry.as_written[0]).join(', ') || 'none'}`,
  `  named services (a heuristic): ${services.length}, ${services.filter((entry) => entry.page).length} with a page; without: ${services.filter((entry) => !entry.page).slice(0, 6).map((entry) => entry.name).join(', ')}`.slice(0, 300),
];
if (phones.length > 1 || contact.emails.length > 1 || contact.addresses.length > 1) lines.push('  more than one phone, email or address: check contact for conflicts');
console.log(lines.join('\n'));
