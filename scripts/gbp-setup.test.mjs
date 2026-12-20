import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { categoriesHtml, LINK_TAG, PHOTOS_PUT, setupHtml, summary, tagged, validate } from './gbp-setup.mjs';

const script = join(dirname(fileURLToPath(import.meta.url)), 'gbp-setup.mjs');
const work = mkdtempSync(join(tmpdir(), 'gbp-setup-'));
after(() => rmSync(work, { recursive: true, force: true }));

/** A made-up mobile locksmith with a site and no Google profile, as the set-up step would write it. */
function setup() {
  return {
    business: 'Brasswick Mobile Locksmiths',
    site: 'https://www.brasswick-locks.example/',
    made_at: '2026-12-20',
    fields: {
      name: { label: 'confirmed', text: 'Brasswick Mobile Locksmiths' },
      categories: { label: 'inferred', basis: '4 of the top 5 for "locksmith" have it as their main category', main: 'Locksmith', extra: [{ text: 'Key duplication service', note: '2 of the top 5 for "spare keys" hold it' }] },
      visit: { label: 'inferred', basis: 'the site shows no shop customers come to; it drives to them', answer: 'no' },
      areas: { label: 'inferred', basis: 'the 20 suburbs nearest your base; your site names 3 of them', items: Array.from({ length: 20 }, (_, n) => ({ text: `Example Suburb ${n + 1} WA` })) },
      phone: { label: 'confirmed', text: '(08) 9000 0000' },
      website: { label: 'confirmed', text: 'https://www.brasswick-locks.example/' },
      hours: { label: 'not-present' },
      services: { label: 'confirmed', items: [{ text: 'Lockouts', detail: 'Locked out of your home or car? We come to you.', google: false }, { text: 'Lock rekeying', google: true }] },
      description: { label: 'inferred', basis: 'written from your home and about pages', text: 'Brasswick Mobile Locksmiths is a mobile locksmith for homes and businesses across the northern suburbs. We open lockouts, rekey and replace locks, and cut spare keys on site, from our fully fitted van.' },
      opening_date: { label: 'confirmed', text: '2009', basis: 'your site says "since 2009"' },
      links: { label: 'not-present' },
    },
  };
}

test('a business with no profile gets a set-up report: every label, copy buttons, the photos card not present, and no fix or risk wording', () => {
  const html = setupHtml(setup());
  for (const label of ['Confirmed', 'Inferred', 'Not present']) assert.ok(html.includes(`>${label}</span>`), label);
  assert.ok((html.match(/class="copy"/g) ?? []).length >= 25, 'a copy button for each copyable field');
  assert.match(html, /<li class="card" id="field-photos"><h3 class="card__title"><span class="card__end">Photos <span class="tag tone-not-present">Not present<\/span>/);
  assert.ok(html.includes(PHOTOS_PUT));
  assert.match(html, /id="field-verify"/);
  assert.ok(!/\b(risk|fix first|worth fixing|the fix:)/i.test(html.replace(/<style>[\s\S]*?<\/style>/, '')), 'nothing to fix yet');
  assert.ok(html.includes(`brasswick-locks.example/?${LINK_TAG.replace(/&/g, '&amp;')}`), 'the website link carries the tag');
  assert.ok(!html.includes('id="field-address"'), 'no address where customers do not visit');
  assert.ok(html.indexOf('field-name') < html.indexOf('field-categories') && html.indexOf('field-areas') < html.indexOf('field-phone') && html.indexOf('field-links') < html.indexOf('field-photos'), "Google's order");
  assert.match(summary(setup()), /5 confirmed, 4 inferred, 3 not present/);
});

test('the address shows, and is required, where customers visit', () => {
  const shop = setup();
  shop.fields.visit = { label: 'confirmed', answer: 'yes' };
  assert.ok(validate(shop).includes('fields.address is missing'));
  shop.fields.address = { label: 'confirmed', text: '4 Example Rd, Exampleton WA 6000' };
  assert.deepEqual(validate(shop), []);
  assert.match(setupHtml(shop), /id="field-address"/);
});

test('validation refuses a missing field, an unknown label, a guess with no basis and a description that breaks the rules', () => {
  assert.deepEqual(validate(setup()), []);
  const missing = setup();
  delete missing.fields.phone;
  assert.ok(validate(missing).includes('fields.phone is missing'));
  const unknown = setup();
  unknown.fields.name.label = 'probably';
  assert.ok(validate(unknown).some((line) => /label "probably" is not confirmed, inferred or not-present/.test(line)));
  const bare = setup();
  delete bare.fields.categories.basis;
  assert.ok(validate(bare).some((line) => /categories is inferred with no "basis"/.test(line)));
  const empty = setup();
  empty.fields.phone = { label: 'confirmed' };
  assert.ok(validate(empty).some((line) => /phone is confirmed with no value/.test(line)));
  const linked = setup();
  linked.fields.description.text += ' Visit www.brasswick-locks.example today.';
  assert.ok(validate(linked).some((line) => /links/.test(line)));
  const many = setup();
  many.fields.areas.items.push({ text: 'Example Suburb 21 WA' });
  assert.ok(validate(many).some((line) => /Google takes 20/.test(line)));
  const visit = setup();
  visit.fields.visit = { label: 'not-present' };
  assert.ok(validate(visit).some((line) => /visit is never not-present/.test(line)));
});

test('the categories card has the ones we recommend, then the ones that might fit, each with its note and a copy button', () => {
  const field = setup().fields.categories;
  assert.ok(!categoriesHtml(field).includes('Might fit'), 'no maybe list, no second heading');
  field.maybe = [{ text: 'Safe supplier', note: 'a rival holds it' }, { text: 'Security system installer', note: 'your site mentions alarms' }];
  assert.deepEqual(validate({ ...setup(), fields: { ...setup().fields, categories: field } }), []);
  const html = categoriesHtml(field);
  assert.ok(html.indexOf('We recommend') < html.indexOf('Key duplication service') && html.indexOf('Key duplication service') < html.indexOf('Might fit: pick the ones you do'), 'recommended first, then the maybes');
  assert.ok(html.indexOf('Might fit') < html.indexOf('Safe supplier') && html.includes('your site mentions alarms'));
  assert.equal((html.match(/class="copy"/g) ?? []).length, 4, 'a copy button for every category');
  assert.ok(!html.includes('room for'), 'no room note while they all fit');
  field.maybe = Array.from({ length: 9 }, (_, n) => ({ text: `Example category ${n + 1}`, note: 'a rival holds it' }));
  assert.ok(categoriesHtml(field).includes('Google takes 9 besides the main one: room for 8 of these.'));
  const whole = setup();
  whole.fields.categories.maybe = [{ text: 'Safe supplier', note: 'a rival holds it' }];
  assert.match(summary(whole), /2 recommended, 1 more that might fit/);
});

test('validation refuses a category given twice, and a maybe with no note', () => {
  const twice = setup();
  twice.fields.categories.maybe = [{ text: 'key duplication service', note: 'a rival holds it' }];
  assert.ok(validate(twice).some((line) => /"key duplication service" is in maybe and is already in extra/.test(line)));
  const main = setup();
  main.fields.categories.maybe = [{ text: 'Locksmith', note: 'a rival holds it' }];
  assert.ok(validate(main).some((line) => /is already the main category/.test(line)));
  const extraMain = setup();
  extraMain.fields.categories.extra.push({ text: 'Locksmith' });
  assert.ok(validate(extraMain).some((line) => /"Locksmith" is in extra and is already the main category/.test(line)));
  const bare = setup();
  bare.fields.categories.maybe = [{ text: 'Safe supplier' }];
  assert.ok(validate(bare).some((line) => /each maybe is \{ "text", "note" \}/.test(line)));
  const notList = setup();
  notList.fields.categories.maybe = 'Safe supplier';
  assert.ok(validate(notList).some((line) => /maybe is a list/.test(line)));
});

test('the tracking tag is added once, after any query the address has', () => {
  assert.equal(tagged('https://a.example/'), `https://a.example/?${LINK_TAG}`);
  assert.equal(tagged('https://a.example/?x=1'), `https://a.example/?x=1&${LINK_TAG}`);
  assert.equal(tagged(`https://a.example/?${LINK_TAG}`), `https://a.example/?${LINK_TAG}`);
});

test('the script writes setup.html, and refuses a setup.json validation refuses', async () => {
  const dir = join(work, 'brasswick');
  mkdirSync(join(dir, 'data'), { recursive: true });
  writeFileSync(join(dir, 'data/setup.json'), JSON.stringify(setup()));
  const { stdout } = await promisify(execFile)('node', [script, '--dir', dir]);
  assert.match(stdout, /setup\.html/);
  assert.match(readFileSync(join(dir, 'setup.html'), 'utf8'), /Brasswick Mobile Locksmiths/);
  const bad = setup();
  bad.fields.hours.label = 'unknown';
  writeFileSync(join(dir, 'data/setup.json'), JSON.stringify(bad));
  await assert.rejects(promisify(execFile)('node', [script, '--dir', dir]), (error) => error.code === 1 && /label "unknown"/.test(error.stderr));
});
