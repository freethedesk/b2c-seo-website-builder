import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

import { createJiti } from 'jiti';

import { askedWeights, contrast, dataTs, draft, draftNotes, fileReport, fontSummary, footerDraft, headerLinks, mainEmail, menuDraft, palette, parseAddress, businessTs, relatedDraft, reviewsLink, sitePages, svgSize, themeSummary, tidyLabel, warm } from './foundation.mjs';

test('a warm button colour leaves the grounds grey, a cool one tints them', () => {
  assert.equal(warm('#cc0000'), true);
  assert.equal(warm('#fcd803'), true);
  assert.equal(warm('#1f4e79'), false);
  assert.equal(warm('#777777'), false);
  const spread = (colour) => Math.max(...[1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16))) - Math.min(...[1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)));
  for (const action of ['#cc0000', '#fcd803', '#ef7d00']) {
    const tokens = palette(action, '#888888');
    assert.ok(spread(tokens['--surface-dark']) < 12, `${action}: the dark ground is a charcoal, not a brown (${tokens['--surface-dark']})`);
    assert.ok(spread(tokens['--surface-tint-strong']) < 8, `${action}: the pale ground is a grey, not a pink (${tokens['--surface-tint-strong']})`);
    assert.ok(contrast(tokens['--text-on-brand'], action) >= 4.5);
    assert.ok(contrast(tokens['--text-action'], '#ffffff') >= 4.5);
  }
  assert.ok(spread(palette('#1f4e79', '#e8a33d')['--surface-dark']) > 20, 'a blue still gives a navy');
});

test('a post office box is the note, never the street', () => {
  assert.deepEqual(parseAddress('PO Box 123, Midvale WA 6936'), { street: '', suburb: 'Midvale', state: 'WA', postcode: '6936', note: 'PO Box 123' });
  assert.deepEqual(parseAddress('Unit 3, 15-17 Example Street, Perth WA 6000'), { street: 'Unit 3, 15-17 Example Street', suburb: 'Perth', state: 'WA', postcode: '6000' });
});

test("a vector logo's size comes from its own markup", () => {
  assert.deepEqual(svgSize('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 534.2 283"><g/></svg>'), { width: 534, height: 283 });
  assert.deepEqual(svgSize('<svg width="120px" height="40">'), { width: 120, height: 40 });
  assert.deepEqual(svgSize('<svg>'), { width: 0, height: 0 });
});

test("the business's own mailbox comes before a person's", () => {
  assert.equal(mainEmail([{ email: 'jesse@example.com.au' }, { email: 'office@example.com.au' }]), 'office@example.com.au');
  assert.equal(mainEmail([{ email: 'troy@example.com.au' }]), 'troy@example.com.au');
  assert.equal(mainEmail([]), undefined);
});

test('once business.ts exists, the theme and the fonts are left alone, unless forced', () => {
  const project = mkdtempSync(join(tmpdir(), 'foundation-'));
  const put = (file, body) => {
    mkdirSync(dirname(join(project, file)), { recursive: true });
    writeFileSync(join(project, file), body);
  };
  put('plan.json', JSON.stringify({ site: 'https://www.example.com/', regulatedHealth: false, brand: { logo: 'capture/images/logo.png', action: '#1f4e79', accent: '#e8a33d', headingFont: 'Archivo', bodyFont: 'Inter' } }));
  put('capture/inventory.json', JSON.stringify({ contact: { phones: [{ number: '(08) 9000 0000' }] } }));
  put('capture/images/logo.png', 'logo');
  put('src/app/layout.tsx', "import { Inter, Lora } from 'next/font/google';\nconst head = Lora({});\nconst body = Inter({});\n");
  put('src/app/theme.css', '/* the design */');

  const first = draft(project);
  assert.deepEqual([first.kept, first.wrote.length], [false, 5]);
  assert.match(readFileSync(join(project, 'src/app/layout.tsx'), 'utf8'), /const head = Archivo\(/);

  // The design is settled: a preview's carry-on runs the draft again and keeps it.
  put('src/app/theme.css', '/* the settled design */');
  put('src/app/layout.tsx', "import { Fraunces, Inter } from 'next/font/google';\nconst head = Fraunces({});\nconst body = Inter({});\n");
  put('src/content/business.ts', '// settled');
  const again = draft(project);
  assert.deepEqual([again.kept, again.wrote], [true, []]);
  assert.equal(readFileSync(join(project, 'src/app/theme.css'), 'utf8'), '/* the settled design */');
  assert.match(readFileSync(join(project, 'src/app/layout.tsx'), 'utf8'), /Fraunces/);
  assert.equal(readFileSync(join(project, 'src/content/business.ts'), 'utf8'), '// settled');
  assert.equal(readFileSync(join(project, 'public/images/logo.png'), 'utf8'), 'logo', 'the logo is still copied');

  assert.equal(draft(project, { force: true }).wrote.length, 5);
  assert.match(readFileSync(join(project, 'src/app/theme.css'), 'utf8'), /DRAFT/);
});

test('the draft says what to settle and check, and which weights each face has', () => {
  const source = "  name: TODO, // the name\n  phoneHref: TODO,\n  // two numbers:\n  // the first is used.\n  address: { street: '' }, // as written\n  url: 'https://x.com/',";
  assert.deepEqual(draftNotes(source), ['TODO name: the name', 'TODO phoneHref', 'check: two numbers: the first is used.', 'check address: as written']);
  assert.deepEqual(draftNotes(source, { todoOnly: true }), ['TODO name: the name', 'TODO phoneHref']);
  const asked = askedWeights("const head = Lora({ weight: ['600', '700'] });\nconst body = Lato({ subsets: ['latin'], weight: '600' });");
  assert.deepEqual(asked, { head: ['600', '700'], body: ['600'] });
  const weights = { Lora: ['400', '500', '600', '700', 'variable'], Lato: ['100', '300', '400', '700', '900'] };
  assert.equal(fontSummary(weights, asked, { headingFont: 'Lora', bodyFont: 'Lato' }), 'next/font has Lora 400-700 variable; Lato 100 300 400 700 900. It asks for Lato 600, which the build fails on.');
  assert.match(themeSummary({ action: '#1f4e79', accent: '#e8a33d' }), /text-action \d+\.\d.*--site-text-on-cta-on-dark/);
});

// A preview of a plumber's site: the home page, a services page, three services, about and contact built; the gallery,
// the privacy policy and a blog post left as stubs.
const SITE = 'https://www.example.com';
const previewPlan = () => ({
  site: `${SITE}/`, preview: true, pinned: ['/services/hot-water/'], navServices: ['/services/hot-water/', '/services/gas/'],
  pages: [
    { path: '/', kind: 'home' },
    { path: '/services/', kind: 'page', blocks: ['cards'] },
    { path: '/services/hot-water/', kind: 'service' },
    { path: '/services/gas/', kind: 'service' },
    { path: '/services/drains/', kind: 'service' },
    { path: '/about-us/', kind: 'page' },
    { path: '/contact-us/', kind: 'page' },
    { path: '/gallery/', kind: 'page', name: 'Gallery', stub: true },
    { path: '/privacy-policy/', kind: 'page', name: 'Privacy policy', stub: true },
    { path: '/blog/a-post/', kind: 'page', name: 'A post', stub: true },
  ],
});
const siteMap = {
  pages: ['/', '/services/', '/services/hot-water/', '/services/drains/', '/about-us/', '/contact-us/', '/gallery/', '/privacy-policy/', '/blog/a-post/'].map((path) => ({
    url: `${SITE}${path}`, title: `${path === '/services/' ? 'Our services' : 'A page'} | Example Plumbing`, group: path.startsWith('/blog/') ? 'blog' : null,
  })),
};
const shared = [
  '--- header ---',
  `[li] HOME -> ${SITE}/`,
  `[li] ABOUT US -> ${SITE}/about-us/`,
  `[li] HOT WATER -> ${SITE}/services/hot-water/`,
  `[li] Gallery -> ${SITE}/gallery/`,
  `[li] Contact -> ${SITE}/contact-us/`,
  '[a] (08) 9000 0000 -> tel:0890000000',
  `[a] Read more -> ${SITE}/services/drains/`,
].join('\n');

test("the menu is the plan's navServices and the services page, then the original's menu in its order, contact last", () => {
  assert.equal(tidyLabel('CHILDREN’S DENTISTRY'), 'Children’s dentistry');
  assert.equal(tidyLabel('FAQS'), 'FAQs');
  const plan = previewPlan();
  const site = sitePages(plan, { map: siteMap, texts: [shared] });
  assert.deepEqual(menuDraft(site, plan), [
    { label: 'Home', href: '/' },
    // A new page has no words of the original's: its path names it. A title keeps its own part, not the business's name.
    { label: 'Our services', href: '/services/', items: [{ label: 'Hot water', href: '/services/hot-water/' }, { label: 'Gas', href: '/services/gas/' }, { label: 'All our services', href: '/services/' }] },
    // The gallery is a stub: a preview's menu names built pages only.
    { label: 'About us', href: '/about-us/' },
    { label: 'Contact', href: '/contact-us/' },
  ]);
  const full = { ...plan, preview: false, pages: plan.pages.filter((page) => !page.path.startsWith('/blog/')).map(({ stub, ...page }) => page) };
  assert.deepEqual(menuDraft(sitePages(full, { map: siteMap, texts: [shared] }), full).slice(2).map((item) => item.href), ['/about-us/', '/gallery/', '/contact-us/']);
});

test("the menu keeps the original's header links to another site for a job other than booking, unless it names that job already", () => {
  const header = [
    '--- header ---',
    `[li] HOME -> ${SITE}/`,
    `[li, hidden] Hot water -> ${SITE}/services/hot-water/`,
    `[li] Gift cards -> ${SITE}/gallery/`,
    '[a] Gift Cards -> https://pay.example.net/gift-cards?ref=1',
    '[a] Book Here -> https://book.example.net/plumbing',
    '[a] ONLINE STORE -> https://shop.example.net/store',
    '[a] Facebook -> https://www.facebook.com/exampleplumbing',
    '[a] (08) 9000 0000 -> tel:0890000000',
    '--- footer ---',
    '[a] Supplier -> https://supplier.example.org/',
  ].join('\n');
  assert.deepEqual(headerLinks(header, 'example.com'), [
    { label: 'Gift Cards', href: 'https://pay.example.net/gift-cards?ref=1' },
    { label: 'Online store', href: 'https://shop.example.net/store' },
  ]);
  const plan = { site: `${SITE}/`, navServices: ['/services/hot-water/'], pages: ['/', '/services/hot-water/', '/gift-cards/', '/contact-us/'].map((path) => ({ path, kind: path === '/' ? 'home' : path.startsWith('/services/') ? 'service' : 'page' })) };
  const map = { pages: plan.pages.map((page) => ({ url: `${SITE}${page.path}`, group: null })) };
  const nav = menuDraft(sitePages(plan, { map, texts: [header.replace(`${SITE}/gallery/`, `${SITE}/gift-cards/`)] }), plan);
  // A hidden menu item keeps its own words; the menu's Gift cards page is the gift cards' way in; the store keeps its
  // link, before contact.
  assert.deepEqual(nav.map((item) => `${item.label} ${item.href}${item.items ? ` (${item.items.map((sub) => sub.label).join(', ')})` : ''}`), [
    'Home /',
    'Services #services (Hot water)',
    'Gift cards /gift-cards/',
    'Online store https://shop.example.net/store',
    'Contact us /contact-us/',
  ]);
  assert.ok(draftNotes(dataTs({ nav, columns: [] })).some((note) => /header links here for a job other than booking: keep a way in/.test(note)));
});

test('the footer links every page a visitor may want: every service, the other pages, and the legal stubs of a preview', () => {
  const plan = previewPlan();
  const site = sitePages(plan, { map: siteMap, texts: [shared] });
  const columns = footerDraft(site, plan, menuDraft(site, plan));
  assert.deepEqual(columns.map((column) => [column.label, column.links.map((link) => link.href)]), [
    ['Our services', ['/services/hot-water/', '/services/gas/', '/services/drains/', '/services/']],
    // Its heading is left to the plan step. No gallery and no blog post: stubs a preview does not build.
    [null, ['/', '/about-us/', '/contact-us/', '/privacy-policy/']],
  ]);
});

test('the related block: four cards, pinned first, then the most relevant; none for home, contact or a services page of cards', () => {
  const plan = previewPlan();
  const { by, topics, none } = relatedDraft(sitePages(plan, { map: siteMap, texts: [shared] }), plan);
  assert.deepEqual(by, {
    '/services/hot-water/': ['/services/gas/', '/services/drains/', '/services/', '/about-us/'],
    '/services/gas/': ['/services/hot-water/', '/services/drains/', '/services/', '/about-us/'],
    '/services/drains/': ['/services/hot-water/', '/services/gas/', '/services/', '/about-us/'],
    '/about-us/': ['/services/hot-water/', '/services/gas/', '/services/drains/', '/services/'],
  });
  assert.deepEqual(none, ['/services/ (its cards list every service)', '/contact-us/ (the contact page)']);
  assert.deepEqual(topics, { '/services/hot-water/': 'hot water', '/services/gas/': 'gas', '/services/drains/': 'drains', '/services/': 'our services', '/about-us/': 'about us' });
  const small = { site: `${SITE}/`, pages: [{ path: '/', kind: 'home' }, { path: '/a/', kind: 'service' }, { path: '/b/', kind: 'page' }, { path: '/contact/', kind: 'page' }] };
  assert.deepEqual(relatedDraft(sitePages(small), small).by, { '/a/': ['/b/', '/contact/'], '/b/': ['/a/', '/contact/'] });
});

test("the draft prints what to settle in data.ts and related.ts, and once written, the plan's pages they do not name", () => {
  const project = mkdtempSync(join(tmpdir(), 'foundation-'));
  const put = (file, body) => {
    mkdirSync(dirname(join(project, file)), { recursive: true });
    writeFileSync(join(project, file), body);
  };
  const plan = { ...previewPlan(), regulatedHealth: false, brand: { logo: 'capture/images/logo.png', action: '#1f4e79', accent: '#e8a33d', headingFont: 'Archivo', bodyFont: 'Inter' } };
  put('plan.json', JSON.stringify(plan));
  put('capture/inventory.json', JSON.stringify({ contact: { phones: [{ number: '(08) 9000 0000' }] }, socials: [{ network: 'facebook', url: 'https://www.facebook.com/example' }] }));
  put('capture/site-map.json', JSON.stringify(siteMap));
  put('capture/shared.txt', shared);
  put('capture/images/logo.png', 'logo');
  put('src/app/theme.css', '');
  const done = draft(project);
  const [data, related] = done.files.slice(1);
  assert.equal(data.todo, 6);
  assert.ok(data.notes.includes("check social: the inventory's social profiles: business.ts lists them"));
  assert.ok(data.notes.some((note) => /^TODO kicker: the trust line/.test(note)));
  assert.match(readFileSync(join(project, 'src/content/data.ts'), 'utf8'), /crumb: \{ name: 'Our services', path: '\/services\/' \}/);
  assert.equal(related.todo, 0);
  assert.match(fileReport(related)[0], /^related\.ts: no TODO left, and what to check:$/);

  // A full build carrying on: the files are kept, and it names the new pages they leave out.
  put('plan.json', JSON.stringify({ ...plan, preview: false, pages: plan.pages.filter((page) => !page.path.startsWith('/blog/')).map(({ stub, ...page }) => page) }));
  const again = draft(project);
  assert.deepEqual(again.wrote, []);
  assert.deepEqual(again.files.slice(1).map((file) => file.unnamed), [['/gallery/'], ['/gallery/', '/privacy-policy/']]);
  assert.match(fileReport(again.files[2])[0], /No cards yet for \/gallery\/, \/privacy-policy\//);
});

test("the drafted data.ts and related.ts pass the library's own checks, once their TODOs are settled", async () => {
  const plan = previewPlan();
  const project = mkdtempSync(join(tmpdir(), 'foundation-'));
  const put = (file, body) => {
    mkdirSync(dirname(join(project, file)), { recursive: true });
    writeFileSync(join(project, file), body);
  };
  put('plan.json', JSON.stringify({ ...plan, regulatedHealth: false, brand: { logo: 'capture/images/logo.png', action: '#1f4e79', accent: '#e8a33d', headingFont: 'Archivo', bodyFont: 'Inter' } }));
  put('capture/inventory.json', '{}');
  put('capture/site-map.json', JSON.stringify(siteMap));
  put('capture/shared.txt', shared);
  put('src/app/theme.css', '');
  draft(project);
  // The built pages, as the writers would write them; the example business, whose reviews name pages this site lacks.
  for (const page of plan.pages.filter((entry) => !entry.stub)) {
    const name = page.path === '/' ? 'home' : page.path.split('/').filter(Boolean).pop();
    const front = { title: name, path: page.path, metaTitle: name, metaDescription: `${name}.`, h1: name, lead: `${name}.`, ...(page.kind === 'service' ? { menuLabel: name, order: 1, summary: `${name}.` } : {}), ...(page.path === '/' ? { image: '/images/hero.webp', imageAlt: 'A van', kicker: 'Plumbers' } : {}) };
    put(`src/content/${page.kind === 'service' ? 'services' : 'pages'}/${name}.md`, `---\n${Object.entries(front).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n')}\n---\n`);
  }
  put('src/content/business.ts', "import { business as example } from '@/content/business';\nexport const business = { ...example, reviews: undefined };\n");
  put('src/content/data.ts', readFileSync(join(project, 'src/content/data.ts'), 'utf8').replace(/\bTODO\b/g, "'settled'"));
  const src = new URL('../src', import.meta.url).pathname;
  process.chdir(project);
  const jiti = createJiti(import.meta.url, { alias: { '@': src } });
  const { site } = await jiti.import(join(project, 'src/content/data.ts'));
  assert.equal(site.entries().length, 7);
  assert.deepEqual(site.relatedBlock('/services/gas/').pages.map((page) => page.path), ['/services/hot-water/', '/services/drains/', '/services/', '/about-us/']);
  assert.equal(site.relatedBlock('/contact-us/'), null);
});

test("the reviews link loses the map pin's coordinates, which can give away an unpublished street address", () => {
  const place = 'https://www.google.com/maps/place/Acme+Painting/';
  const pinned = `${place}@-33.8712345,151.2098765,17z/data=!4m8!3m7!1s0x1a2b3c4d5e6f7a8b:0x9c8d7e6f5a4b3c2d!8m2!3d-33.8712345!4d151.2098765!9m1!1b1!16s%2Fg%2F11abcdefgh?entry=ttu`;
  assert.equal(reviewsLink(pinned), `${place}data=!4m5!3m4!1s0x1a2b3c4d5e6f7a8b:0x9c8d7e6f5a4b3c2d!9m1!1b1!16s%2Fg%2F11abcdefgh?entry=ttu`);
  assert.equal(reviewsLink(reviewsLink(pinned)), reviewsLink(pinned), 'a clean link stays as it is');
  for (const kept of ['https://search.google.com/local/reviews?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4', 'https://www.example.com/reviews/@-31.9,115.7', 'not a link']) assert.equal(reviewsLink(kept), kept);
  assert.equal(reviewsLink('https://maps.google.com/?cid=123&ll=-31.9,115.7'), 'https://maps.google.com/?cid=123');
});

test('the business.ts draft writes the reviews link without coordinates', () => {
  const pinned = 'https://www.google.com/maps/place/Acme/@-31.90,115.76,17z/data=!4m8!3m7!1s0x1:0x2!8m2!3d-31.90!4d115.76!9m1!1b1!16s%2Fg%2F1';
  const plan = { site: 'https://www.acme.example/', regulatedHealth: false, jobs: [] };
  const ts = businessTs({ plan, inventory: {}, reviews: { rating: 4.9, count: 40, url: pinned, fiveStar: [] }, logo: { src: '/images/logo.png', width: 400, height: 100 } });
  assert.match(ts, /url: 'https:\/\/www\.google\.com\/maps\/place\/Acme\/data=!4m5!3m4!1s0x1:0x2!9m1!1b1!16s%2Fg%2F1',/);
  assert.doesNotMatch(ts, /-31\.90/);
});

test("the business.ts draft leaves a review's own words for the plan to turn into pages", () => {
  const plan = { site: 'https://www.acme.example/', regulatedHealth: false, jobs: [] };
  const fiveStar = [
    { author: 'Ana', date: 'a month ago', text: 'A lovely facial.', about: 'signature  facial\nand pedicure' },
    { author: 'Ben', date: 'a year ago', text: 'Always kind.' },
    { author: 'Cy', date: '2 years ago', text: 'Fixed our tap.', about: ['/services/taps/'] },
  ];
  const ts = businessTs({ plan, inventory: {}, reviews: { rating: 5, count: 3, url: 'https://www.acme.example/', fiveStar }, logo: { src: '/images/logo.png', width: 400, height: 100 } });
  assert.match(ts, /text: 'A lovely facial\.', about: TODO, \}, \/\/ signature facial and pedicure$/m);
  assert.match(ts, /text: 'Always kind\.' \},$/m);
  assert.match(ts, /text: 'Fixed our tap\.', about: \['\/services\/taps\/'\] \},$/m);
});

test('the business.ts draft lists the licences the capture shows, as written, to check; data.ts offers one to the trust line', () => {
  const plan = { site: 'https://www.acme.example/', regulatedHealth: false, jobs: [] };
  const licences = [
    { number: 'EC1234', label: 'Electrical Contractor Licence', as_written: ['Electrical Contractor Licence EC1234'], pages: ['(all pages)'] },
    { number: 'PL 5678', as_written: ['Plumbing and gas PL 5678'], pages: ['https://www.acme.example/about/'] },
  ];
  const ts = businessTs({ plan, inventory: { contact: { licences } }, reviews: null, logo: { src: '/images/logo.png', width: 400, height: 100 } });
  assert.match(ts, /^ {2}licences: \[\{ label: 'Electrical Contractor Licence', number: 'EC1234' \}, \{ number: 'PL 5678' \}\], \/\/ as written: "Electrical Contractor Licence EC1234"; "Plumbing and gas PL 5678"\./m);
  assert.ok(draftNotes(ts).some((note) => note.startsWith('check licences: as written:')));
  // None found, none written: a number the capture lacks is never guessed.
  assert.doesNotMatch(businessTs({ plan, inventory: {}, reviews: null, logo: { src: '/images/logo.png', width: 400, height: 100 } }), /licences/);
  assert.match(dataTs({ nav: [], columns: [], licences: 2 }), /kicker: TODO, .*such as a licence in business\.ts's licences$/m);
  assert.doesNotMatch(dataTs({ nav: [], columns: [] }), /licence/);
});

test("the business.ts draft names the plan's privacy page, which the footer lists as a legal page whatever its path", () => {
  const logo = { src: '/images/logo.png', width: 400, height: 100 };
  const plan = { site: 'https://www.acme.example/', regulatedHealth: false, jobs: [], pages: [{ path: '/', kind: 'home' }, { path: '/your-details/', kind: 'page', name: 'Your details', privacy: 'written', stub: true }] };
  assert.match(businessTs({ plan, inventory: {}, reviews: null, logo }), /^ {2}privacy: '\/your-details\/',$/m);
  assert.ok(sitePages(plan).pages.find((page) => page.path === '/your-details/').legal);
  // No page marked: a TODO, so the typecheck fails until it is settled.
  assert.ok(draftNotes(businessTs({ plan: { ...plan, pages: [] }, inventory: {}, reviews: null, logo })).some((note) => note.startsWith('TODO privacy')));
});
