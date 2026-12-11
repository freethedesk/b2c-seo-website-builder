import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cost, duration, durations, estimate, millions, offer, previewFigures } from './estimate.mjs';

const site = 'https://www.example.com';
// The three real previews below ran before the plan step took in the shared files: `foundation` was a step then.
const OLDER = ['photos', 'plan', 'foundation', 'write', 'build', 'fact-check'];
const NOW = ['photos', 'plan', 'write', 'build', 'fact-check'];

/**
 * A preview as its files hold it: `built` paths, one-off `stubs`, and `groups` of { id, pattern, decision, saved,
 * listed, stubs }; with its run record built from tokens (millions) and minutes by step, as its agents used them.
 */
function preview({ built, stubs, groups = [], steps = OLDER, tokens, minutes, factRuns = 1, saved, captureSeconds, previewMinutes, beside = 0, main }) {
  const plan = { preview: true, pages: [], groups: groups.map((group) => ({ id: group.id, decision: group.planDecision ?? group.decision, plan: '...' })) };
  const map = { captured: '2026-12-07T02:00:00.000Z', groups: [], pages: [] };
  for (const path of built) {
    plan.pages.push({ path, kind: path === '/' ? 'home' : 'page', from: [`${site}${path}`] });
    map.pages.push({ url: `${site}${path}`, group: null, state: 'saved' });
  }
  for (const path of stubs) {
    plan.pages.push({ path, kind: 'page', from: [`${site}${path}`], name: path, stub: true });
    map.pages.push({ url: `${site}${path}`, group: null, state: 'saved' });
  }
  for (const group of groups) {
    const members = Array.from({ length: group.saved + group.listed }, (_, at) => group.path(at));
    map.groups.push({ id: group.id, pattern: group.pattern, count: members.length, decision: group.decision });
    members.forEach((path, at) => {
      map.pages.push({ url: `${site}${path}`, group: group.id, state: at < group.saved ? 'saved' : 'listed' });
      if (group.built?.includes(at)) plan.pages.push({ path, kind: 'service', from: [`${site}${path}`] });
      else if (at < group.stubs) plan.pages.push({ path, kind: 'page', from: [`${site}${path}`], name: path, stub: true });
    });
  }
  const started = Date.parse('2026-12-07T02:00:00.000Z');
  const at = (minute) => new Date(started + minute * 60000).toISOString();
  const record = {
    runs: [{
      kind: 'preview', started: at(0), finished: at(previewMinutes),
      steps: [{ step: 'capture', at: at(1) }, { step: 'logo', at: at(1 + (saved * captureSeconds) / 60) }],
      pages: { built: built.length, stubs: stubs.length, saved },
      ...(main ? { main } : {}),
    }],
  };
  // One step after another, from minute 10; the fact check `beside` minutes before the build ends.
  const lines = [];
  let clock = 10;
  steps.forEach((step, at_) => {
    const runs = step === 'fact-check' ? factRuns : 1;
    if (step === 'fact-check') clock -= beside;
    for (let run = 0; run < runs; run++) {
      lines.push({ run: 1, agent: step, id: `${step}-${run}`, started: at(clock), ended: at(clock + minutes[at_] / runs), input: 0, cacheWrite: 0, cacheRead: (tokens[at_] * 1e6) / runs, output: 0 });
    }
    clock += minutes[at_] / runs;
  });
  return { plan, map, figures: previewFigures(record, lines) };
}

const range = (value, low, high) => assert.ok(value >= low && value <= high, `${value} is not within ${low}–${high}`);

// Three real previews, under made-up names, in the shape of their own files, with what they used. Each estimate
// was also worked by hand: the figures in the comments.
const builder = () => preview({
  built: ['/', '/custom-homes', '/renovations', '/gallery', '/latest-build', '/who-we-are', '/why-us', '/our-approach', '/testimonials', '/awards', '/blog', '/contact-us'],
  stubs: Array.from({ length: 49 }, (_, at) => `/project-${at}`),
  groups: [
    { id: 'blog', pattern: '/blog/*', decision: 'sample', saved: 5, listed: 47, stubs: 5, path: (at) => `/blog/post-${at}` },
    { id: 'blog-2', pattern: '/blog/#/#/#/*', decision: 'sample', saved: 5, listed: 32, stubs: 5, path: (at) => `/blog/2019/05/01/post-${at}` },
  ],
  tokens: [1.7, 4.5, 15.7, 11.3, 4.6, 5.2], minutes: [6.5, 6.7, 13.5, 10.3, 9.5, 7.0], factRuns: 2, saved: 87, captureSeconds: 7.8, previewMinutes: 56,
});
const painterRun = {
  built: ['/', '/about-us/', '/contact/', '/services/', '/services/residential/', '/services/commercial/', '/services/colour/', '/gallery/', '/testimonials/', '/faqs/', '/services-area/', '/blog/'],
  // Its 24 posts are one-off pages, and none was built.
  stubs: [...Array.from({ length: 24 }, (_, at) => `/blog/post-${at}/`), '/services/tiling/', '/services/roofs/', '/services/strata/', '/privacy-policy/'],
  groups: [
    { id: 'services-area', pattern: '/services-area/*', decision: 'sample', saved: 5, listed: 35, stubs: 9, path: (at) => `/services-area/suburb-${at}/` },
    { id: 'services', pattern: '/services/*/*', decision: 'sample', saved: 5, listed: 15, stubs: 5, path: (at) => `/services/residential/room-${at}/` },
  ],
  tokens: [1.8, 2.7, 3.4, 8.2, 6.9, 8.3], minutes: [4.4, 4.9, 4.6, 5.4, 9.9, 8.0], saved: 55, captureSeconds: 3.8, previewMinutes: 40,
};
const painter = () => preview(painterRun);
const salon = () => preview({
  built: ['/', '/about-us/', '/contact-us/'],
  stubs: ['/privacy-policy/'],
  // A group rebuilt whole: six of its twelve pages built in the preview, six stubs.
  groups: [{ id: 'service', pattern: '/service/*', decision: 'all', saved: 12, listed: 0, stubs: 12, built: [0, 1, 2, 3, 4, 5], path: (at) => `/service/treatment-${at}/` }],
  tokens: [1.9, 6.1, 20.2, 12.3, 6.9, 6.1], minutes: [3.9, 11.7, 12.9, 10.2, 7.0, 7.6], saved: 63, captureSeconds: 6, previewMinutes: 58,
});

/** The same preview with every group left out (`download --none`). */
const leftOut = ({ map, ...rest }) => ({ ...rest, map: { ...map, groups: map.groups.map((group) => ({ ...group, decision: 'none' })) } });

test("a builder: both blog groups rebuilt, as a full build does, and left out", () => {
  const { plan, map, figures } = builder();
  const result = estimate({ plan, map, figures });
  assert.deepEqual([result.base.pages, result.base.write, result.base.kinds, result.base.capture], [138, 140, 1, 79]);
  range(result.base.total, 245, 255); // by hand: 250M (175–375M)
  range(result.base.time, 170, 200); // ~3 h
  // 20 writers: four rounds at five agents at once, two at fifteen. The tokens are the same.
  const wide = estimate({ plan, map, figures, together: 15 }).base;
  assert.equal(wide.total, result.base.total);
  assert.equal(wide.minutes.write, result.base.minutes.write / 2);
  const out = estimate(leftOut(builder())).base;
  assert.deepEqual([out.pages, out.write, out.kinds], [49, 51, 0]);
  range(out.agents, 76, 78); // by hand: 77M
  range(out.total, 95, 98); // 97M (70–145M)
  range(out.time, 80, 95); // ~1½ h
  assert.deepEqual(result.groups.map((group) => [group.id, group.pages, group.saved]), [['blog', 52, 5], ['blog-2', 37, 5]]);
  for (const group of result.groups) assert.ok(group.tokens > 0 && group.tokens < result.base.total - out.total, group.id);
  const words = offer(result, { figures, map, folder: '/work/builder' });
  assert.match(words, /This preview built 12 of the site's 150 pages\./);
  assert.match(words, /builds the 138 pages left\. From what this preview used \(43M tokens, 56 minutes\), it should take about 175–375M tokens and [^.]+ hours\. Most of those tokens are cached re-reads\./);
  assert.match(words, /keeps the capture \(from 7 December 2026\)/);
  assert.match(words, /Includes the "blog" group \(\/blog\/\*, 52 pages, 5 saved so far\): about \d+M tokens and/);
  assert.doesNotMatch(words, /as well|adds about/);
  assert.match(words, /run `\/b2c-seo-website-builder:rebuild-site \/work\/builder`\. A new session costs less/);
  assert.ok(!/\$|dollar|cost [0-9]/i.test(words), 'no money figures');
});

test("a painter: its posts are a new kind even with both groups left out; a group's stubs are not counted twice", () => {
  const out = estimate(leftOut(painter())).base;
  // The hand count took 10 group stubs (R 32, 81M); the preview has 14, so 28 are left and the estimate is a little lower.
  assert.deepEqual([out.pages, out.kinds], [28, 1]);
  range(out.total, 72, 82); // by hand: 81M (57–121M)
  const both = estimate(painter()).base;
  assert.deepEqual([both.pages, both.kinds, both.capture], [88, 2, 50]); // 40 suburb pages and 20 room pages, none built
  range(both.total, 180, 196); // by hand: 195M (R 92)
});

test('a salon: its group is already whole, so only its stubs are left', () => {
  const { plan, map, figures } = salon();
  const result = estimate({ plan, map, figures });
  assert.deepEqual([result.base.pages, result.base.kinds, result.groups.length], [7, 0, 0]);
  range(result.base.total, 37, 42); // by hand: 39M, taking one built page to revise where the estimate takes two
  range(result.base.time, 50, 60); // ~55 min
  assert.match(offer(result, { figures, map, folder: '/work/salon' }), /about 30–60M tokens and 40–80 minutes/);
});

test("a preview whose plan step drafted the shared files: the full build's plan is that step, and a new kind adds a custom component beside the writers", () => {
  const older = painter();
  // The painter again, its plan and foundation as one plan step, and no custom component.
  const now = preview({ ...painterRun, steps: NOW, tokens: [1.8, 2.7 + 3.4, 8.2, 6.9, 8.3], minutes: [4.4, 4.9 + 4.6, 5.4, 9.9, 8.0] });
  assert.deepEqual([older.figures.older, now.figures.older], [true, false]);
  const [before, after] = [estimate(leftOut(older)).base, estimate(leftOut(now)).base];
  assert.equal(after.kinds, 1);
  assert.ok(!('foundation' in after.tokens) && !('foundation' in after.minutes));
  assert.deepEqual([before.tokens.plan, after.tokens.plan, before.tokens.components, after.tokens.components].map((value) => Math.round(value * 10) / 10), [4.7, 6.1, 5, 5]);
  range(after.agents - before.agents, 1.3, 1.5);
  // The component outlasts the one round of writers: its minutes beyond theirs.
  range(after.minutes.components, 3, 4);
  range(after.minutes.plan - before.minutes.plan, -0.5, -0.3); // the preview's 9.5 minutes, where the older one takes its 4.9 and 5 for the update
});

test("a fact check that started while the preview's build looked: the full build counts only its minutes past the build", () => {
  const older = painter();
  assert.equal(older.figures.factBeside, 0, 'one step after the other');
  const before = estimate(older).base;
  const now = preview({ ...painterRun, beside: 6 });
  assert.equal(now.figures.factBeside, 6);
  const after = estimate(now).base;
  assert.deepEqual(after.tokens, before.tokens, 'the same tokens');
  // 30 pages to check, in two parts at once: 10.4 minutes, less the 6 the preview's 8 ran beside its build.
  range(before.minutes['fact-check'], 10.3, 10.5);
  range(after.minutes['fact-check'], 4.3, 4.5);
  range(before.time - after.time, 5.9, 6.1);
  // A short fact check (3 pages: 6.3 minutes) counts the preview's share past the build, a quarter, not 0.3 minutes.
  range(cost({ R: 1, U: 0, K: 0, B: 12 }, now.figures).minutes['fact-check'], 1.5, 1.7);
});

test('a preview with no fact check: the full build checks every page, the built ones too, by the fit', () => {
  const checked = painter();
  // The painter again, as a preview runs now: no fact check.
  const now = preview({ ...painterRun, steps: OLDER.slice(0, 5), tokens: painterRun.tokens.slice(0, 5), minutes: painterRun.minutes.slice(0, 5) });
  assert.deepEqual([now.figures.measured, now.figures.checked, checked.figures.checked], [true, false, true]);
  const [before, after] = [estimate(leftOut(checked)).base, estimate(leftOut(now)).base];
  // 28 pages left and 12 built: all 40 checked, in two parts, where after a checked preview the 30 written are.
  assert.deepEqual([before.check, after.check], [30, 40]);
  range(after.tokens['fact-check'], 13.1, 13.3); // by the fit: 2.8M a part, 0.19M a page
  range(after.minutes['fact-check'], 10.3, 10.5); // typical minutes, 8 for the 12 pages, scaled to a part of 25
  assert.equal(after.minutes.findings - before.minutes.findings, 2);
  assert.deepEqual([after.tokens.write, after.tokens.build, after.minutes.write], [before.tokens.write, before.tokens.build, before.minutes.write]);
  const words = offer(estimate(leftOut(now)), { figures: now.figures, map: now.map, folder: '/x' });
  assert.match(words, /keeps the capture \(from 7 December 2026\), the plan, the design and the built pages, builds the 28 pages left, and fact-checks all 40 pages\./);
});

test("a main session that other runs shared: only the preview's share counts, and the offer says so", () => {
  const session = (cacheRead, shared) => [{ transcript: '/s.jsonl', replies: 40, input: 0, cacheWrite: 0, cacheRead, output: 0, ...(shared ? { shared } : {}) }];
  const alone = preview({ ...painterRun, main: session(15e6) });
  const batch = preview({ ...painterRun, main: session(15e6, { runs: 3, input: 0, cacheWrite: 0, cacheRead: 5e6, output: 0 }) });
  assert.deepEqual([alone.figures.main, alone.figures.together], [15, undefined]);
  assert.deepEqual([batch.figures.main, batch.figures.mainWhole, batch.figures.together], [5, 15, 3]);
  const [whole, part] = [estimate(alone), estimate(batch)];
  range(whole.share, 0.47, 0.49); // 15M of the agents' 31.3M
  range(part.share, 0.15, 0.17); // 5M
  assert.equal(part.base.agents, whole.base.agents, 'the agents the same');
  range(part.base.total / whole.base.total, 0.78, 0.79); // 1.16 / 1.48
  assert.match(offer(whole, { figures: alone.figures, map: alone.map, folder: '/x' }), /From what this preview used \(46M tokens, 40 minutes\), it should take/);
  assert.match(offer(part, { figures: batch.figures, map: batch.map, folder: '/x' }), /From what this preview used \(36M tokens, 40 minutes; of the main session, which 3 runs shared, only this preview's share counts\), it should take/);
});

test('nothing left to build, no usage recorded, and a catalogue from a feed', () => {
  const { map, figures } = salon();
  const whole = { preview: true, pages: [{ path: '/', kind: 'home', from: [] }, { path: '/about-us/', kind: 'page', from: [] }], groups: [] };
  const alone = { ...map, groups: [], pages: map.pages.filter((page) => !page.group) };
  const nothing = estimate({ plan: whole, map: alone, figures });
  assert.equal(offer(nothing, { figures, map: alone, folder: '/x' }), "**Next: the full site.** This preview built 2 of the site's 2 pages. Nothing is left to build: the preview is the whole site.");

  const { plan, map: builderMap } = leftOut(builder());
  const typical = estimate({ plan, map: builderMap, figures: null });
  assert.equal(typical.measured, false);
  // 12M and 1.6M for each page written, and the fact check of the 10 built pages not written.
  range(typical.base.agents, 12 + 1.6 * 51 + 0.19 * 10 - 0.1, 12 + 1.6 * 51 + 0.19 * 10 + 0.1);
  assert.match(offer(typical, { figures: null, map: builderMap, folder: '/x' }), /From typical runs, it should take about/);

  const shop = painter();
  shop.plan.groups[0].decision = 'feed';
  const feed = estimate(shop);
  assert.equal(feed.catalogue, true);
  assert.deepEqual(feed.groups.map((group) => group.id), ['services'], 'a feed has no group line');
  assert.match(offer(feed, { ...shop, folder: '/x' }), /The shop's catalogue, built from its feed, is not estimated yet\./);
});

test('the figures in words', () => {
  assert.deepEqual([millions(0.4), millions(7.6), millions(67.9), millions(145.4)], ['under 1M', '8M', '70M', '145M']);
  assert.deepEqual([duration(37), duration(91), durations(38, 82), durations(61, 130), durations(43, 91)], ['35 minutes', '1½ hours', '40–80 minutes', '1–2¼ hours', '¾–1½ hours']);
});
