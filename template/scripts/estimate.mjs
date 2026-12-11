#!/usr/bin/env node
/**
 * After a preview: what the full build should take, from what the preview used. Writes estimate.json and prints the
 * offer to carry on.
 *
 * The pages left (R) are the preview's stubs and the unbuilt pages of every group, as the full build rebuilds each one
 * not left out. R is rough: a preview plans no new service page it doesn't build, and stubs pages the full plan may
 * redirect. An undecided group gets a line of its own, its part of the figure; a group left out adds nothing; a shop's
 * feed isn't estimated yet. Each step scales from the preview's own
 * figures: writing at its rate a page, the build and the fact check by fits across 24 runs. n = R + 2 pages are
 * written (the hubs and the home page are revised too); each new page kind (K: a folder of three or more pages with
 * none built) adds a custom component. A preview has no fact check, so the full build checks every page, except after
 * an older, checked preview. The main session adds its share (s, 0.25 until measured): where other runs shared that
 * session, only the preview's part of it (run-log's settleMain). The result is shown from -30% to +50%.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { agentLines, currentRun, linesOfRun, OLDER_STEPS, settleMain, STEPS, usageByStep } from './run-log.mjs';

/** The constants: fitted across 24 service-site runs (agents' tokens in millions, minutes). Set again after three carry-ons. */
export const FIT = {
  fact: { run: 2.8, page: 0.19, pages: 25 }, // a fact check: per run, per page; pages a part
  build: { run: 4.4, page: 0.3 },
  shared: { tokens: 2, minutes: 5 }, // the shared files' update, added to the plan after an older preview (its own step then)
  component: 5, // a custom component, for each new kind of page
  writer: 7, // pages a writer
  together: 5,
  revised: 2, // built pages revised: the home page and a hub
  share: 0.25, // the main session's share, until measured
  low: 0.7,
  high: 1.5,
};
/** Typical runs, where a preview recorded no usage: agents 12M + 1.6M a page, and typical minutes. */
export const TYPICAL = { base: 12, page: 1.6, minutes: { photos: 5, plan: 13, components: 10, write: 9, build: 9, 'fact-check': 8 }, captureSeconds: 6 };
const NEEDED = ['plan', 'write', 'build'];

function pathOf(address) {
  try {
    return decodeURI(new URL(address, 'https://site.invalid').pathname).replace(/\/+$/, '') || '/';
  } catch {
    return String(address).replace(/\/+$/, '') || '/';
  }
}
const folder = (path) => {
  const parts = pathOf(path).split('/').filter(Boolean);
  return parts.length >= 2 ? parts[0] : null;
};

export const previewNumber = (record) => (record?.runs ? record.runs.map((run) => run.kind).lastIndexOf('preview') + 1 : 0);

export function previewFigures(record, lines, savedNow = 0) {
  const number = previewNumber(record);
  if (!number) return null;
  const run = record.runs[number - 1];
  const used = usageByStep(run, linesOfRun(record, number, lines));
  const step = (name) => used.steps[name] ?? { tokens: 0, minutes: 0, agents: 0 };
  const saved = run.pages?.saved ?? savedNow;
  const marks = run.steps ?? [];
  const capture = marks.findIndex((mark) => mark.step === 'capture');
  const seconds = capture !== -1 && marks[capture + 1] && saved ? (Date.parse(marks[capture + 1].at) - Date.parse(marks[capture].at)) / 1000 / saved : null;
  return {
    measured: NEEDED.every((name) => step(name).tokens > 0),
    tokens: Object.fromEntries([...STEPS, ...OLDER_STEPS].map((name) => [name, step(name).tokens / 1e6])),
    minutes: Object.fromEntries([...STEPS, ...OLDER_STEPS].map((name) => [name, step(name).minutes])),
    older: OLDER_STEPS.some((name) => step(name).agents > 0),
    checked: step('fact-check').agents > 0, // an older preview, which was fact-checked
    factRuns: step('fact-check').agents,
    factBeside: step('fact-check').beside ?? 0,
    saved,
    captureSeconds: seconds,
    agents: used.agents / 1e6,
    main: used.main ? used.main / 1e6 : null,
    // Where other runs shared the main session: `main` is the preview's share of `mainWhole`, `together` runs at most.
    ...(used.together ? { mainWhole: used.mainWhole / 1e6, together: used.together } : {}),
    minutesTotal: used.minutes,
  };
}

export function pagesLeft(plan, map) {
  const records = new Map();
  for (const record of map?.pages ?? []) for (const address of [record.url, record.servedAt].filter(Boolean)) records.set(pathOf(address), record);
  const groupOf = (page) => records.get(pathOf(page.path))?.group ?? (page.from ?? []).map((address) => records.get(pathOf(address))?.group).find(Boolean) ?? null;
  const built = (plan.pages ?? []).filter((page) => !page.stub);
  const builtPaths = new Set(built.map((page) => pathOf(page.path)));
  const decided = new Map((plan.groups ?? []).map((group) => [group.id, group.decision]));
  const groups = (map?.groups ?? []).map((group) => {
    const members = (map.pages ?? []).filter((record) => record.group === group.id && !['failed', 'redirect'].includes(record.state));
    const left = members.filter((record) => !builtPaths.has(pathOf(record.url)));
    return {
      id: group.id,
      pattern: group.pattern ?? '',
      decision: decided.get(group.id) === 'feed' ? 'feed' : group.decision,
      pages: members.length,
      saved: members.filter((record) => record.state === 'saved').length,
      left: left.map((record) => pathOf(record.url)),
      unsaved: left.filter((record) => record.state !== 'saved').length,
    };
  });
  const known = new Set(groups.map((group) => group.id));
  const oneOff = (plan.pages ?? []).filter((page) => page.stub && !known.has(groupOf(page))).map((page) => pathOf(page.path));
  return { built: built.length, stubs: (plan.pages ?? []).length - built.length, builtPaths, oneOff, groups };
}

export function newKinds(paths, builtPaths) {
  const builtFolders = new Set([...builtPaths].map(folder).filter(Boolean));
  const counts = new Map();
  for (const path of paths) if (folder(path)) counts.set(folder(path), (counts.get(folder(path)) ?? 0) + 1);
  return [...counts].filter(([name, count]) => count >= 3 && !builtFolders.has(name)).length;
}

/** Tokens (millions) and minutes by step, for R pages left, U to save first, K new kinds and B built. */
export function cost({ R, U, K, B }, figures, together = FIT.together) {
  const H = R ? Math.min(FIT.revised, B) : 0;
  const n = R + H;
  // The pages to check: every built page, as a preview has no fact check; after an older, checked preview, the n written.
  const checkedBefore = Boolean(figures?.checked);
  const c = checkedBefore ? n : R + B;
  const parts = Math.ceil(c / FIT.fact.pages);
  const writers = Math.ceil(n / FIT.writer);
  const measured = figures?.measured;
  const m = measured ? { ...figures.minutes, 'fact-check': (checkedBefore && figures.minutes['fact-check']) || TYPICAL.minutes['fact-check'] } : TYPICAL.minutes;
  const older = measured && figures.older;
  const write = Math.ceil(writers / together) * m.write * (writers > 2 ? 1.2 : 1);
  // The fact check's minutes past the build's look.
  const beside = measured && checkedBefore ? Math.min(figures.factBeside ?? 0, m['fact-check']) : 0;
  const past = (fact) => (beside ? Math.max(fact - beside, (fact * (m['fact-check'] - beside)) / m['fact-check']) : fact);
  const minutes = {
    capture: (U * (figures?.captureSeconds ?? TYPICAL.captureSeconds)) / 60,
    photos: U ? m.photos || TYPICAL.minutes.photos : 0,
    plan: m.plan + 0.06 * R + (older ? FIT.shared.minutes : 0),
    // Beside the writers: only what it takes beyond them.
    components: K ? Math.max(0, (m.components || TYPICAL.minutes.components) - write) : 0,
    write,
    build: m.build + 0.18 * R,
    'fact-check': past((Math.ceil(parts / together) * m['fact-check'] * (4.7 + 0.15 * Math.min(FIT.fact.pages, c))) / (4.7 + 0.15 * B)),
    findings: 10 + 0.2 * c,
  };
  if (!measured) return { n, K, c, tokens: { all: TYPICAL.base + TYPICAL.page * n + FIT.fact.page * (c - n) }, minutes };
  const t = figures.tokens;
  const factScale = checkedBefore ? t['fact-check'] / (FIT.fact.run * Math.max(1, figures.factRuns) + FIT.fact.page * B) : 1;
  const buildScale = t.build / (FIT.build.run + FIT.build.page * B);
  const tokens = {
    photos: U && figures.saved ? (t.photos * U) / figures.saved : 0,
    plan: t.plan + (older ? FIT.shared.tokens : 0),
    components: FIT.component * K,
    write: (n * t.write) / B,
    build: buildScale * (FIT.build.run + FIT.build.page * R),
    'fact-check': factScale * (FIT.fact.run * parts + FIT.fact.page * c),
  };
  return { n, K, c, tokens, minutes };
}

const sum = (values) => Object.values(values).reduce((total, value) => total + value, 0);

export function estimate({ plan, map, figures, together = FIT.together }) {
  const left = pagesLeft(plan, map);
  const B = Math.max(1, left.built);
  const share = figures?.measured && figures.main ? Math.min(0.6, Math.max(0.1, figures.main / figures.agents)) : FIT.share;
  const whole = (without = null) => {
    const groups = left.groups.filter((group) => (group.decision === 'all' || group.decision === 'sample') && group.id !== without);
    const paths = [...left.oneOff, ...groups.flatMap((group) => group.left)];
    const R = paths.length;
    const U = groups.reduce((total, group) => total + group.unsaved, 0);
    const spent = cost({ R, U, K: newKinds(paths, left.builtPaths), B }, figures, together);
    const agents = sum(spent.tokens);
    const total = agents * (1 + share);
    const time = sum(spent.minutes);
    return { pages: R, write: spent.n, check: spent.c, kinds: spent.K, capture: U, tokens: spent.tokens, agents, total, low: total * FIT.low, high: total * FIT.high, minutes: spent.minutes, time, timeLow: time * FIT.low, timeHigh: time * FIT.high };
  };
  const base = whole();
  const undecided = left.groups.filter((group) => group.decision === 'sample');
  return {
    measured: Boolean(figures?.measured),
    share,
    built: left.built,
    stubs: left.stubs,
    base,
    groups: undecided.map((group) => {
      const less = whole(group.id);
      return { id: group.id, pattern: group.pattern, pages: group.pages, saved: group.saved, tokens: base.total - less.total, minutes: base.time - less.time };
    }),
    catalogue: left.groups.some((group) => group.decision === 'feed'),
  };
}

/** Millions of tokens: to the nearest 5 from 20 up, else to the nearest one. */
export function millions(value) {
  if (value < 1) return 'under 1M';
  return `${value >= 20 ? Math.round(value / 5) * 5 : Math.round(value)}M`;
}
const QUARTERS = ['', '¼', '½', '¾'];
const hours = (minutes) => {
  const quarters = Math.max(1, Math.round(minutes / 15));
  return `${Math.floor(quarters / 4) || ''}${QUARTERS[quarters % 4]}`;
};
const fives = (minutes) => Math.max(5, Math.round(minutes / 5) * 5);
/** A time: in minutes to the nearest 5 under an hour and a half, else in hours to the quarter. */
export function duration(minutes) {
  return minutes < 90 ? `${fives(minutes)} minutes` : `${hours(minutes)} hours`;
}
export function durations(low, high) {
  return high < 90 ? `${fives(low)}–${fives(high)} minutes` : `${hours(low)}–${hours(high)} hours`;
}
const capturedOn = (map) => {
  const date = map?.captured ? new Date(map.captured) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
};

/** Once the full build is under way (`where` null), without the way in. */
export function offer(result, { figures, map, folder: where }) {
  const { base } = result;
  const capture = capturedOn(map);
  const used = Math.round(figures?.minutesTotal ?? 0);
  const took = used < 90 ? `${used} minutes` : `${Math.floor(used / 60)} hours ${used % 60} minutes`;
  const shared = figures?.together ? `; of the main session, which ${figures.together} runs shared, only this preview's share counts` : '';
  const from = result.measured ? `From what this preview used (${Math.round(figures.agents + (figures.main ?? 0))}M tokens, ${took}${shared})` : 'From typical runs';
  const lines = [`**Next: the full site.** This preview built ${result.built} of the site's ${result.built + base.pages} pages.`];
  if (!base.pages && !result.groups.length) {
    lines.push('Nothing is left to build: the preview is the whole site.');
    return lines.join(' ');
  }
  const keeps = `It keeps the capture${capture ? ` (from ${capture})` : ''}, the plan, the design`;
  lines.push(
    figures?.checked
      ? `The full build carries on from it. ${keeps}, the built pages and their fact check, and builds the ${base.pages} pages left.`
      : `The full build carries on from it. ${keeps} and the built pages, builds the ${base.pages} pages left, and fact-checks all ${base.check} pages.`,
    `${from}, it should take about ${millions(base.low).replace(/M$/, '')}–${millions(base.high)} tokens and ${durations(base.timeLow, base.timeHigh)}. Most of those tokens are cached re-reads.`,
  );
  const paragraphs = [lines.join(' ')];
  for (const group of result.groups) {
    paragraphs.push(`Includes the "${group.id}" group (${group.pattern}, ${group.pages} pages, ${group.saved} saved so far): about ${millions(group.tokens)} tokens and ${duration(group.minutes)}.`);
  }
  if (result.catalogue) paragraphs.push("The shop's catalogue, built from its feed, is not estimated yet.");
  if (where) paragraphs.push(`To carry on, run \`/b2c-seo-website-builder:rebuild-site ${where}\`. A new session costs less, because everything it needs is in the folder.`);
  return paragraphs.join('\n\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log("usage: node scripts/estimate.mjs [--project <folder>] [--together <agents at once>]   after a preview: writes estimate.json and prints the full build's offer");
    process.exit(0);
  }
  const flag = process.argv.indexOf('--project');
  const project = resolve(flag === -1 ? '.' : process.argv[flag + 1]);
  const at = process.argv.indexOf('--together');
  const together = at === -1 ? FIT.together : Number(process.argv[at + 1]);
  if (!Number.isInteger(together) || together < 1) {
    console.error('estimate: --together takes a whole number of agents, 1 or more');
    process.exit(2);
  }
  const read = (file) => {
    try {
      return JSON.parse(readFileSync(join(project, file), 'utf8'));
    } catch {
      return null;
    }
  };
  const plan = [read('plan.json'), read('plan-preview.json')].find((candidate) => candidate?.preview);
  const map = read('capture/site-map.json');
  if (!plan || !map) {
    console.error(`estimate: ${plan ? 'capture/site-map.json is missing' : "no preview's plan (plan.json or plan-preview.json with \"preview\": true)"}`);
    process.exit(2);
  }
  const record = read('run.json');
  // A preview recorded before shares were worked out at `done`: worked out here, not written back.
  if (previewNumber(record)) settleMain(project, record, previewNumber(record));
  const figures = previewFigures(record, agentLines(project), (map.pages ?? []).filter((page) => page.state === 'saved').length);
  const result = estimate({ plan, map, figures, together });
  const words = offer(result, { figures, map, folder: currentRun(record)?.run.kind === 'full-build' ? null : project });
  const round = (value) => Math.round(value * 10) / 10;
  const steps = (values) => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, round(value)]));
  writeFileSync(
    join(project, 'estimate.json'),
    `${JSON.stringify({
      made: new Date().toISOString(),
      measured: result.measured,
      share: round(result.share),
      preview: {
        built: result.built, stubs: result.stubs,
        ...(figures?.measured ? { tokens: round(figures.agents + (figures.main ?? 0)), minutes: Math.round(figures.minutesTotal), main: round(figures.main ?? 0) } : {}),
        ...(figures?.measured && figures.together ? { mainWhole: round(figures.mainWhole), together: figures.together } : {}),
      },
      base: {
        pages: result.base.pages, write: result.base.write, check: result.base.check, kinds: result.base.kinds, capture: result.base.capture,
        tokens: steps(result.base.tokens), agents: round(result.base.agents), total: round(result.base.total), low: round(result.base.low), high: round(result.base.high),
        minutes: steps(result.base.minutes), time: Math.round(result.base.time),
        text: `${millions(result.base.low).replace(/M$/, '')}–${millions(result.base.high)} tokens, ${durations(result.base.timeLow, result.base.timeHigh)}`,
      },
      groups: result.groups.map((group) => ({ ...group, tokens: round(group.tokens), minutes: Math.round(group.minutes) })),
      catalogue: result.catalogue,
    }, null, 1)}\n`,
  );
  console.log(words);
}
