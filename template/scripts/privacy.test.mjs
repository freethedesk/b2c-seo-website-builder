import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createJiti } from 'jiti';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { formsWithoutPrivacy, linksTo } from './check-links.mjs';

const src = fileURLToPath(new URL('../src', import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
const { EnquiryForm } = await jiti.import(`${src}/components/site/EnquiryForm.tsx`);
const { FooterSignup } = await jiti.import(`${src}/components/site/FooterSignup.tsx`);
const { BusinessFooter } = await jiti.import(`${src}/components/site/BusinessFooter.tsx`);
const { business } = await jiti.import(`${src}/content/business.ts`);

const form = (fields) => renderToStaticMarkup(h(EnquiryForm, { form: { fields, submitLabel: 'Send' }, businessName: 'Acme', phone: '0491 570 156', phoneHref: 'tel:+61491570156', privacy: '/privacy-policy/' }));
const count = (html) => html.match(/href="\/privacy-policy\/"/g)?.length ?? 0;

test('the enquiry form links the privacy page once: its own line, unless a field of the original already does', () => {
  const name = { name: 'name', label: 'Name', type: 'text', autoComplete: 'name' };
  const plain = form([name]);
  assert.equal(count(plain), 1);
  assert.equal(formsWithoutPrivacy(plain, '/privacy-policy/'), 0);
  const ticked = form([name, { name: 'agree', label: 'I have read the [privacy policy](/privacy-policy)', type: 'checkbox' }]);
  assert.equal(formsWithoutPrivacy(ticked, '/privacy-policy/'), 0);
  assert.doesNotMatch(ticked, /Read our/);
});

test('the sign-up box links it, and the footer does where no column links it', () => {
  assert.equal(formsWithoutPrivacy(renderToStaticMarkup(h(FooterSignup, { title: 'News', privacy: '/privacy-policy/' })), '/privacy-policy/'), 0);
  const footer = (columns) => renderToStaticMarkup(h(BusinessFooter, { business: { ...business, privacy: '/privacy-policy/' }, blurb: '', columns }));
  assert.ok(linksTo(footer([]), '/privacy-policy/'));
  const listed = footer([{ label: 'Legal', links: [{ href: '/privacy-policy/', label: 'Privacy' }] }]);
  assert.equal(count(listed), 1, 'once, in its column');
});
