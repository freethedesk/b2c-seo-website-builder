import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkPlan, pathOf } from './check-plan.mjs';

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
    { path: '/hot-water/', kind: 'service', from: [`${site}/hot-water/`, `${site}/old-hot-water/`], purpose: 'hot water', checks: ['page-per-service'], blocks: ['faqs'] },
    { path: '/gas-fitting/', kind: 'service', from: [], purpose: 'a service the menu names', checks: ['page-per-service'] },
    { path: '/contact/', kind: 'page', from: [`${site}/contact/`], purpose: 'contact', blocks: ['contact', 'map'] },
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
  writerBatches: [['/', '/hot-water/'], ['/gas-fitting/', '/contact/']],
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
  assert.deepEqual(counts, { pages: 4, kept: 3, new: 1, merged: 1, redirected: 1, stubs: 0, preview: false, carried: 0, revised: 0, reference: null });
  assert.equal(pathOf('https://www.example.com/a/b/?x=1#top'), '/a/b?x=1');
});

test('a page, a job or a group cannot be lost', () => {
  const lost = (change, pattern) => assert.match(run(change).problems.join('\n'), pattern);
  lost((plan) => plan.pages.pop() && plan.writerBatches[1].pop(), /\/contact\/ is in the capture but not in the plan/);
  lost((plan) => plan.redirects.pop(), /\/old-hot-water is folded into another page, so it needs a redirect/);
  lost((plan) => plan.risks.pop(), /\/gone\/ \(failed: 404\) is not in the plan/);
  lost((plan) => plan.jobs.splice(1, 1), /booking\[0\] \(https:\/\/x\.cliniko\.com\/bookings\) is in the inventory but no job covers it/);
  lost((plan) => delete plan.jobs[1].dropped, /say where the new site does it/);
  lost((plan) => plan.jobs.pop(), /addons\[0\] \(Tawk\.to\) is in the inventory but no job covers it/);
  lost((plan) => plan.groups.pop(), /group "blog" \(30 pages\) is not in "groups"/);
  lost((plan) => (plan.groups[0].decision = 'all'), /the capture says "none", the plan says "all"/);
});

test('a plan names only what exists', () => {
  const wrong = (change, pattern) => assert.match(run(change).problems.join('\n'), pattern);
  wrong((plan) => plan.pages[1].from.push(`${site}/made-up/`), /"from" names an address the capture does not have/);
  wrong((plan) => plan.pages[1].checks.push('be-nice'), /no check is called "be-nice"/);
  wrong((plan) => plan.pages[1].blocks.push('carousel'), /no block is called "carousel"/);
  assert.deepEqual(run((plan) => plan.pages[0].blocks.push('people', 'badges', 'service-area')).problems, []);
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

test("the plan says whether the business's country has a reference file of its rules", () => {
  const reference = (region) => checkPlan({ plan: { ...good(), region }, map, inventory, checkIds: new Set(['first-phone-screen', 'page-per-service']), regions: new Set(['au', 'us', 'eu']) });
  assert.equal(reference('eu').counts.reference, true);
  assert.equal(reference('nz').counts.reference, false);
  assert.deepEqual(reference('nz').problems, []);
});

test('a preview leaves pages as stubs: named, in no writer batch, and never a page the menu leads with', () => {
  const preview = (plan) => {
    plan.preview = true;
    plan.pages[2] = { path: '/gas-fitting/', kind: 'service', from: [], name: 'Gas fitting', stub: true };
    plan.navServices = ['/hot-water/'];
    plan.writerBatches = [['/', '/hot-water/', '/contact/']];
  };
  const ok = run(preview);
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.counts.stubs, 1);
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
  // The hero's frame is no reason to swap: the photo is framed instead.
  assert.match(check((plan) => { plan.pages[0].photo = 'front.webp'; plan.pages[1].photoWhy = 'crop: the van is cut off'; }).join('\n'), /page \/hot-water\/: the original opened with van\.webp/);
  // A body photo binds as a hero photo does.
  const body = photosText.replace('500x400 | photo | small', '700x500 | photo | body');
  assert.match(check((plan) => { plan.pages[0].photo = 'front.webp'; plan.pages[1].photo = 'van.webp'; }, body).join('\n'), /page \/contact\/: the original opened with tiny\.webp/);
  // A photo that opens another page of the plan is not asked for twice.
  assert.deepEqual(check((plan) => { plan.pages[3].photo = 'front.webp'; plan.pages[1].photo = 'van.webp'; }), []);
});

test('a full build after a preview keeps every page of the preview, carries what it built, and writes only what changes', () => {
  // The preview built the home page and hot water; gas fitting and contact were stubs.
  const previewPlan = good();
  previewPlan.preview = true;
  previewPlan.pages[2] = { path: '/gas-fitting/', kind: 'service', from: [], name: 'Gas fitting', stub: true };
  previewPlan.pages[3] = { path: '/contact/', kind: 'page', from: [`${site}/contact/`], name: 'Contact', stub: true };
  const full = (plan) => {
    plan.pages[0].carried = true;
    plan.pages[0].revise = 'the cards name gas fitting, now built';
    plan.pages[1].carried = true;
    plan.writerBatches = [['/', '/gas-fitting/', '/contact/']];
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
  // A stub may become a redirect, never disappear.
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
