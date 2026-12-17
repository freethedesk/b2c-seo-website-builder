import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkPlan, legalSections, pathOf, previewCap, servedFile } from './check-plan.mjs';

const site = 'https://www.example.com';
const record = (path, extra = {}) => ({ url: `${site}${path}`, group: null, state: 'saved', ...extra });
const map = {
  groups: [{ id: 'blog', count: 30, decision: 'none' }],
  pages: [record('/'), record('/hot-water/'), record('/old-hot-water/'), record('/contact/'), record('/gone/', { state: 'failed', why: '404' }), record('/blog/a-post/', { group: 'blog' })],
};
const inventory = {
  forms: [{ kind: 'enquiry', fields: [{ label: 'Name' }] }], booking: [{ system: 'Cliniko', url: 'https://x.cliniko.com/bookings' }], downloads: [], logins: [], maps: [],
  addons: [{ name: 'Tawk.to', kind: 'chat', visitor: true }, { name: 'Tracking', kind: 'tracking', visitor: false }],
};
const good = () => ({
  site: `${site}/`, industry: 'plumbing', region: 'au', regulatedHealth: false,
  brand: { logo: 'capture/images/logo.webp', action: '#1f4e79', accent: '#e8a33d', headingFont: 'Archivo', bodyFont: 'Inter', why: 'from the logo' },
  pages: [
    { path: '/', kind: 'home', from: [`${site}/`], purpose: 'what and where', checks: ['first-phone-screen'], blocks: ['picker', 'cards'] },
    { path: '/hot-water/', kind: 'service', from: [`${site}/hot-water/`, `${site}/old-hot-water/`], purpose: 'hot water', checks: ['page-per-service'], blocks: ['faqs'], photos: ['hot-water-job.webp'] },
    { path: '/gas-fitting/', kind: 'service', from: [], purpose: 'a service the menu names', checks: ['page-per-service'], photos: ['gas-job.webp'] },
    { path: '/contact/', kind: 'page', from: [`${site}/contact/`], purpose: 'contact', blocks: ['contact', 'map'] },
    { path: '/privacy/', kind: 'page', from: [], purpose: 'how the business handles what its form collects', privacy: 'written' },
  ],
  redirects: [{ from: '/old-hot-water/', to: '/hot-water/#prices', why: 'the same service, said twice' }],
  groups: [{ id: 'blog', decision: 'none', plan: 'archive listings', redirectTo: '/' }],
  pinned: ['/hot-water/'], navServices: ['/hot-water/', '/gas-fitting/'],
  serviceGap: [{ service: 'gas fitting', named_on: [`${site}/`], page: '/gas-fitting/' }],
  jobs: [
    { job: 'enquiry form (name)', covers: ['forms[0]'], new: 'the enquiry band on service pages and contact' },
    { job: 'online booking', covers: ['booking[0]'], new: null, dropped: 'the owner closed the account' },
    { job: 'live chat', covers: ['addons[0]'], new: 'the chat button on every page' },
  ],
  writerBatches: [['/', '/hot-water/'], ['/gas-fitting/', '/contact/', '/privacy/']],
  risks: ['/gone/ returns 404 on the original'], owner: [],
});
const run = (change) => {
  const plan = good();
  change?.(plan);
  return checkPlan({ plan, map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']) });
};

test('a plan that keeps every page and job passes, with the counts a person is told', () => {
  const { problems, counts } = run();
  assert.deepEqual(problems, []);
  assert.deepEqual(counts, { pages: 5, kept: 3, new: 2, merged: 1, redirected: 1, stubs: 0, preview: false, carried: 0, revised: 0, reference: null });
  assert.equal(pathOf('https://www.example.com/a/b/?x=1#top'), '/a/b?x=1');
});

test('a page, a job or a group cannot be lost', () => {
  const lost = (change, pattern) => assert.match(run(change).problems.join('\n'), pattern);
  lost((plan) => plan.pages.splice(3, 1) && plan.writerBatches[1].splice(1, 1), /\/contact\/ is in the capture but not in the plan/);
  lost((plan) => plan.redirects.pop(), /\/old-hot-water is folded into another page, so it needs a redirect/);
  lost((plan) => plan.risks.pop(), /\/gone\/ \(failed: 404\) is not in the plan/);
  lost((plan) => plan.jobs.splice(1, 1), /booking\[0\] \(https:\/\/x\.cliniko\.com\/bookings\) is in the inventory but no job covers it/);
  lost((plan) => delete plan.jobs[1].dropped, /say where the new site does it/);
  lost((plan) => plan.jobs.pop(), /addons\[0\] \(Tawk\.to\) is in the inventory but no job covers it/);
  lost((plan) => plan.groups.pop(), /group "blog" \(30 pages\) is not in "groups"/);
  lost((plan) => (plan.groups[0].decision = 'all'), /the capture says "none", the plan says "all"/);
});

test('a redirect may go to a file the site serves, such as an old PDF address to its copy in public/; never to a missing one', () => {
  const project = mkdtempSync(join(tmpdir(), 'plan-'));
  for (const file of ['capture/resources/price-list.pdf', 'public/forms/intake.pdf', 'capture/other/notes.pdf']) {
    mkdirSync(join(project, file, '..'), { recursive: true });
    writeFileSync(join(project, file), '%PDF');
  }
  const to = (target) => checkPlan({ plan: { ...good(), redirects: [...good().redirects, { from: '/old/price-list.pdf', to: target, why: 'the same file' }] }, map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']), served: (path) => servedFile(project, path) }).problems;
  assert.deepEqual(to('/resources/price-list.pdf'), [], 'npm run assemble copies it into public/');
  assert.deepEqual(to('/forms/intake.pdf'), []);
  assert.deepEqual(to('/resources/missing.pdf'), ['redirect /old/price-list.pdf: goes to /resources/missing.pdf, which is not a page of the plan or a file the site serves']);
  assert.match(to('/other/notes.pdf').join(), /not a page of the plan or a file the site serves/, 'assemble copies only images and resources');
  assert.match(to('/forms').join(), /not a page of the plan or a file the site serves/, 'a folder is no file');
  rmSync(project, { recursive: true, force: true });
});

test('a plan names only what exists', () => {
  const wrong = (change, pattern) => assert.match(run(change).problems.join('\n'), pattern);
  wrong((plan) => plan.pages[1].from.push(`${site}/made-up/`), /"from" names an address the capture does not have/);
  wrong((plan) => plan.pages[1].checks.push('be-nice'), /no check is called "be-nice"/);
  wrong((plan) => plan.pages[1].blocks.push('carousel'), /no block is called "carousel"/);
  assert.deepEqual(run((plan) => plan.pages[0].blocks.push('people', 'badges')).problems, []);
  wrong((plan) => (plan.redirects[0].to = '/nowhere/'), /goes to \/nowhere\/, which is not a page of the plan/);
  wrong((plan) => plan.redirects.push({ from: '/contact/', to: '/', why: 'x' }), /is also a page/);
  wrong((plan) => plan.pinned.push('/nope/'), /"pinned" names \/nope\//);
  wrong((plan) => plan.writerBatches[0].push('/contact/'), /\/contact is in more than one writer batch/);
  wrong((plan) => (plan.pages[0].kind = 'page'), /one page of kind "home"/);
  wrong((plan) => (plan.regulatedHealth = true) && plan.pages[0].blocks.push('reviews'), /may not show/);
  wrong((plan) => (plan.brand.action = 'blue'), /brand\.action must be a colour/);
  wrong((plan) => delete plan.region, /"region" is the business's country as two letters/);
  wrong((plan) => (plan.region = 'Australia'), /"region" is the business's country as two letters.*uk \(the United Kingdom/);
});

test('the home page names the areas served in one sentence: the base and the nearest claimed suburbs, ten at most, filled with the nearest others under ten', () => {
  const claimed = ['Northbay', 'Eastvale', 'Westhaven', 'Sampleton', 'Demo Heights', 'Testville', 'Mockford', 'Placeholder Park', 'Illustration Bay', 'Farfield', 'Outer Reach'].map((name) => ({ name, source: `${site}/contact/` }));
  const area = (more = {}) => (plan) => {
    plan.pages[0].blocks.push('map');
    plan.serviceArea = { states: 'suburbs', base: 'Homeport', region: [{ claim: 'right across the metro area', source: `${site}/` }], claimed, named: ['Homeport', ...claimed.slice(0, 9).map((entry) => entry.name)], ...more };
  };
  let areas = { ranked: true, named: [] };
  const check = (change, chosen = areas) => {
    const plan = good();
    change(plan);
    return checkPlan({ plan, map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']), areas: chosen }).problems;
  };
  assert.deepEqual(check(area()), []);
  assert.deepEqual(check((plan) => plan.pages[0].blocks.push('map')), ['"serviceArea" is missing: the home page\'s map section names the areas the business serves (npm run areas)']);
  assert.deepEqual(check((plan) => area({ named: ['Homeport', ...claimed.map((entry) => entry.name)] })(plan)), ['"serviceArea": "named" has 12; 10 at most']);
  // More than ten claimed: the nearest ten of them, and no other.
  assert.deepEqual(check(area({ named: ['Homeport', 'Elsewhere'] }), { ranked: true, named: ['Homeport', 'Elsewhere'] }), ['"serviceArea": "named" has Elsewhere, which the business does not claim: name only the base and suburbs in "claimed" (it claims 10 or more)']);
  // Exactly ten claimed: those, and no other.
  const ten = claimed.slice(0, 10);
  assert.deepEqual(check(area({ claimed: ten, named: ten.map((entry) => entry.name) })), []);
  assert.deepEqual(check(area({ claimed: ten, named: ['Homeport', 'Elsewhere'] }), { ranked: true, named: ['Homeport', 'Elsewhere'] }), ['"serviceArea": "named" has Elsewhere, which the business does not claim: name only the base and suburbs in "claimed" (it claims 10 or more)']);
  // Fewer than ten claimed, none included: the nearest others npm run areas chose fill the ten, and only those.
  const filled = ['Homeport', 'Northbay', 'Eastvale', 'Westhaven', 'Sampleton', 'Demo Heights', 'Testville', 'Mockford', 'Placeholder Park', 'Illustration Bay'];
  areas = { ranked: true, named: filled };
  assert.deepEqual(check(area({ claimed: claimed.slice(0, 3), named: filled })), []);
  assert.deepEqual(check(area({ states: 'region', claimed: [], named: filled })), []);
  assert.deepEqual(check(area({ states: 'nothing', claimed: [], named: ['Homeport'] })), []);
  assert.deepEqual(check(area({ claimed: claimed.slice(0, 3), named: [...filled.slice(0, 9), 'Elsewhere'] })), ['"serviceArea": "named" has Elsewhere, which the business does not claim and capture/areas.json does not name: under 10 claimed, only the nearest it chose fill the rest']);
  assert.deepEqual(check(area({ states: 'region', claimed: [], named: [...filled, 'Farfield'] }), { ranked: true, named: [...filled, 'Farfield'] }), ['"serviceArea": "named" has 11; 10 at most']);
  assert.deepEqual(check(area({ states: 'projects', claimed: claimed.slice(0, 3), named: filled })), ['Sampleton', 'Demo Heights', 'Testville', 'Mockford', 'Placeholder Park', 'Illustration Bay'].map((name) => `"serviceArea": "named" has ${name}, which the business does not claim: name only the base and suburbs in "claimed" (project places only)`));
  assert.match(check(area({ states: 'region', claimed: [], named: filled }), null).join(), /"named" has suburbs not claimed, but there is no capture\/areas\.json/);
  areas = { ranked: true, named: [] };
  assert.deepEqual(check(area({ states: 'everywhere' })), ['"serviceArea": "states" is what the business says of where it works: suburbs, region, projects, nothing']);
  assert.match(checkPlan({ plan: (() => { const plan = good(); area()(plan); return plan; })(), map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']) }).problems.join(), /no capture\/areas\.json: run npm run areas/);
  // A list of suburbs only on the original's own areas page.
  assert.deepEqual(check((plan) => area()(plan) || plan.pages[0].blocks.push('service-area')), ['page /: a "service-area" block lists suburbs on the original\'s own areas page only, named in "serviceArea.areasPage": the home page\'s map sentence names the rest']);
  assert.deepEqual(check((plan) => area({ areasPage: '/contact/' })(plan) || plan.pages[3].blocks.push('service-area')), []);
  assert.deepEqual(check(area({ areasPage: '/gas-fitting/' })), ['"serviceArea": "areasPage" is the original\'s own areas page: /gas-fitting/ is at no address the original had, and keeps no page\'s words']);
});

test("the plan says whether the business's country has a reference, and names the sections of it that apply", () => {
  const regions = new Map([['au', new Set(['every-business', 'trades', 'shows-prices'])], ['eu', new Set(['every-business'])]]);
  const reference = (region, legal) => checkPlan({ plan: { ...good(), region, ...(legal ? { legal } : {}) }, map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']), regions });
  assert.equal(reference('eu', ['every-business']).counts.reference, true);
  assert.deepEqual(reference('au', ['every-business', 'trades']).problems, []);
  assert.equal(reference('nz').counts.reference, false);
  assert.deepEqual(reference('nz').problems, []);
  assert.match(reference('au').problems.join('\n'), /"legal" is missing: the sections of references\/legal\/au\/ that apply to the business \(every-business, shows-prices, trades\)/);
  assert.match(reference('au', ['every-business', 'plumbing']).problems.join('\n'), /"legal" names "plumbing", no section of references\/legal\/au\//);
  assert.match(reference('au', ['trades']).problems.join('\n'), /"legal" leaves out "every-business"/);
  assert.match(reference('nz', ['every-business']).problems.join('\n'), /region "nz" has no reference yet: leave it empty/);
});

test("the plugin's own references: every region's index names each of its sections, and each is a file", () => {
  // In a project the references sit beside src/; in the plugin's own repository, one folder up from the template.
  const folder = ['../references/legal/', '../../references/legal/'].map((path) => fileURLToPath(new URL(path, import.meta.url))).find(existsSync);
  const regions = legalSections(folder);
  assert.deepEqual([...regions.keys()].sort(), ['au', 'eu', 'uk', 'us']);
  for (const [region, sections] of regions) {
    const index = readFileSync(join(folder, `${region}.md`), 'utf8');
    const named = [...index.matchAll(/^\| `([a-z-]+)` \|/gm)].map((match) => match[1]);
    assert.deepEqual(named.sort(), [...sections].sort(), `${region}.md lists every file in ${region}/, and no other`);
    assert.ok(sections.has('every-business'), `${region} has every-business`);
    for (const name of sections) assert.match(readFileSync(join(folder, region, `${name}.md`), 'utf8'), /^## \S/, `${region}/${name}.md opens on its section's heading`);
  }
});

test('a preview leaves pages as stubs: named, in no writer batch, and never a page the menu leads with', () => {
  const preview = (plan) => {
    plan.preview = true;
    plan.pages[2] = { path: '/gas-fitting/', kind: 'service', from: [], name: 'Gas fitting', stub: true };
    plan.pages[4] = { path: '/privacy/', kind: 'page', name: 'Privacy policy', stub: true, privacy: 'written' };
    plan.navServices = ['/hot-water/'];
    plan.writerBatches = [['/', '/hot-water/', '/contact/']];
  };
  const ok = run(preview);
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.counts.stubs, 2);
  const has = (change, text) => assert.ok(run((plan) => { preview(plan); change(plan); }).problems.some((problem) => problem.includes(text)), text);
  has((plan) => { delete plan.preview; }, 'a stub belongs to a preview');
  has((plan) => { delete plan.pages[2].name; }, '"name" is missing');
  has((plan) => { plan.navServices.push('/gas-fitting/'); }, 'which is a stub');
  has((plan) => { plan.writerBatches[0].push('/gas-fitting/'); }, 'belongs in no writer batch');
  has((plan) => { plan.pages[0].photo = 'a.webp'; plan.pages[1].photo = 'a.webp'; }, 'already opens');
});

test('a page keeps the photo its original opened with, unless it fails a test that lets it go', () => {
  const photosText = [
    'front.webp | 1920x1080 | stock | hero | a woman at a basin | on: / | opens: /',
    'van.webp | 1600x900 | photo | hero | the van | on: /hot-water/ /contact/ | opens: /hot-water/',
    'tiny.webp | 500x400 | photo | small | a tap | on: /contact/ | opens: /contact/',
    'banner.webp | 1920x500 | photo | hero | a street | on: every page (5 of 5) | opens: every page (5 of 5)',
  ].join('\n');
  const check = (change, text = photosText) => {
    const plan = good();
    change?.(plan);
    return checkPlan({ plan, map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']), photosText: text }).problems;
  };
  // A small photo, and the site's banner, bind nothing.
  const dropped = check();
  assert.equal(dropped.length, 2, dropped.join('\n'));
  assert.match(dropped[0], /page \/: the original opened with front\.webp/);
  assert.match(dropped[1], /page \/hot-water\/: the original opened with van\.webp/);
  // Kept, or swapped with a test that lets it go: both pass.
  assert.deepEqual(check((plan) => { plan.pages[0].photo = 'front.webp'; plan.pages[1].photoWhy = 'words: a price list across the van'; }), []);
  assert.deepEqual(check((plan) => { plan.pages[0].photo = 'front.webp'; plan.pages[1].photoWhy = 'no subject: a plain brick wall'; }), []);
  assert.deepEqual(check((plan) => { plan.pages[0].photo = 'front.webp'; plan.pages[1].photoWhy = 'better fit: the tank being fitted'; }), []);
  // The hero's frame is no reason to swap: the photo is framed instead.
  assert.match(check((plan) => { plan.pages[0].photo = 'front.webp'; plan.pages[1].photoWhy = 'crop: the van is cut off'; }).join('\n'), /page \/hot-water\/: the original opened with van\.webp/);
  const body = photosText.replace('500x400 | photo | small', '700x500 | photo | body');
  assert.match(check((plan) => { plan.pages[0].photo = 'front.webp'; plan.pages[1].photo = 'van.webp'; }, body).join('\n'), /page \/contact\/: the original opened with tiny\.webp/);
  // A photo that opens another page of the plan is not asked for twice.
  assert.deepEqual(check((plan) => { plan.pages[3].photo = 'front.webp'; plan.pages[1].photo = 'van.webp'; }), []);
});

test('art fills a slot no photo fits: each named with its subject, one page each, the opening one with its reason, fifteen at most in a preview', () => {
  const drawn = (plan) => {
    plan.pages[2].photo = 'art/gas-meter.svg';
    plan.pages[2].photoWhy = 'none fits: the site has no photo of gas work';
    plan.pages[2].art = [{ file: 'art/gas-meter.svg', subject: 'a gas meter and its regulator on a wall' }];
  };
  // Not in capture/images/: the art step draws it after the plan.
  const absent = checkPlan({ plan: (() => { const plan = good(); drawn(plan); return plan; })(), map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']), fileExists: (file) => !file.startsWith('capture/images/art/') });
  assert.deepEqual(absent.problems, []);
  const wrong = (change, pattern) => assert.match(run((plan) => (drawn(plan), change(plan))).problems.join('\n'), pattern);
  wrong((plan) => delete plan.pages[2].photoWhy, /page \/gas-fitting\/: opens on art, so "photoWhy" says why no photo of photos\.txt fits/);
  wrong((plan) => (plan.pages[2].art[0].subject = ' '), /art art\/gas-meter\.svg: "subject" says what it shows/);
  wrong((plan) => (plan.pages[2].art[0].file = 'art/Gas Meter.png'), /an "art" entry's "file" is art\/<name>\.svg/);
  wrong((plan) => delete plan.pages[2].art, /page \/gas-fitting\/: art\/gas-meter\.svg has no "art" entry with its subject/);
  wrong((plan) => plan.pages[2].art.push({ file: 'art/flue.svg', subject: 'a flue' }), /art art\/flue\.svg is neither its "photo" nor among its "photos"/);
  wrong((plan) => {
    plan.pages[1].photos = ['art/gas-meter.svg'];
    plan.pages[1].art = [{ file: 'art/gas-meter.svg', subject: 'a gas meter' }];
  }, /"photos" names art\/gas-meter\.svg, which opens \/gas-fitting\/[\s\S]*art art\/gas-meter\.svg is \/hot-water\/'s too/);
  const many = (plan) => {
    plan.pages[3].photos = Array.from({ length: 15 }, (_, n) => `art/office-${n}.svg`);
    plan.pages[3].art = plan.pages[3].photos.map((file) => ({ file, subject: 'the office' }));
  };
  assert.doesNotMatch(run((plan) => (drawn(plan), many(plan))).problems.join('\n'), /illustrations besides/, 'a full build has no cap');
  wrong((plan) => (many(plan), (plan.preview = true)), /the preview's plan marks 16 illustrations besides service pages' body pictures, 15 at most/);
  // A stub is not built.
  const stub = run((plan) => {
    drawn(plan);
    plan.preview = true;
    Object.assign(plan.pages[2], { stub: true, name: 'Gas fitting' });
    plan.writerBatches[1].shift();
  }).problems.join('\n');
  assert.match(stub, /page \/gas-fitting\/: a stub is not built, so it has no art/);
});

test("the plan names every photo a page shows, none another page's opening photo, and gives an FAQ page no faqs block", () => {
  const photos = (plan) => {
    plan.pages[0].photo = 'front.webp';
    plan.pages[1].photos = ['van.webp', 'tap.webp'];
  };
  assert.deepEqual(run(photos).problems, []);
  const wrong = (change, pattern) => assert.match(run((plan) => (photos(plan), change(plan))).problems.join('\n'), pattern);
  wrong((plan) => plan.pages[1].photos.push('front.webp'), /page \/hot-water\/: "photos" names front\.webp, which opens \//);
  wrong((plan) => (plan.pages[1].photos = 'van.webp'), /page \/hot-water\/: "photos" is a list/);
  const missing = checkPlan({ plan: (() => { const plan = good(); photos(plan); return plan; })(), map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']), fileExists: (file) => !file.endsWith('tap.webp') });
  assert.deepEqual(missing.problems, ['page /hot-water/: "photos" names a file that is not in capture/images/: tap.webp']);
  const faq = (path) => run((plan) => {
    plan.pages.push({ path, kind: 'page', from: [], purpose: 'the questions customers ask', blocks: ['faqs'] });
    plan.writerBatches[1].push(path);
  }).problems;
  assert.deepEqual(faq('/faqs/'), ['page /faqs/: a page whose subject is its questions has them as its headings, not a "faqs" block']);
  assert.deepEqual(faq('/frequently-asked-questions.html'), ['page /frequently-asked-questions.html: a page whose subject is its questions has them as its headings, not a "faqs" block']);
  assert.deepEqual(faq('/water-heater-faqs-guide/'), []);
});

test('a full build after a preview keeps every page of the preview, carries what it built, and writes only what changes', () => {
  // The preview built the home page and hot water; gas fitting and contact were stubs.
  const previewPlan = good();
  previewPlan.preview = true;
  previewPlan.pages[2] = { path: '/gas-fitting/', kind: 'service', from: [], name: 'Gas fitting', stub: true };
  previewPlan.pages[3] = { path: '/contact/', kind: 'page', from: [`${site}/contact/`], name: 'Contact', stub: true };
  previewPlan.pages[4] = { path: '/privacy/', kind: 'page', name: 'Privacy policy', stub: true, privacy: 'written' };
  const full = (plan) => {
    plan.pages[0].carried = true;
    plan.pages[0].revise = 'the cards name gas fitting, now built';
    plan.pages[1].carried = true;
    plan.writerBatches = [['/', '/gas-fitting/', '/contact/', '/privacy/']];
  };
  const check = (change) => {
    const plan = good();
    full(plan);
    change?.(plan);
    return checkPlan({ plan, map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']), previewPlan });
  };
  const ok = check();
  assert.deepEqual(ok.problems, []);
  assert.deepEqual([ok.counts.carried, ok.counts.revised], [2, 1]);
  const has = (change, text) => assert.ok(check(change).problems.some((problem) => problem.includes(text)), text);
  has((plan) => plan.writerBatches[0].push('/hot-water/'), 'nothing to change, so it belongs in no writer batch');
  has((plan) => plan.writerBatches[0].splice(0, 1), '/ is in no writer batch');
  has((plan) => delete plan.pages[1].carried, 'was built in the preview, so it is "carried": true');
  has((plan) => (plan.pages[2].carried = true), 'was a stub in the preview, so it is not "carried"');
  has((plan) => (plan.pages[2].revise = 'x'), '"revise" says what to change in a carried page');
  has((plan) => (plan.pages[0].revise = ''), '"revise" says what to change in a carried page');
  has((plan) => (plan.preview = true), '"carried" marks a page a preview built');
  has((plan) => { plan.pages.splice(2, 1); plan.writerBatches[0].splice(1, 1); plan.serviceGap = []; plan.navServices = ['/hot-water/']; }, '/gas-fitting/ was a page of the preview');
  assert.deepEqual(check((plan) => { plan.pages.splice(2, 1); plan.writerBatches[0].splice(1, 1); plan.serviceGap = []; plan.navServices = ['/hot-water/']; plan.redirects.push({ from: '/gas-fitting/', to: '/hot-water/', why: 'one page for both' }); }).problems, []);
});

test('every page of a group rebuilt whole is a page of the plan, a source or a redirect', () => {
  const rebuilt = { ...map, groups: [{ id: 'blog', count: 2, decision: 'all' }], pages: [...map.pages, record('/blog/b-post/', { group: 'blog' })] };
  const plan = good();
  plan.groups = [{ id: 'blog', decision: 'all', plan: 'every post, on the article layout' }];
  plan.pages.push({ path: '/blog/a-post/', kind: 'page', from: [`${site}/blog/a-post/`], purpose: 'a post' });
  plan.writerBatches[1].push('/blog/a-post/');
  const run = () => checkPlan({ plan, map: rebuilt, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']) }).problems;
  assert.deepEqual(run(), ['https://www.example.com/blog/b-post/ is in the capture but not in the plan: make it a page, a source ("from") or a redirect']);
  plan.redirects.push({ from: '/blog/b-post/', to: '/blog/a-post/', why: 'the same post twice' });
  assert.deepEqual(run(), []);
});

test("a page's source may be what the business said outside a site, named by its file in capture/", () => {
  const plan = good();
  plan.pages[2].from = ['answers', 'gbp:services'];
  const named = new Set(['answers', 'gbp']);
  const check = () => checkPlan({ plan, map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']), named }).problems;
  assert.deepEqual(check(), []);
  plan.pages[2].from.push('facebook');
  assert.match(check().join('\n'), /page \/gas-fitting\/: "from" names an address the capture does not have: facebook/);
});

test("a preview plans what it builds and the stubs, the service gap's new pages too; the redirects and the groups' plans are the full build's", () => {
  const checkIds = new Set(['first-phone-screen', 'page-per-service']);
  // Built: home and hot water, which folds in the old hot water page. Contact is a stub, and so is gas fitting, a
  // page the original never had, with no source. No redirect, no group plan, and the page that failed is not named.
  const lean = () => {
    const plan = good();
    plan.preview = true;
    delete plan.redirects;
    plan.groups = [{ id: 'blog', decision: 'none' }];
    plan.pages = [
      plan.pages[0],
      plan.pages[1],
      { path: '/gas-fitting/', kind: 'service', name: 'Gas fitting', stub: true },
      { path: '/contact/', kind: 'page', from: [`${site}/contact/`], name: 'Contact', stub: true },
      { path: '/privacy/', kind: 'page', name: 'Privacy policy', stub: true, privacy: 'written' },
    ];
    plan.navServices = ['/hot-water/'];
    plan.writerBatches = [['/', '/hot-water/']];
    plan.risks = [];
    return plan;
  };
  const ok = checkPlan({ plan: lean(), map, inventory, checkIds });
  assert.deepEqual(ok.problems, []);
  assert.deepEqual([ok.counts.pages, ok.counts.stubs, ok.counts.new, ok.counts.redirected], [5, 3, 2, 0]);
  const lost = lean();
  lost.pages.splice(3, 1);
  assert.deepEqual(checkPlan({ plan: lost, map, inventory, checkIds }).problems, [`${site}/contact/ is in the capture but not in the plan: make it a page, a stub or a source ("from")`]);
  const problems = (change) => {
    const plan = lean();
    change(plan);
    return checkPlan({ plan, map, inventory, checkIds }).problems;
  };
  assert.deepEqual(problems((plan) => plan.pages.splice(2, 1)), ['serviceGap "gas fitting" names /gas-fitting/, which is not a page of the plan: build it, or make it a stub']);
  assert.deepEqual(problems((plan) => delete plan.serviceGap), ['"serviceGap" is missing: a preview plans the service gap too, each new page built or a stub ([] where every service has a page)']);
  assert.deepEqual(problems((plan) => delete plan.serviceGap[0].page), ['serviceGap "gas fitting": "page" is missing: the path of its new page']);
  assert.deepEqual(problems((plan) => delete plan.pages[1].from), ['page /hot-water/: "from" must be a list (empty where no page of the original has its words)', `${site}/old-hot-water/ is in the capture but not in the plan: make it a page, a stub or a source ("from")`]);
  // The preview page cap counts the pages built, not the stubs; a full build has none.
  assert.deepEqual(checkPlan({ plan: lean(), map, inventory, checkIds, previewPages: 2 }).problems, []);
  assert.deepEqual(checkPlan({ plan: lean(), map, inventory, checkIds, previewPages: 1 }).problems, ['a preview builds 1 page at most; this one builds 2, 1 over: make the rest stubs, keeping the pages a customer opens first']);
  assert.deepEqual(checkPlan({ plan: good(), map, inventory, checkIds, previewPages: 1 }).problems, []);
  assert.deepEqual([previewCap('14'), previewCap(''), previewCap('${user_config.preview_pages}'), previewCap('0')], [14, 10, 10, 10]);
  const regrouped = lean();
  regrouped.groups[0].decision = 'all';
  assert.match(checkPlan({ plan: regrouped, map, inventory, checkIds }).problems.join('\n'), /the capture says "none", the plan says "all"/);

  const full = (change) => {
    const plan = good();
    plan.pages[0].carried = true;
    plan.pages[1].carried = true;
    plan.writerBatches = [['/gas-fitting/', '/contact/', '/privacy/']];
    change?.(plan);
    return checkPlan({ plan, map, inventory, checkIds, previewPlan: lean() }).problems;
  };
  assert.deepEqual(full(), []);
  assert.match(full((plan) => plan.redirects.pop()).join('\n'), /\/old-hot-water is folded into another page, so it needs a redirect/);
  assert.match(full((plan) => delete plan.groups[0].plan).join('\n'), /group "blog": "plan" is missing/);
  assert.match(full((plan) => plan.risks.pop()).join('\n'), /\/gone\/ \(failed: 404\) is not in the plan/);
});

test("every site has one privacy page: the original's own, kept, or one written from the business's facts", () => {
  const wrong = (change, pattern) => assert.match(run(change).problems.join('\n'), pattern);
  wrong((plan) => delete plan.pages[4].privacy, /no page is the privacy page: mark one "privacy": "written"/);
  wrong((plan) => (plan.pages[3].privacy = 'kept'), /"privacy" marks \/contact\/ and \/privacy\/: one page is the privacy page/);
  wrong((plan) => (plan.pages[4].privacy = true), /"privacy" is "kept" \(the original's own policy\) or "written"/);
  wrong((plan) => (plan.pages[4].kind = 'service'), /the privacy page is of kind "page"/);
  wrong((plan) => (plan.pages[4].privacy = 'kept'), /"kept" keeps the original's policy, so "from" names its page/);
  const withPolicy = { ...map, pages: [...map.pages, record('/privacy-policy/')] };
  const check = (change) => {
    const plan = good();
    change(plan);
    return checkPlan({ plan, map: withPolicy, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']) }).problems;
  };
  assert.match(check(() => {}).join('\n'), /the original has a privacy policy \(\/privacy-policy\): keep it, "privacy": "kept" with it in "from"/);
  assert.deepEqual(check((plan) => Object.assign(plan.pages[4], { path: '/privacy-policy/', from: [`${site}/privacy-policy/`], privacy: 'kept' }) && (plan.writerBatches[1][2] = '/privacy-policy/')), []);
  wrong((plan) => (plan.preview = true), /in a preview the privacy page is a stub/);
});

test("a custom component names the pages that place it and its block's id and title", () => {
  const custom = (plan) => {
    plan.pages[1].blocks.push('custom');
    plan.custom = [{ name: 'PriceTable', why: 'the price list has no block', pages: ['/hot-water/'], id: 'prices', title: 'Hot water prices' }];
  };
  assert.deepEqual(run(custom).problems, []);
  const wrong = (change, pattern) => assert.match(run((plan) => (custom(plan), change(plan))).problems.join('\n'), pattern);
  wrong((plan) => delete plan.custom, /page \/hot-water\/: plans a custom block, but no "custom" entry lists the page in "pages"/);
  wrong((plan) => (plan.custom[0].pages = ['/contact/']), /page \/hot-water\/: plans a custom block/);
  wrong((plan) => delete plan.custom[0].id, /custom "PriceTable": "id" is missing/);
  wrong((plan) => delete plan.custom[0].title, /custom "PriceTable": "title" is missing/);
  wrong((plan) => (plan.custom[0].name = 'price-table'), /"name" is the component's name, in PascalCase/);
  wrong((plan) => (plan.custom[0].pages = ['/nowhere/']), /custom "PriceTable" "pages" names \/nowhere\/, which is not a page of the plan/);
});

test("a page whose job is not the site's booking names its own main button: the business's own link, or a built page", () => {
  const store = 'https://shop.example.com/store?ref=site';
  const links = new Set(['shop.example.com/store']);
  const plan = (change) => {
    const made = good();
    made.pages.push({ path: '/shop/', kind: 'page', from: [], purpose: 'the shop', checks: ['first-phone-screen'], action: { label: 'Shop online', href: store } });
    made.writerBatches[1].push('/shop/');
    change?.(made);
    return checkPlan({ plan: made, map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service', 'enquiry-step-on-page']), links }).problems;
  };
  const shop = (made) => made.pages.at(-1);
  assert.deepEqual(plan(), []);
  // The capture holds the link by its host and path: a query of its own is fine, an address it never had is not.
  assert.deepEqual(plan((made) => (shop(made).action.href = 'https://www.shop.example.com/store/')), []);
  assert.deepEqual(plan((made) => (shop(made).action.href = 'https://shop.example.com/sale')), ['page /shop/: "action" goes to https://shop.example.com/sale, which the capture does not hold: use the business\'s own link, as the capture has it']);
  assert.deepEqual(plan((made) => (shop(made).action.href = '/contact/#enquiry')), []);
  assert.deepEqual(plan((made) => (shop(made).action.href = '/nowhere/')), ['page /shop/ "action" names /nowhere/, which is not a page of the plan']);
  assert.deepEqual(plan((made) => (shop(made).action = { label: 'Shop online' })), ['page /shop/: "action" is { "label", "href" }']);
  assert.deepEqual(plan((made) => Object.assign(shop(made), { kind: 'service', photos: ['shop.webp'] })), ['page /shop/: "action" is for a built page of kind "page" whose job is not the site\'s booking']);
  // Its job is its action, not an enquiry: the booking panels' check does not shape it.
  assert.deepEqual(plan((made) => shop(made).checks.push('enquiry-step-on-page')), ['page /shop/: its job is its "action", not an enquiry: drop "enquiry-step-on-page"']);
});

test('an article needs the page that lists them, plans no block but faqs, and only a fixed page lists them', () => {
  const problems = (change) => run((plan) => {
    plan.pages.push({ path: '/tips/a-post/', kind: 'article', from: [], purpose: 'a post' });
    plan.writerBatches[1].push('/tips/a-post/');
    change(plan);
  }).problems;
  assert.match(problems(() => {}).join('\n'), /the plan has articles, but no page lists them/);
  const listed = (plan) => {
    plan.pages.push({ path: '/tips/', kind: 'page', from: [], purpose: 'the posts', blocks: ['articles'] });
    plan.writerBatches[1].push('/tips/');
  };
  assert.deepEqual(problems(listed), []);
  assert.deepEqual(problems((plan) => listed(plan) || (plan.pages.at(-2).blocks = ['faqs'])), []);
  assert.match(problems((plan) => listed(plan) || (plan.pages.at(-2).blocks = ['cards'])).join('\n'), /an article plans no "cards" block/);
  assert.match(problems((plan) => listed(plan) || plan.pages[1].blocks.push('articles')).join('\n'), /"articles" block goes on a page of kind page[\s\S]*one page lists the articles/);
});

test("a service page shows one to three pictures in its body: a photo of its subject, else art, which the cap does not count", () => {
  const ids = new Set(['first-phone-screen', 'page-per-service']);
  const none = good();
  delete none.pages[2].photos;
  assert.match(checkPlan({ plan: none, map, inventory, checkIds: ids }).problems.join('\n'), /page \/gas-fitting\/: a service page shows one picture in its body besides the hero/);
  const art = good();
  art.pages[2].photos = ['art/gas-flue.svg'];
  art.pages[2].art = [{ file: 'art/gas-flue.svg', subject: 'a gas flue on an outside wall' }];
  art.pages[3].photos = Array.from({ length: 8 }, (_, n) => `art/office-${n}.svg`);
  art.pages[3].art = art.pages[3].photos.map((file) => ({ file, subject: 'the office' }));
  assert.deepEqual(checkPlan({ plan: art, map, inventory, checkIds: ids, fileExists: (file) => !file.startsWith('capture/images/art/') }).problems, []);  const four = good();
  four.pages[2].photos = ['art/a.svg', 'art/b.svg', 'art/c.svg', 'art/d.svg', 'art/e.svg'];
  four.pages[2].art = four.pages[2].photos.map((file) => ({ file, subject: 'a gas flue' }));
  assert.match(checkPlan({ plan: four, map, inventory, checkIds: ids }).problems.join('\n'), /page \/gas-fitting\/: a service page shows 3 pictures in its body at most/);
});

test('services.json: every service has its page, the pins are the top one or two, the menu the top five, in its order', () => {
  const services = () => ({
    made_by: 'plan',
    services: [
      { name: 'Hot water repairs', search: 'hot water system repair', reasons: ['first in the menu', 'named in 6 kept reviews'], page: '/hot-water/' },
      { name: 'Gas fitting', search: 'gas fitter', reasons: ['a Google category on the profile'], page: '/gas-fitting/' },
    ],
  });
  const check = (change, services_ = services()) => {
    const plan = good();
    change?.(plan, services_);
    return checkPlan({ plan, map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']), services: services_ }).problems;
  };
  assert.deepEqual(check(), [], 'the fixture plan follows its list');
  assert.deepEqual(checkPlan({ plan: good(), map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']) }).problems, [], 'not given: not checked');
  assert.match(checkPlan({ plan: good(), map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']), services: null }).problems.join('\n'), /services\.json is missing: .*npm run -s services/);
  assert.match(check(null, { ...services(), draft: true }).join('\n'), /services\.json: it is still the draft/);
  assert.match(check((plan, list) => (list.services[1].page = '/drains/')).join('\n'), /"Gas fitting" names \/drains\/, which is not a page of the plan/);
  assert.match(check((plan, list) => delete list.services[1].page).join('\n'), /services\[1\] "Gas fitting" has no "page"/);
  assert.match(check((plan, list) => (list.services[1].page = '/hot-water/')).join('\n'), /"Gas fitting" and "Hot water repairs" share \/hot-water\/: one page a service, none merged away/);
  assert.match(check((plan) => (plan.pinned = ['/gas-fitting/'])).join('\n'), /"pinned" is the first service's page in services\.json, or the first two's/);
  assert.match(check((plan) => (plan.pinned = [])).join('\n'), /"pinned" is the first service's page/);
  assert.deepEqual(check((plan) => (plan.pinned = ['/hot-water/', '/gas-fitting/'])), [], 'the top two pinned');
  assert.match(check((plan) => (plan.navServices = ['/gas-fitting/', '/hot-water/'])).join('\n'), /"navServices" is the first 5 services' pages in services\.json, in its order: \["\/hot-water","\/gas-fitting"\]/);
  assert.match(check((plan) => (plan.navServices = ['/hot-water/'])).join('\n'), /"navServices" is the first 5/, 'a full build lists them all, up to five');
  assert.match(check((plan) => plan.serviceGap.push({ service: 'drains', page: '/contact/' })).join('\n'), /serviceGap "drains" names \/contact\/, which is no service's page in services\.json/);
});
