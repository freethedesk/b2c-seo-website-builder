import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bookingSystem, buildInventory, cloudflareEmail, findLicences, keepPositions, normalPhone, readHtml } from './inventory.mjs';

const frame = (title, body) => `<html><head><title>${title}</title></head><body>
<header><nav><ul><li><a href="/hot-water/">Hot Water Systems</a></li><li><a href="/blocked-drains/">Blocked Drains</a></li><li><a href="/contact/">Contact</a></li></ul></nav></header>
<main>${body}</main>
<footer><p>Acme Plumbing, 12 Smith St, Mandurah, WA 6210. Licence PL 1234 5678.</p><a href="tel:0855503177">(08) 5550 3177</a>
<div><a href="https://www.facebook.com/acmeplumbing">Facebook</a><a href="https://www.facebook.com/sharer/sharer.php?u=x">Share</a></div>
<p>Website by <a href="https://www.instagram.com/webstudio">Web Studio</a></p></footer></body></html>`;
const filler = (seed) => Array.from({ length: 170 }, (_, i) => `word${(seed * 31 + i * 17) % 900}`).join(' ');
const site = 'https://acme.test/';
const pages = () => [
  readHtml(frame('Acme Plumbing', `<h1>Plumbers in Mandurah</h1><p>${filler(1)}</p><h2>Gas Fitting</h2>
    <a href="https://acme.cliniko.com/bookings">Book online</a><a href="/files/price-list.pdf">Price list</a>
    <a href="https://portal.acme-clients.test/">Client portal</a><iframe src="https://www.google.com/maps/embed?pb=1"></iframe>`), site),
  readHtml(frame('Hot water', `<h1>Hot water systems</h1><p>${filler(2)}</p>`), `${site}hot-water/`),
  readHtml(frame('Blocked drains', `<h1>Blocked drains</h1><p>${filler(2)}</p>`), `${site}blocked-drains/`),
  readHtml(frame('Contact', `<h1>Contact us</h1><p>Email <span data-cfemail="1a727f7676755a7b79777f346e7f696e"></span> or call 0412 345 678. Fax: (08) 5550 3178</p>
    <form action="/send"><label for="n">Your name *</label><input id="n" name="name" required>
    <label>Email <input type="email" name="email"></label><input type="text" name="website_hp" tabindex="-1">
    <fieldset><legend>Job type</legend><label><input type="radio" name="job" value="gas"> Gas</label><label><input type="radio" name="job" value="water"> Water</label></fieldset>
    <select name="suburb" aria-label="Suburb"><option>Mandurah</option><option>Halls Head</option></select>
    <textarea name="message" placeholder="Message"></textarea><label>Leave this empty: <input type="text" name="confirm"></label><button type="submit">Send enquiry</button></form>
    <p>See <a href="https://www.facebook.com/privacy/policy">how Facebook uses data</a>.</p>
    <form role="search"><input name="s"></form>`), `${site}contact/`),
];

test('the inventory lists what a visitor can do and how to reach the business', () => {
  const inventory = buildInventory(pages(), { site, savedDocuments: new Set(['price-list.pdf']) });

  assert.deepEqual(inventory.forms.map((form) => [form.kind, form.action_host, form.submit, form.pages]), [['enquiry', 'acme.test', 'Send enquiry', [`${site}contact/`]]]);
  assert.deepEqual(inventory.forms[0].fields, [
    { label: 'Your name', name: 'name', type: 'text', required: true },
    { label: 'Email', name: 'email', type: 'email', required: false },
    { label: 'Job type', name: 'job', type: 'radio', required: false, options: ['Gas', 'Water'] },
    { label: 'Suburb', name: 'suburb', type: 'select', required: false, options: ['Mandurah', 'Halls Head'] },
    { label: 'Message', name: 'message', type: 'textarea', required: false },
  ]);
  assert.deepEqual(inventory.booking.map((entry) => [entry.system, entry.how, entry.url]), [['Cliniko', 'link', 'https://acme.cliniko.com/bookings']]);
  assert.deepEqual(inventory.downloads.map((entry) => [entry.file, entry.own_host, entry.saved]), [['price-list.pdf', true, true]]);
  assert.deepEqual(inventory.logins.map((entry) => entry.url), ['https://portal.acme-clients.test']);
  assert.deepEqual(inventory.maps.map((entry) => entry.how), ['embed']);
  assert.deepEqual(inventory.socials.map((entry) => [entry.network, entry.note ?? '', entry.pages]), [
    ['Facebook', '', ['(all pages)']],
    ['Instagram', "the web designer's credit, not the business's", ['(all pages)']],
  ]);

  const phone = (number) => inventory.contact.phones.find((entry) => entry.number === number);
  assert.deepEqual([phone('(08) 5550 3177').tap_to_call, phone('(08) 5550 3177').pages], [true, ['(all pages)']]);
  assert.equal(phone('0412 345 678').tap_to_call, false);
  assert.equal(phone('(08) 5550 3178').fax, true);
  assert.equal(inventory.contact.phones.length, 3, 'the licence number is not a phone number');
  assert.deepEqual(inventory.contact.emails.map((entry) => entry.email), ['hello@acme.test']);
  assert.deepEqual(inventory.contact.addresses.map((entry) => entry.address), ['12 Smith St, Mandurah, WA 6210']);
  assert.deepEqual(inventory.contact.licences, [{ number: 'PL 1234 5678', pages: ['(all pages)'], label: 'Licence', as_written: ['Licence PL 1234 5678'] }]);

  assert.deepEqual(inventory.pages.map((page) => [new URL(page.url).pathname, page.h1[0], page.thin]), [
    ['/', 'Plumbers in Mandurah', false], ['/hot-water/', 'Hot water systems', false], ['/blocked-drains/', 'Blocked drains', false], ['/contact/', 'Contact us', true],
  ]);
  assert.deepEqual(inventory.duplicates.map((pair) => [pair.a, pair.b, pair.jaccard > 0.9]), [[`${site}hot-water/`, `${site}blocked-drains/`, true]]);
  const service = (name) => inventory.named_services.find((entry) => entry.name === name);
  assert.deepEqual([service('Hot Water Systems').where, service('Hot Water Systems').page, service('Hot Water Systems').matched_by], [['menu'], `${site}hot-water/`, 'h1']);
  assert.deepEqual([service('Gas Fitting').where, service('Gas Fitting').page], [['heading'], null], 'a service the site names but has no page for');
  assert.ok(!service('Contact'));
});

test('small readers', () => {
  assert.equal(cloudflareEmail('1a727f7676755a7b79777f346e7f696e'), 'hello@acme.test');
  assert.equal(normalPhone('+61 412 345 678'), '0412 345 678');
  assert.equal(normalPhone('1300 123 456'), '1300 123 456');
  assert.equal(normalPhone('12345'), null);
  assert.equal(bookingSystem('https://bookings.nookal.com/bookings/location/ABC'), 'Nookal');
  assert.equal(bookingSystem('https://squareup.com/appointments/book/x'), 'Square Appointments');
  assert.equal(bookingSystem('https://squareup.com/store/x'), null);
  assert.equal(bookingSystem('https://sandselectrical.com.au/'), null, '"cal.com" must be a whole part of the host');
});

test("a street address printed in a page's text is read, with its suburb, state and postcode, whatever its street type", () => {
  const contact = readHtml(frame('Contact', '<h1>Contact us</h1><p>Address: 6 Banksia Approach, Halls Head WA 6210 Phone: 0412 345 678</p>'), `${site}contact/`);
  const inventory = buildInventory([...pages().slice(0, 3), contact], { site });
  assert.deepEqual(inventory.contact.addresses.map((entry) => [entry.address, entry.pages]), [
    ['12 Smith St, Mandurah, WA 6210', ['(all pages)']],
    ['6 Banksia Approach, Halls Head WA 6210', [`${site}contact/`]],
  ]);
});

test("an address WordPress's Email Encoder hid is read, in both its forms", () => {
  const written = `<h1>Contact us</h1><p><a href="javascript:;" class="mail-link"><span id="eeb-1-2"></span><script type="text/javascript">document.getElementById("eeb-1-2").innerHTML = decodeURIComponent("%68%65%6c%6c%6f%40%61%63%6d%65%2e%74%65%73%74");</script><noscript>*protected email*</noscript></a></p>`;
  const coded = `<h1>Contact us</h1><p><a href="javascript:;" data-enc-email="wbof[at]npzr.grfg">Email us</a></p>`;
  const emails = (body) => buildInventory([readHtml(frame('Contact', body), `${site}contact/`)], { site }).contact.emails.map((entry) => entry.email);
  assert.deepEqual(emails(written), ['hello@acme.test']);
  assert.deepEqual(emails(coded), ['jobs@acme.test']);
  const markup = `<h1>Contact us</h1><p><span id="x"></span><script>document.getElementById("x").innerHTML = decodeURIComponent("%3Cb%3Ehi%3C%2Fb%3E");</script></p>`;
  assert.deepEqual(emails(markup), [], 'only an address is written in, never markup');
});

test('every add-on is listed, named where known, by its host where not, and tracking is not a visitor job', () => {
  const page = readHtml(`<html><head><title>Shop</title>
    <script src="https://cdn.shopify.com/storefront/web-components/chat.js"></script>
    <script src="//cdn.codeblackbelt.com/widgets/shipping-rates-calculator-plus/main.min.js"></script>
    <script src="https://www.googletagmanager.com/gtag/js?id=G-X"></script>
    <script src="https://code.jquery.com/jquery.min.js"></script>
    <script src="/cdn/shop/t/8/assets/theme.js"></script>
    <script src="https://widgets.unknown-vendor.test/w.js"></script>
    <script src="https://acme.cliniko.com/embed.js"></script>
    </head><body><!-- BEGIN app block: shopify://apps/inbox/blocks/chat/841fc607 -->
    <script id="shopify-chat-app-embed-data" type="application/json">{ "settings": { "greetingMessage": "Hello!\\n\\nAsk us anything.", "buttonLabel": "Chat" } }</script><h1>Shop</h1>
    <iframe src="https://www.youtube.com/embed/abc"></iframe><p>${filler(3)}</p></body></html>`, site);
  const { addons, booking } = buildInventory([page], { site });
  assert.deepEqual(addons.map((entry) => [entry.name, entry.kind, entry.visitor]), [
    ['Video', 'video', true],
    ['Shopify Inbox', 'chat', true],
    ['Shipping cost calculator', 'shipping calculator', true],
    ['Tracking', 'tracking', false],
    ['widgets.unknown-vendor.test', 'unknown', true],
  ]);
  const inbox = addons.find((entry) => entry.name === 'Shopify Inbox');
  assert.deepEqual([inbox.how, inbox.label, inbox.greeting], ['script', 'Chat', 'Hello!\n\nAsk us anything.'], 'one entry for the chat, with its own words');
  assert.deepEqual(booking.map((entry) => entry.system), ['Cliniko'], 'a booking system stays in its own list');
});

test('read again over more pages, every entry keeps its position, so the plan\'s forms[0] is the same form', () => {
  const quote = (url) => readHtml(frame('Quote', `<h1>Get a quote</h1><form action="/quote"><input name="suburb" aria-label="Suburb"><input name="phone" aria-label="Phone"><textarea name="job" aria-label="The job"></textarea></form>
    <iframe src="https://widgets.unknown-vendor.test/w.html"></iframe>`), url);
  const before = buildInventory([pages()[3]], { site });
  // The new page comes first in the capture, so read cold its form would be forms[0].
  const now = keepPositions(JSON.parse(JSON.stringify(before)), buildInventory([quote(`${site}quote/`), ...pages()], { site }));
  assert.deepEqual(now.forms.map((form) => form.fields.map((field) => field.name)), [['name', 'email', 'job', 'suburb', 'message'], ['suburb', 'phone', 'job']]);
  assert.equal(buildInventory([quote(`${site}quote/`), ...pages()], { site }).forms[0].fields[0].name, 'suburb', 'without the earlier inventory the order would change');
  assert.equal(now.addons.map((entry) => entry.name).at(-1), 'widgets.unknown-vendor.test', 'a new add-on goes at the end');
  const gone = keepPositions({ maps: [{ url: 'https://maps.example/old' }] }, buildInventory(pages(), { site }));
  assert.deepEqual(gone.maps.map((entry) => [entry.url.slice(0, 30), entry.gone ?? false]), [['https://maps.example/old', true], ['https://www.google.com/maps/em', false]]);
});

test("a form, map or chat button a page's scripts drew is listed where the page as served lacks one", () => {
  const drawnForm = { fields: [{ label: 'Name', name: 'fname', type: 'text', required: true }, { label: 'Email', name: 'email', type: 'email', required: true }, { label: 'Message', name: 'msg', type: 'textarea', required: false }, { label: '', name: 'website_hp', type: 'text', required: false }], submit: 'Send', action_host: '(sent by script)', role: '' };
  const contact = {
    ...readHtml(frame('Contact', `<h1>Contact</h1><div class="sqs-block-form"><script type="application/json">{"form":"data"}</script></div><p>${filler(4)}</p>`), `${site}contact/`),
    drawn: {
      forms: [drawnForm, { fields: [{ label: 'Search', name: 'q', type: 'search', required: false }], submit: '', action_host: 'acme.test', role: 'search' }],
      maps: [{ how: 'drawn by script', place: 'Acme, 12 Smith St, Mandurah WA 6210', lat: -32.5, lng: 115.7 }],
      launchers: [{ label: 'Chat with us' }], frames: ['https://acme.cliniko.com/bookings?embedded=true'], scripts: [],
    },
  };
  // The quote page already has its form and its map: what Chrome drew of them adds nothing.
  const quote = {
    ...readHtml(frame('Quote', `<h1>Quote</h1><form action="/q"><input name="fname" aria-label="Name"><input name="email" aria-label="Email"><textarea name="msg" aria-label="Message"></textarea></form><iframe src="https://www.google.com/maps/embed?pb=1"></iframe>`), `${site}quote/`),
    drawn: { forms: [drawnForm], maps: [{ how: 'embed', url: 'https://www.google.com/maps/embed?pb=1&x=2', place: '' }], launchers: [], frames: [], scripts: [] },
  };
  const inventory = buildInventory([contact, quote], { site });
  assert.deepEqual(inventory.forms.map((form) => [form.kind, form.action_host, form.drawn ?? false, form.fields.map((field) => field.name), form.pages]), [
    ['enquiry', '(sent by script)', true, ['fname', 'email', 'msg'], [`${site}contact/`]],
    ['enquiry', 'acme.test', false, ['fname', 'email', 'msg'], [`${site}quote/`]],
  ], 'a spam trap and a site search are left out');
  assert.deepEqual(inventory.maps.map((entry) => [entry.how, entry.place ?? null, entry.pages]), [
    ['drawn by script', 'Acme, 12 Smith St, Mandurah WA 6210', [`${site}contact/`]],
    ['embed', null, [`${site}quote/`]],
  ]);
  assert.match(inventory.maps[0].url, /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=Acme%2C%2012%20Smith/);
  assert.deepEqual(inventory.addons.filter((entry) => entry.kind === 'chat').map((entry) => [entry.name, entry.label, entry.pages]), [['Chat button', 'Chat with us', [`${site}contact/`]]]);
  assert.deepEqual(inventory.booking.map((entry) => [entry.system, entry.how]), [['Cliniko', 'iframe']], 'a booking widget the script drew');
});

test('a form a builder draws on several pages, naming its fields afresh on each, is one form', () => {
  const drawnOn = (path, id) => ({
    ...readHtml(frame('Page', `<h1>Page</h1><p>${filler(3)}</p>`), `${site}${path}`),
    drawn: {
      forms: [{ fields: [{ label: 'Name', name: 'fname', type: 'text', required: true }, { label: 'Email', name: `email-yui_3_17_2_1_${id}-field`, type: 'email', required: true }], submit: 'Send', action_host: '(sent by script)', role: '' }],
      maps: [], launchers: [], frames: [], scripts: [],
    },
  });
  const about = readHtml(frame('About', `<h1>About</h1><p>${filler(5)}</p>`), `${site}about/`);
  const { forms } = buildInventory([drawnOn('', '1528239739924_60668'), drawnOn('contact/', '1528244910225_1902'), about], { site });
  assert.deepEqual(forms.map((form) => [form.fields.map((field) => field.name), form.pages]), [[['fname', ''], [site, `${site}contact/`]]]);
});

test("a builder's map is read from the place the page names, without drawing it", () => {
  const duda = readHtml(frame('Visit', `<h1>Visit</h1><div class="inlineMap" data-type="inlineMap" data-lat="-31.9" data-lng="115.9" data-address="7 Test Lane, Northam WA 6401"></div>`), `${site}visit/`);
  const squarespace = readHtml(frame('Find us', `<h1>Find us</h1><div class="sqs-block sqs-block-map map-block"><div class="sqs-block-content"><div data-context='{"location":{"addressTitle":"Acme","addressLine1":"1 Test St","addressLine2":"Perth, WA, 6000","markerLat":-31.99,"markerLng":115.92}}'></div></div></div>`), `${site}find-us/`);
  const { maps } = buildInventory([duda, squarespace], { site });
  assert.deepEqual(maps.map((entry) => [entry.place, entry.lat, entry.pages[0]]), [
    ['7 Test Lane, Northam WA 6401', -31.9, `${site}visit/`],
    ['Acme, 1 Test St, Perth, WA, 6000', -31.99, `${site}find-us/`],
  ]);
});

test("a page's own repeat of a line most pages share still counts as its words", () => {
  const hours = '<dl><dt>Monday</dt><dd>Closed</dd><dt>Sunday</dt><dd>Closed</dd></dl>';
  const page = (path, own) => readHtml(`<html><head><title>${path}</title></head><body><main><h1>${path}</h1>${own}</main><div class="hours">${hours}</div></body></html>`, `${site}${path}`);
  const pages = [page('a/', '<p>One</p>'), page('b/', '<p>Two</p>'), page('c/', '<p>Three</p>'), page('d/', '<p>Closed</p><p>Closed</p>')];
  buildInventory(pages, { site });
  assert.equal(pages[3].body, 'd/ Closed Closed', "the shared hours are left out once each, the page's own lines stay");
});

test("a licence or registration number is read as the page writes it, with the business's own words for it", () => {
  const read = (...lines) => findLicences(lines).map(({ number, label, as_written: written }) => [number, label, written]);
  assert.deepEqual(read('We hold Electrical Contractor Licence EC1234'), [['EC1234', 'Electrical Contractor Licence', 'Electrical Contractor Licence EC1234']]);
  assert.deepEqual(read('Plumbing licence PL 5678 | Gas licence GF 012345'), [['PL 5678', 'Plumbing licence', 'Plumbing licence PL 5678'], ['GF 012345', 'Gas licence', 'Gas licence GF 012345']]);
  assert.deepEqual(read('BRN:', '4321'), [['4321', 'BRN', 'BRN: 4321']]);
  assert.deepEqual(read("Painter's Registration: 1111", 'QBCC Licence No. 1234567', 'VBA registration DB-U 12345'), [
    ['1111', "Painter's Registration", "Painter's Registration: 1111"],
    ['1234567', 'QBCC Licence', 'QBCC Licence No. 1234567'],
    ['DB-U 12345', 'VBA registration', 'VBA registration DB-U 12345'],
  ]);
  assert.deepEqual(read('(ABN 12345678901, dealer licence MD12345, repairer licence MRB6789)'), [['MD12345', 'dealer licence', 'dealer licence MD12345'], ['MRB6789', 'repairer licence', 'repairer licence MRB6789']]);
  assert.deepEqual(read('Electrical Contractors EC5555 — Est. 1990'), [['EC5555', undefined, 'Electrical Contractors EC5555 — Est. 1990']]);
  assert.deepEqual(read('No motorcycle licence required $3,890', 'registered and insured. Call 0412 345 678', 'Registered since 1998', 'Licence 2019', 'ABN: 12 345 678 901', 'WA Licence Guide', '1300 123 456'), []);
});

test("a form's spam traps are never read as fields, however the original hides them", () => {
  // Gravity Forms' honeypot as a real site served it: an ordinary label, hidden by the plugin's stylesheet.
  const page = readHtml(frame('Contact', `<h1>Contact us</h1><form action="/contact/"><ul>
    <li class="gfield gfield--type-honeypot gform_validation_container"><label for="input_1_10">Instagram</label><div class="ginput_container"><input name="input_10" id="input_1_10" type="text" autocomplete="new-password"></div><div class="gfield_description">This field is for validation purposes and should be left unchanged.</div></li>
    <li class="gfield"><label for="input_1_1">Full Name</label><div class="ginput_container"><input name="input_1" id="input_1_1" type="text" aria-required="true"></div></li>
    <li class="gfield"><label for="input_1_2">Email</label><div class="ginput_container"><input name="input_2" id="input_1_2" type="email"></div></li>
    <li><label>Company <input name="company" type="text" tabindex="-1" autocomplete="off"></label></li>
    <p class="hidden"><label>Don't fill this out: <input name="bot-field"></label></p>
    <div class="elementor-field-group elementor-field-type-honeypot"><input name="form_fields[field_1]" type="text"></div>
    <input type="text" name="_gotcha"><input type="text" name="website">
    <li class="gfield"><label for="site">Website</label><input name="website" id="site" type="url"></li>
    <li class="gfield"><label for="q">Question</label><textarea name="input_5" id="q"></textarea></li>
    <li class="gfield"><label><input type="checkbox" name="agree" class="hidden"> I agree</label></li>
    <button type="submit">Send</button></ul></form>`), `${site}contact/`);
  assert.deepEqual(page.forms[0].fields.map((field) => field.label), ['Full Name', 'Email', 'Website', 'Question', 'I agree']);
});
