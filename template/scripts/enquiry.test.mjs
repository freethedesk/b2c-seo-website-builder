// Resend and Turnstile are never called: `fetch` is replaced for each test.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createJiti } from 'jiti';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { formsWithoutPrivacy } from './check-links.mjs';

const src = fileURLToPath(new URL('../src', import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
const { handleEnquiry, acceptsFile, RESEND_URL, SITEVERIFY_URL, LIMITS } = await jiti.import(fileURLToPath(new URL('../worker/enquiry.ts', import.meta.url)));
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
let checks = [];
/** Resend answers `status`; Siteverify answers `verdict` (or a `turnstileStatus` error). */
function resend(status = 200, body = '{"id":"abc"}', { verdict = { success: true }, turnstileStatus = 200 } = {}) {
  calls = [];
  checks = [];
  globalThis.fetch = async (url, init) => {
    if (url === SITEVERIFY_URL) {
      checks.push(JSON.parse(init.body));
      return new Response(JSON.stringify(verdict), { status: turnstileStatus });
    }
    calls.push({ url, init, body: JSON.parse(init.body) });
    return new Response(body, { status });
  };
}
afterEach(() => {
  globalThis.fetch = realFetch;
  calls = [];
  checks = [];
});

/** A post as the live form sends it: every field it was given, plus the trap (empty) and the time taken. */
function post(values = {}, options = {}) {
  // An option given as undefined leaves that field out.
  const { trap, elapsed, page, token, headers, method } = { trap: '', elapsed: '8000', page: '/hot-water/', headers: {}, method: 'POST', ...options };
  const data = new FormData();
  const all = { name: 'Sam Lee', email: 'sam@example.net', agree: 'on', message: 'The hot water is out.', ...values };
  for (const [name, value] of Object.entries(all)) {
    if (value === undefined) continue;
    for (const one of Array.isArray(value) ? value : [value]) data.append(name, one);
  }
  if (trap !== undefined) data.append(forms.TRAP_FIELD, trap);
  if (elapsed !== undefined) data.append(forms.ELAPSED_FIELD, elapsed);
  if (page !== undefined) data.append(forms.PAGE_FIELD, page);
  if (token !== undefined) data.append(forms.TURNSTILE_FIELD, token);
  // A header given as undefined is left out.
  const sent = Object.fromEntries(Object.entries({ origin: 'https://www.acme.com.au', 'cf-connecting-ip': '203.0.113.7', ...headers }).filter(([, v]) => v !== undefined));
  return new Request('https://www.acme.com.au/api/enquiry', {
    method,
    headers: sent,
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
    [{ name: 'x'.repeat(forms.FIELD_MAX.name + 1) }, 'too_long', 'name'],
    [{ email: `${'x'.repeat(forms.FIELD_MAX.email)}@acme.com.au` }, 'too_long', 'email'],
    [{ message: 'x'.repeat(forms.FIELD_MAX.note + 1) }, 'too_long', 'message'],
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

test('each field has one most length, by kind, and the form and the worker read the same one', async () => {
  const most = (field) => forms.fieldMax({ name: 'x', type: 'text', ...field });
  assert.equal(most({ type: 'textarea' }), forms.FIELD_MAX.note);
  assert.equal(most({ type: 'email' }), forms.FIELD_MAX.email);
  assert.equal(most({ type: 'tel' }), forms.FIELD_MAX.phone);
  assert.equal(most({ autoComplete: 'given-name' }), forms.FIELD_MAX.name);
  assert.equal(most({ name: 'fullName' }), forms.FIELD_MAX.name);
  assert.equal(most({ name: 'suburb' }), forms.FIELD_MAX.line);
  // A field at its most is taken; one character over is not, in the form's check and the worker's alike.
  const name = SITE.form.fields[0];
  assert.equal(forms.fieldProblem(name, ['x'.repeat(forms.FIELD_MAX.name)]), null);
  assert.equal(forms.fieldProblem(name, ['x'.repeat(forms.FIELD_MAX.name + 1)])?.error, 'too_long');
  resend();
  const { body } = await answer(await handleEnquiry(post({ name: 'x'.repeat(forms.FIELD_MAX.name + 1) }), ENV, SITE));
  assert.equal(body.message, forms.fieldProblem(name, ['x'.repeat(forms.FIELD_MAX.name + 1)]).message);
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
  const asJson = new Request('https://www.acme.com.au/api/enquiry', { method: 'POST', headers: { origin: 'https://www.acme.com.au', 'content-type': 'application/json' }, body: '{}' });
  assert.equal((await handleEnquiry(asJson, ENV, SITE)).status, 415);
  assert.equal(calls.length, 0);
});

test('no Origin: the Referer must be a page of the site; neither, or another site: refused', async () => {
  resend();
  const noOrigin = await answer(await handleEnquiry(post({}, { headers: { origin: undefined } }), ENV, SITE));
  assert.equal(noOrigin.status, 403);
  assert.equal(noOrigin.body.error, 'origin');
  const cases = [
    [{ origin: undefined, referer: 'https://www.acme.com.au/contact/' }, 200],
    [{ origin: undefined, referer: 'https://spam.example/acme' }, 403],
    [{ origin: undefined, referer: 'not a url' }, 403],
    [{ origin: 'null' }, 403],
    [{ origin: 'http://www.acme.com.au' }, 403],
  ];
  for (const [headers, status] of cases) {
    assert.equal((await handleEnquiry(post({}, { headers }), ENV, SITE)).status, status, JSON.stringify(headers));
  }
  assert.equal(calls.length, 1);
});

/** Counts by key as the binding does, `most` a minute. */
function limiter(most) {
  const seen = new Map();
  const keys = [];
  return {
    keys,
    async limit({ key }) {
      keys.push(key);
      const n = (seen.get(key) ?? 0) + 1;
      seen.set(key, n);
      return { success: n <= most };
    },
  };
}

test('too many sends from one address: a 429 the form can show, and nothing sent; another address still sends', async () => {
  resend();
  const ENQUIRY_LIMIT = limiter(5);
  const env = { ...ENV, ENQUIRY_LIMIT };
  for (let n = 0; n < 5; n++) assert.equal((await handleEnquiry(post(), env, SITE)).status, 200);
  const sixth = await handleEnquiry(post(), env, SITE);
  assert.equal(sixth.status, 429);
  assert.equal(sixth.headers.get('retry-after'), '60');
  const body = await sixth.json();
  assert.equal(body.ok, false);
  assert.equal(body.error, 'rate_limited');
  assert.match(body.message, /Wait a minute/);
  assert.equal(calls.length, 5);
  assert.equal(ENQUIRY_LIMIT.keys[0], 'enquiry:203.0.113.7');
  assert.equal((await handleEnquiry(post({}, { headers: { 'cf-connecting-ip': '198.51.100.20' } }), env, SITE)).status, 200);
  // Refused by origin first: a script from elsewhere spends nobody's allowance.
  await handleEnquiry(post({}, { headers: { origin: 'https://spam.example' } }), env, SITE);
  assert.equal(ENQUIRY_LIMIT.keys.length, 7);
});

test('the rate limit failing to answer does not stop a real enquiry', async () => {
  resend();
  const logged = [];
  const error = console.error;
  console.error = (line) => logged.push(line);
  try {
    const broken = { limit: async () => { throw new Error('binding down'); } };
    assert.equal((await handleEnquiry(post(), { ...ENV, ENQUIRY_LIMIT: broken }, SITE)).status, 200);
  } finally {
    console.error = error;
  }
  assert.match(logged[0], /rate limit could not be checked/);
});

const LIVE_TS = { ...SITE, turnstile: '1x00000000000000000000AA' };
const TS_ENV = { ...ENV, TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA' };

async function quietly(fn) {
  const error = console.error;
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.error = error;
  }
}

test('Turnstile on: a passed token sends, checked with the secret and the visitor\'s address', async () => {
  resend();
  assert.equal((await handleEnquiry(post({}, { token: 'XXXX.DUMMY.TOKEN.XXXX' }), TS_ENV, LIVE_TS)).status, 200);
  assert.deepEqual(checks, [{ secret: TS_ENV.TURNSTILE_SECRET_KEY, response: 'XXXX.DUMMY.TOKEN.XXXX', remoteip: '203.0.113.7' }]);
  assert.equal(calls.length, 1);
});

test('Turnstile on: no token, a refused one, or Cloudflare not answering: refused, nothing sent', async () => {
  resend();
  for (const token of [undefined, '', 'x'.repeat(2049)]) {
    const { status, body } = await answer(await handleEnquiry(post({}, { token }), TS_ENV, LIVE_TS));
    assert.equal(status, 400);
    assert.equal(body.error, 'challenge');
    assert.match(body.message, /person/);
  }
  assert.equal(checks.length, 0, 'no token, nothing to check');
  resend(200, undefined, { verdict: { success: false, 'error-codes': ['timeout-or-duplicate'] } });
  const refused = await quietly(async () => answer(await handleEnquiry(post({}, { token: 'used' }), TS_ENV, LIVE_TS)));
  assert.equal(refused.status, 400);
  assert.equal(refused.body.error, 'challenge');
  resend(200, undefined, { turnstileStatus: 500 });
  const down = await quietly(async () => answer(await handleEnquiry(post({}, { token: 'fresh' }), TS_ENV, LIVE_TS)));
  assert.equal(down.status, 502);
  assert.equal(down.body.error, 'challenge_unreachable');
  assert.equal(calls.length, 0);
});

test('Turnstile on in business.ts but no secret on the host: refused (closed), and logged', async () => {
  resend();
  const logged = [];
  const error = console.error;
  console.error = (line) => logged.push(line);
  try {
    const { status, body } = await answer(await handleEnquiry(post({}, { token: 'XXXX.DUMMY.TOKEN.XXXX' }), ENV, LIVE_TS));
    assert.equal(status, 503);
    assert.equal(body.error, 'not_configured');
  } finally {
    console.error = error;
  }
  assert.match(logged[0], /TURNSTILE_SECRET_KEY/);
  assert.equal(calls.length + checks.length, 0);
});

test('Turnstile off (no site key): no token needed, and a stray secret changes nothing', async () => {
  resend();
  assert.equal((await handleEnquiry(post(), TS_ENV, SITE)).status, 200);
  assert.equal(checks.length, 0);
});

test('a file must match its field\'s accept, by extension and type', async () => {
  const photos = { ...SITE, form: { ...SITE.form, fields: SITE.form.fields.map((f) => (f.type === 'file' ? { ...f, accept: 'image/*,.pdf' } : f)) } };
  const file = (name, type) => new File([new Uint8Array([1, 2, 3])], name, { type });
  resend();
  for (const ok of [file('leak.jpg', 'image/jpeg'), file('plan.pdf', 'application/pdf'), file('IMG_1.HEIC', ''), file('roof.png', 'application/octet-stream')]) {
    assert.equal((await handleEnquiry(post({ photos: ok }), ENV, photos)).status, 200, ok.name);
  }
  for (const bad of [file('run.exe', 'application/x-msdownload'), file('page.html', 'text/html'), file('leak.jpg', 'text/html'), file('plan.pdf.exe', ''), file('noext', 'image/jpeg'), file('logo.svg', 'image/svg+xml'), file('notes.txt', 'text/plain')]) {
    const { status, body } = await answer(await handleEnquiry(post({ photos: bad }), ENV, photos));
    assert.equal(status, 415, bad.name);
    assert.equal(body.error, 'file_type');
    assert.equal(body.field, 'photos');
    assert.equal(body.message, "Photos: that type of file can't be sent here. Choose images or PDF.");
  }
  assert.equal(calls.length, 4);
});

test('a file field with no accept takes photos and documents only', async () => {
  resend();
  const { status, body } = await answer(await handleEnquiry(post({ photos: new File(['x'], 'run.exe', { type: 'application/x-msdownload' }) }), ENV, SITE));
  assert.equal(status, 415);
  assert.equal(body.message, "Photos: that type of file can't be sent here. Choose a photo, a PDF or a document.");
  assert.equal(calls.length, 0);
});

test('acceptsFile: the extension and the type must both fit', () => {
  assert.equal(acceptsFile('.jpg,.pdf,.docx', { name: 'quote.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), true);
  assert.equal(acceptsFile('.pdf', { name: 'quote.pdf', type: 'image/png' }), false);
  assert.equal(acceptsFile('application/pdf', { name: 'quote.pdf', type: 'application/pdf' }), true);
  assert.equal(acceptsFile('application/pdf', { name: 'quote.doc', type: 'application/pdf' }), false);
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

test('Turnstile: the live form with a site key has the widget\'s place; a preview, or no key, has none and loads nothing', async () => {
  const { EnquiryForm } = await jiti.import(`${src}/components/site/EnquiryForm.tsx`);
  const draw = (send, turnstile) => renderToStaticMarkup(h(EnquiryForm, { form: SITE.form, businessName: 'Acme', phone: '0491 570 156', phoneHref: 'tel:+61491570156', privacy: '/privacy/', send, turnstile }));
  assert.match(draw(forms.ENQUIRY_PATH, '1x00000000000000000000AA'), /data-turnstile=""/);
  for (const html of [draw(undefined, '1x00000000000000000000AA'), draw(forms.ENQUIRY_PATH, undefined)]) {
    assert.doesNotMatch(html, /data-turnstile|challenges\.cloudflare\.com/);
  }
  const live = { live: { mode: 'live', forms: { to: 'a@b.example', from: 'c@d.example' }, turnstileSiteKey: ' 1x00000000000000000000AA ' } };
  assert.equal(forms.turnstileSiteKey(live), '1x00000000000000000000AA');
  assert.equal(forms.turnstileSiteKey({ live: { ...live.live, mode: 'preview' } }), undefined);
  assert.equal(forms.turnstileSiteKey({ live: { ...live.live, turnstileSiteKey: undefined } }), undefined);
});

test('the form checks itself: each box stops at its field\'s most length, and the browser\'s own check is off', async () => {
  const { EnquiryForm } = await jiti.import(`${src}/components/site/EnquiryForm.tsx`);
  const html = renderToStaticMarkup(h(EnquiryForm, { form: SITE.form, businessName: 'Acme', phone: '0491 570 156', phoneHref: 'tel:+61491570156', privacy: '/privacy/' }));
  assert.match(html, /<form[^>]* novalidate=""/i);
  const most = (name) => Number(html.match(new RegExp(`name="${name}"[^>]*maxLength="(\\d+)"|maxLength="(\\d+)"[^>]*name="${name}"`, 'i'))?.slice(1).find(Boolean));
  assert.equal(most('name'), forms.FIELD_MAX.name);
  assert.equal(most('email'), forms.FIELD_MAX.email);
  assert.equal(most('message'), forms.FIELD_MAX.note);
  // Nothing is wrong before a submit: no summary, no field marked.
  assert.doesNotMatch(html, /aria-invalid="|role="alert"/);
});

test('a failed submit: every problem in the form\'s order, each linking to its field; the worker\'s refusal the same way', async () => {
  const { formProblems, summaryItems, answerProblems } = await jiti.import(`${src}/lib/formErrors.ts`);
  const data = new FormData();
  data.set('email', 'not an address');
  data.set('message', 'x'.repeat(forms.FIELD_MAX.note + 1));
  data.set('photos', new File([], ''));
  const errors = formProblems(SITE.form.fields, data);
  assert.deepEqual(Object.keys(errors), ['name', 'email', 'agree', 'message']);
  assert.equal(errors.message, `Message can be up to ${forms.FIELD_MAX.note} characters.`);
  assert.equal(errors.agree, 'I agree to the terms is needed.');
  const order = SITE.form.fields.map((f) => ({ name: f.name, target: `f-${f.name}` }));
  assert.deepEqual(summaryItems({ message: 'M', name: 'N' }, order), [{ message: 'N', target: 'f-name' }, { message: 'M', target: 'f-message' }]);
  const names = order.map((o) => o.name);
  assert.deepEqual(answerProblems({ field: 'email', message: 'Bad email' }, names, 'x'), { fields: { email: 'Bad email' } });
  assert.deepEqual(answerProblems({ error: 'rate_limited', message: 'Wait a minute' }, names, 'x'), { fields: {}, form: 'Wait a minute' });
  assert.deepEqual(answerProblems({ field: 'nope' }, names, 'Not sent'), { fields: {}, form: 'Not sent' });

  const { FormErrorSummary } = await jiti.import(`${src}/components/common/form-error-summary.tsx`);
  const box = renderToStaticMarkup(h(FormErrorSummary, { errors: [{ message: 'Name is needed.', target: 'f-name' }, { message: 'Try again later.' }] }));
  assert.match(box, /role="alert"/);
  assert.match(box, /tabindex="-1"/i);
  assert.match(box, /<a href="#f-name"[^>]*>Name is needed\.<\/a>/);
  assert.match(box, /<li>Try again later\.<\/li>/);
  assert.equal(renderToStaticMarkup(h(FormErrorSummary, { errors: [] })), '');
});
