// A page file checked on its own, against the real content contract.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createJiti } from 'jiti';

import { checkPage } from './check-page.mjs';

const src = fileURLToPath(new URL('../src', import.meta.url));
const schemas = await createJiti(import.meta.url, { alias: { '@': src } }).import(`${src}/lib/site-content.ts`);
const plan = {
  pages: [{ path: '/', kind: 'home' }, { path: '/drains/', kind: 'service' }, { path: '/about/', kind: 'page' }],
  redirects: [{ from: '/old-drains/', to: '/drains/#prices' }],
};
const have = new Set(['/images/drain.webp', '/resources/Price List.pdf']);
const check = (file, raw) => checkPage({ file, raw, schemas, plan, fileExists: (name) => have.has(name) });

const service = (changes = {}, body = '<h2 id="what">What we clear</h2>\n\nText. See [about us](/about/) and the [price list](/resources/Price%20List.pdf).\n\n<h2 id="prices">Prices</h2>\n\nText.\n') => {
  const front = {
    title: 'Blocked drains', menuLabel: 'blocked drains', path: '/drains/', order: 1,
    metaTitle: 'Blocked drains in Perth | Example', metaDescription: 'Blocked drains cleared.', h1: 'Blocked drains in Perth',
    lead: 'We clear drains.', summary: 'Drains cleared.', image: '/images/drain.webp', imageAlt: 'A drain being cleared',
    sections: ['what', 'prices'], ...changes,
  };
  return `---\n${Object.entries(front).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')}\n---\n${body}`;
};

test('a page that keeps to the contract and the plan passes', () => {
  assert.deepEqual(check('/x/src/content/services/drains.md', service()), []);
});

test('a block may sit straight under the hero, and a person or a logo names a file that is there', () => {
  const blocks = [
    { type: 'contact', after: 'hero', title: 'Ask', text: 'Send it.', formLabel: 'A message', details: { id: 'details', title: 'Details', lines: [{ label: 'Call', key: 'phone' }] } },
    { type: 'people', after: 'what', people: [{ name: 'Sam', image: '/images/drain.webp', imageAlt: 'Sam at work' }, { name: 'Alex', image: '/images/alex.webp', imageAlt: 'Alex' }] },
    { type: 'badges', items: [{ file: '/images/badge.png', alt: 'A member' }] },
  ];
  assert.deepEqual(check('/x/src/content/services/drains.md', service({ blocks })), ['/images/alex.webp: no such file in public/ or the capture', '/images/badge.png: no such file in public/ or the capture']);
});

test('each kind of slip is named', () => {
  assert.deepEqual(check('/x/src/content/services/drains.md', service({ colour: 'blue', order: 'first' })), [
    'frontmatter "order": Invalid input: expected number, received string',
    'frontmatter: Unrecognized key: "colour": colour',
  ]);
  assert.deepEqual(check('/x/src/content/services/drains.md', service({ sections: ['prices', 'what'] })), ['sections: the body has what, prices; the frontmatter lists prices, what']);
  assert.deepEqual(check('/x/src/content/services/drains.md', service({ sections: ['what'] })), ["sections: the body's h2 #prices is not listed", 'sections: the body has what; the frontmatter lists what'].slice(0, 1));
  assert.deepEqual(check('/x/src/content/services/drains.md', service({}, '## What we clear\n\nSee [old](/old-drains/) and [gone](/nowhere/).\n\n<h2 id="what">x</h2>\n<h2 id="prices">y</h2>\n')), [
    'body: the heading "What we clear" has no id: write it as <h2 id="...">',
    'link /old-drains/: the plan redirects that address: link to /drains/#prices',
    'link /nowhere/: not a page of the plan',
  ]);
  assert.deepEqual(
    check('/x/src/content/services/drains.md', service({ image: '/images/missing.webp', imageAlt: '', metaTitle: 'x'.repeat(61), photos: [{ file: '/images/drain.webp', alt: 'A drain', section: 'nope' }], blocks: [{ type: 'custom', name: 'Prices', after: 'nope' }] })),
    [
      'photos: /images/drain.webp names no body section "nope"',
      'blocks: no body section "nope" to put the custom block after',
      '/images/missing.webp: no alt text',
      '/images/missing.webp: no such file in public/ or the capture',
      'metaTitle: 61 characters; write to 60',
    ],
  );
  assert.deepEqual(check('/x/src/content/pages/drains.md', service()).slice(-1), ['a page of kind "service" belongs in src/content/services/']);
  assert.deepEqual(check('/x/src/content/services/other.md', service({ path: '/other/' })), ['path /other/: not a page of the plan']);
});
