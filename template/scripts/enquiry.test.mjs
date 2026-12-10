// Resend is never called: `fetch` is replaced for each test.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createJiti } from 'jiti';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { formsWithoutPrivacy } from './check-links.mjs';

const src = fileURLToPath(new URL('../src', import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
const { handleEnquiry, RESEND_URL, LIMITS } = await jiti.import(fileURLToPath(new URL('../worker/enquiry.ts', import.meta.url)));
const forms = await jiti.import(`${src}/lib/forms.ts`);
const worker = (await jiti.import(fileURLToPath(new URL('../worker/index.ts', import.meta.url)))).default;

const SITE = {
  name: 'Acme Plumbing',
  url: 'https://www.acme.com.au/',
  form: {
    submitLabel: 'Send',
    fields: [
      { name: 'name', label: 'Name', type: 'text', autoComplete: 'name', required: true },
      { name: 'email', label: 'Email', type: 'email', autoComplete: 'email', required: true },
      { name: 'job', label: 'Job type', type: 'select', options: ['Blocked drain', 'Hot water'] },
      { name: 'when', label: 'Best time', type: 'checkboxes', options: ['Morning', 'Afternoon'] },
      { name: 'agree', label: 'I agree to the [terms](/terms/)', type: 'checkbox', required: true },
      { name: 'message', label: 'Message', type: 'textarea' },
      { name: 'photos', label: 'Photos', type: 'file', max: 2 },
    ],
  },
  forms: { to: 'office@acme.com.au', from: 'enquiries@send.acme.com.au' },
};
const ENV = { RESEND_API_KEY: 're_test_key' };

const realFetch = globalThis.fetch;
let calls = [];
function resend(status = 200, body = '{"id":"abc"}') {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return new Response(body, { status });
  };
}
afterEach(() => {
  globalThis.fetch = realFetch;
  calls = [];
});

/** A post as the live form sends it: every field it was given, plus the trap (empty) and the time taken. */
function post(values = {}, options = {}) {
  // An option given as undefined leaves that field out.
  const { trap, elapsed, page, headers, method } = { trap: '', elapsed: '8000', page: '/hot-water/', headers: {}, method: 'POST', ...options };
  const data = new FormData();
  const all = { name: 'Sam Lee', email: 'sam@example.net', agree: 'on', message: 'The hot water is out.', ...values };
  for (const [name, value] of Object.entries(all)) {
    if (value === undefined) continue;
    for (const one of Array.isArray(value) ? value : [value]) data.append(name, one);
  }
  if (trap !== undefined) data.append(forms.TRAP_FIELD, trap);
  if (elapsed !== undefined) data.append(forms.ELAPSED_FIELD, elapsed);
  if (page !== undefined) data.append(forms.PAGE_FIELD, page);
  return new Request('https://www.acme.com.au/api/enquiry', {
    method,
    headers: { origin: 'https://www.acme.com.au', ...headers },
    ...(method === 'POST' ? { body: data } : {}),
  });
}

const answer = async (response) => ({ status: response.status, body: await response.json() });

test('a good enquiry goes to the business inbox, from the set address, with the visitor to reply to', async () => {
  resend();
  const { status, body } = await answer(await handleEnquiry(post({ job: 'Hot water', when: ['Morning', 'Afternoon'] }), ENV, SITE));
  assert.equal(status, 200);
  assert.deepEqual(body, { ok: true });
  assert.equal(calls.length, 1);
  const [{ url, init, body: email }] = calls;
  assert.equal(url, RESEND_URL);
  assert.equal(init.headers.authorization, 'Bearer re_test_key');
  assert.deepEqual(email.to, ['office@acme.com.au']);
  assert.equal(email.from, '"Acme Plumbing website" <enquiries@send.acme.com.au>');
  assert.equal(email.reply_to, 'sam@example.net');
  assert.equal(email.subject, 'Website enquiry from Sam Lee');
  assert.match(email.text, /^Name:\nSam Lee\n\nEmail:\nsam@example\.net\n\nJob type:\nHot water\n\nBest time:\nMorning, Afternoon\n\nI agree to the terms:\nYes\n\nMessage:\nThe hot water is out\./);
  assert.match(email.text, /Sent from https:\/\/www\.acme\.com\.au\/hot-water\//);
  assert.equal(email.attachments, undefined);
});

test('the key and the destination come from the host and business.ts, never the post', async () => {
  resend();
  await handleEnquiry(post({ to: 'someone@else.example', from: 'x@y.example' }), ENV, SITE);
  assert.deepEqual(calls[0].body.to, ['office@acme.com.au']);
  assert.doesNotMatch(calls[0].body.text, /someone@else/);
});

test('files go as attachments; too many or too large are refused', async () => {
  resend();
  const photo = new File([new Uint8Array([1, 2, 3])], 'leak.jpg', { type: 'image/jpeg' });
  assert.equal((await handleEnquiry(post({ photos: photo }), ENV, SITE)).status, 200);
  assert.deepEqual(calls[0].body.attachments, [{ filename: 'leak.jpg', content: 'AQID' }]);
  resend();
  const three = await answer(await handleEnquiry(post({ photos: [photo, photo, photo] }), ENV, SITE));
  assert.equal(three.body.error, 'too_many_files');
  const big = new File([new Uint8Array(LIMITS.fileBytes + 1)], 'big.jpg');
  const large = await answer(await handleEnquiry(post({ photos: big }), ENV, SITE));
  assert.equal(large.status, 413);
  assert.equal(calls.length, 0);
});

test('the trap filled in, or missing: answered as sent, and nothing is sent', async () => {
  resend();
  for (const trap of ['https://spam.example', undefined]) {
    const { status, body } = await answer(await handleEnquiry(post({}, { trap }), ENV, SITE));
    assert.equal(status, 200);
    assert.deepEqual(body, { ok: true });
  }
  assert.equal(calls.length, 0);
});

test('sent too soon after the form opened, or with no time: refused, with a message to try again', async () => {
  resend();
  for (const elapsed of ['1200', undefined, 'soon']) {
    const { status, body } = await answer(await handleEnquiry(post({}, { elapsed }), ENV, SITE));
    assert.equal(status, 400);
    assert.equal(body.error, 'too_fast');
    assert.match(body.message, /Wait a few seconds/);
  }
  assert.equal(calls.length, 0);
});

test('required fields, choices, the email address and lengths are checked, naming the field', async () => {
  resend();
  const cases = [
    [{ name: '' }, 'required', 'name'],
    [{ agree: undefined }, 'required', 'agree'],
    [{ email: 'not an address' }, 'invalid', 'email'],
    [{ job: 'Roofing' }, 'invalid', 'job'],
    [{ when: ['Evening'] }, 'invalid', 'when'],
    [{ name: 'x'.repeat(LIMITS.line + 1) }, 'too_long', 'name'],
    [{ message: 'x'.repeat(LIMITS.text + 1) }, 'too_long', 'message'],
  ];
  for (const [values, error, field] of cases) {
    const { status, body } = await answer(await handleEnquiry(post(values), ENV, SITE));
    assert.equal(status, 400, JSON.stringify(values).slice(0, 80));
    assert.equal(body.ok, false);
    assert.equal(body.error, error);
    assert.equal(body.field, field);
    assert.ok(body.message);
  }
  assert.equal(calls.length, 0);
});

test('more links than an enquiry needs: refused', async () => {
  resend();
  const message = 'See https://a.example www.b.example http://c.example https://d.example';
  const { body } = await answer(await handleEnquiry(post({ message }), ENV, SITE));
  assert.equal(body.error, 'too_many_links');
  assert.equal(calls.length, 0);
  assert.equal((await handleEnquiry(post({ message: 'Our listing: https://a.example/house' }), ENV, SITE)).status, 200);
});

test('Resend failing is a clear error the form can show; the visitor\'s words are not logged', async () => {
  const logged = [];
  const error = console.error;
  console.error = (line) => logged.push(line);
  try {
    resend(422, '{"message":"The domain is not verified"}');
    const { status, body } = await answer(await handleEnquiry(post(), ENV, SITE));
    assert.equal(status, 502);
    assert.equal(body.error, 'send_failed');
    globalThis.fetch = async () => {
      throw new Error('network down');
    };
    assert.equal((await handleEnquiry(post(), ENV, SITE)).status, 502);
  } finally {
    console.error = error;
  }
  assert.match(logged[0], /422.*not verified/);
  assert.ok(logged.every((line) => !line.includes('hot water')));
});

test('a host without the key, a site without live.forms, or no form: not set up', async () => {
  resend();
  for (const [env, site] of [[{}, SITE], [ENV, { ...SITE, forms: undefined }], [ENV, { ...SITE, form: undefined }]]) {
    const { status, body } = await answer(await handleEnquiry(post(), env, site));
    assert.equal(status, 503);
    assert.equal(body.error, 'not_configured');
  }
  assert.equal(calls.length, 0);
});

test('only a POST of form data from the site itself', async () => {
  resend();
  const get = await handleEnquiry(post({}, { method: 'GET' }), ENV, SITE);
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
  assert.equal((await handleEnquiry(post({}, { headers: { origin: 'https://spam.example' } }), ENV, SITE)).status, 403);
  const asJson = new Request('https://www.acme.com.au/api/enquiry', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal((await handleEnquiry(asJson, ENV, SITE)).status, 415);
  assert.equal(calls.length, 0);
});

test('the worker answers the enquiry address only; the example business is a preview, so it sends nothing', async () => {
  resend();
  assert.equal((await worker.fetch(new Request('https://www.acme.com.au/api/other'), ENV)).status, 404);
  const { status, body } = await answer(await worker.fetch(post(), ENV));
  assert.equal(status, 503);
  assert.equal(body.error, 'not_configured');
  assert.equal(calls.length, 0);
});

test('the form posts only on a live site with live.forms set', () => {
  const set = { to: 'a@b.example', from: 'c@d.example' };
  assert.equal(forms.enquiryEndpoint({ live: { mode: 'live', forms: set } }), forms.ENQUIRY_PATH);
  assert.equal(forms.enquiryEndpoint({ live: { mode: 'preview', forms: set } }), undefined);
  assert.equal(forms.enquiryEndpoint({ live: { mode: 'live' } }), undefined);
  assert.equal(forms.enquiryEndpoint({}), undefined);
});

test('the live form carries the trap, hidden from people; a preview\'s form is as before', async () => {
  const { EnquiryForm } = await jiti.import(`${src}/components/site/EnquiryForm.tsx`);
  const draw = (send) => renderToStaticMarkup(h(EnquiryForm, { form: SITE.form, businessName: 'Acme', phone: '0491 570 156', phoneHref: 'tel:+61491570156', privacy: '/privacy/', email: 'office@acme.com.au', send }));
  const preview = draw(undefined);
  assert.doesNotMatch(preview, new RegExp(forms.TRAP_FIELD));
  const live = draw(forms.ENQUIRY_PATH);
  const trap = live.match(/<div aria-hidden="true" class="sr-only"><label>[^<]*<input([^>]*)>/);
  assert.ok(trap, 'the trap sits in a hidden wrapper');
  assert.match(trap[1], new RegExp(`name="${forms.TRAP_FIELD}"`));
  assert.match(trap[1], /tabindex="-1"/);
  assert.match(trap[1], /autocomplete="off"/i);
  assert.equal(formsWithoutPrivacy(live, '/privacy/'), 0);
});
