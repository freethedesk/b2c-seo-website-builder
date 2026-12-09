#!/usr/bin/env node
/**
 * After a preview: what the full build should take, from what the preview used, and the offer to carry on.
 * Writes estimate.json and prints the offer.
 *
 *   npm run -s estimate [-- --project <folder>] [--together <n>]
 *
 * The pages left (R) are the preview's stubs, and every page of a group rebuilt whole (`all`) that it did not build.
 * A preview plans no new service page it does not build, and stubs pages the full plan may redirect: R is rough.
 * A group still undecided (`sample`) is offered on its own line, with what rebuilding it adds; a group left out
 * (`none`) adds nothing; a shop's catalogue from its feed (`feed`) is not estimated yet.
 *
 * Each step is scaled from the preview's own figures (run.json and run-agents.jsonl): writing at the preview's rate
 * a page, the build and the fact check by fits across 24 service-site runs, scaled to this site. n = R + 2 pages are
 * written (the hubs and the home page are revised too). A new page kind (K) is a folder of three or more pages left
 * with no page built in it: each adds a custom component, written beside the writers. The full build's plan step is
 * taken as the preview's, which drafted the shared files the full build updates; an older preview, whose shared files
 * were a step of their own (`foundation`), adds their update to its plan. The main session adds its measured share
 * (s, 0.25 until measured). The result is shown from -30% to +50%. With no usage recorded, the figures are typical
 * runs'. Writers and fact-check parts run `--together` at once (the plugin's agents-at-once setting; 5 when not
 * given). The fact check starts while the build looks: its minutes count less those it ran beside the preview's
 * build, and never less than the preview's share past the build.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { agentLines, currentRun, linesOfRun, OLDER_STEPS, STEPS, usageByStep } from './run-log.mjs';

/** The constants: fitted across 24 service-site runs (agents' tokens in millions, minutes). Set again after three carry-ons. */
export const FIT = {
  fact: { run: 2.8, page: 0.19, pages: 25 }, // a fact check: per run, per page; pages a part
  build: { run: 4.4, page: 0.3 },
  shared: { tokens: 2, minutes: 5 }, // the shared files' update, added to the plan after an older preview (its own step then)
  component: 5, // a custom component, for each new kind of page
  writer: 7, // pages a writer
  together: 5, // agents at once, unless --together says otherwise
  revised: 2, // built pages revised: the home page and a hub
  share: 0.25, // the main session's share, until measured
  low: 0.7,
  high: 1.5,
};
/** Typical runs, where a preview recorded no usage: agents 12M + 1.6M a page, and typical minutes. */
export const TYPICAL = { base: 12, page: 1.6, minutes: { photos: 5, plan: 13, components: 10, write: 9, build: 9, 'fact-check': 8 }, captureSeconds: 6 };
const NEEDED = ['plan', 'write', 'build', 'fact-check'];

/** An address as a path to compare: no host, no trailing slash. */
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

/** The preview's figures from its run record: tokens (millions) and minutes by step. Null where it recorded no usage. */
export function previewFigures(record, lines, savedNow = 0) {
  const number = record?.runs ? record.runs.map((run) => run.kind).lastIndexOf('preview') + 1 : 0;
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
    factRuns: step('fact-check').agents,
    factBeside: step('fact-check').beside ?? 0,
    saved,
    captureSeconds: seconds,
    agents: used.agents / 1e6,
    main: used.main ? used.main / 1e6 : null,
    minutesTotal: used.minutes,
  };
}

/** The pages left to build: the stubs outside any group, and each group's pages, with what the full plan decides of it. */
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

/** New page kinds among the pages left: a folder of three or more with no page built in it. */
export function newKinds(paths, builtPaths) {
  const builtFolders = new Set([...builtPaths].map(folder).filter(Boolean));
  const counts = new Map();
  for (const path of paths) if (folder(path)) counts.set(folder(path), (counts.get(folder(path)) ?? 0) + 1);
  return [...counts].filter(([name, count]) => count >= 3 && !builtFolders.has(name)).length;
}

/** Tokens (millions, agents) and minutes by step, for R pages left, U to save first and K new kinds. */
export function cost({ R, U, K, B }, figures, together = FIT.together) {
  const H = R ? Math.min(FIT.revised, B) : 0;
  const n = R + H;
  const parts = Math.ceil(n / FIT.fact.pages);
  const writers = Math.ceil(n / FIT.writer);
  const measured = figures?.measured;
  const m = measured ? figures.minutes : TYPICAL.minutes;
  const older = measured && figures.older;
  const write = Math.ceil(writers / together) * m.write * (writers > 2 ? 1.2 : 1);
  // The fact check's minutes past the build's look.
  const beside = measured ? Math.min(figures.factBeside ?? 0, m['fact-check']) : 0;
  const past = (fact) => (beside ? Math.max(fact - beside, (fact * (m['fact-check'] - beside)) / m['fact-check']) : fact);
  const minutes = {
    capture: (U * (figures?.captureSeconds ?? TYPICAL.captureSeconds)) / 60,
    photos: U ? m.photos || TYPICAL.minutes.photos : 0,
    plan: m.plan + 0.06 * R + (older ? FIT.shared.minutes : 0),
    // Beside the writers: only what it takes beyond them.
    components: K ? Math.max(0, (m.components || TYPICAL.minutes.components) - write) : 0,
    write,
    build: m.build + 0.18 * R,
    'fact-check': past((Math.ceil(parts / together) * m['fact-check'] * (4.7 + 0.15 * Math.min(FIT.fact.pages, n))) / (4.7 + 0.15 * B)),
    findings: 10 + 0.2 * n,
  };
  if (!measured) return { n, K, tokens: { all: TYPICAL.base + TYPICAL.page * n }, minutes };
  const t = figures.tokens;
  const factScale = t['fact-check'] / (FIT.fact.run * Math.max(1, figures.factRuns) + FIT.fact.page * B);
  const buildScale = t.build / (FIT.build.run + FIT.build.page * B);
  const tokens = {
    photos: U && figures.saved ? (t.photos * U) / figures.saved : 0,
    plan: t.plan + (older ? FIT.shared.tokens : 0),
    components: FIT.component * K,
    write: (n * t.write) / B,
    build: buildScale * (FIT.build.run + FIT.build.page * R),
    'fact-check': factScale * (FIT.fact.run * parts + FIT.fact.page * n),
  };
  return { n, K, tokens, minutes };
}

const sum = (values) => Object.values(values).reduce((total, value) => total + value, 0);

/**
 * The estimate: the base (the stubs and the groups already rebuilt whole, or `rebuild` as well), each undecided
 * group's addition, and whether a catalogue was left out.
 */
export function estimate({ plan, map, figures, rebuild = [], together = FIT.together }) {
  const left = pagesLeft(plan, map);
  const B = Math.max(1, left.built);
  const share = figures?.measured && figures.main ? Math.min(0.6, Math.max(0.1, figures.main / figures.agents)) : FIT.share;
  const whole = (chosen) => {
    const groups = left.groups.filter((group) => group.decision === 'all' || chosen.includes(group.id));
    const paths = [...left.oneOff, ...groups.flatMap((group) => group.left)];
    const R = paths.length;
    const U = groups.reduce((total, group) => total + group.unsaved, 0);
    const spent = cost({ R, U, K: newKinds(paths, left.builtPaths), B }, figures, together);
    const agents = sum(spent.tokens);
    const total = agents * (1 + share);
    const time = sum(spent.minutes);
    return { pages: R, write: spent.n, kinds: spent.K, capture: U, tokens: spent.tokens, agents, total, low: total * FIT.low, high: total * FIT.high, minutes: spent.minutes, time, timeLow: time * FIT.low, timeHigh: time * FIT.high };
  };
  const base = whole(rebuild);
  const options = left.groups.filter((group) => group.decision === 'sample' && !rebuild.includes(group.id));
  return {
    measured: Boolean(figures?.measured),
    share,
    built: left.built,
    stubs: left.stubs,
    base,
    groups: options.map((group) => {
      const more = whole([...rebuild, group.id]);
      return { id: group.id, pattern: group.pattern, pages: group.pages, saved: group.saved, tokens: more.total - base.total, minutes: more.time - base.time };
    }),
    catalogue: left.groups.some((group) => group.decision === 'feed'),
  };
}

// -- the words -------------------------------------------------------------------------------------------------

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
/** A range of times, in the unit its longer end needs. */
export function durations(low, high) {
  return high < 90 ? `${fives(low)}–${fives(high)} minutes` : `${hours(low)}–${hours(high)} hours`;
}
const capturedOn = (map) => {
  const date = map?.captured ? new Date(map.captured) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
};

/** The offer to carry on, in the words a person reads. Once the full build is under way (`where` null), without the way in. */
export function offer(result, { figures, map, folder: where }) {
  const { base } = result;
  const capture = capturedOn(map);
  const used = Math.round(figures?.minutesTotal ?? 0);
  const took = used < 90 ? `${used} minutes` : `${Math.floor(used / 60)} hours ${used % 60} minutes`;
  const from = result.measured ? `From what this preview used (${Math.round(figures.agents + (figures.main ?? 0))}M tokens, ${took})` : 'From typical runs';
  const lines = [`**Next: the full site.** This preview built ${result.built} of the site's ${result.built + result.stubs} pages.`];
  if (!base.pages && !result.groups.length) {
    lines.push('Nothing is left to build: the preview is the whole site.');
    return lines.join(' ');
  }
  lines.push(
    `The full build carries on from it. It keeps the capture${capture ? ` (from ${capture})` : ''}, the plan, the design, the built pages and their fact check, and builds the ${base.pages} pages left.`,
    `${from}, it should take about ${millions(base.low).replace(/M$/, '')}–${millions(base.high)} tokens and ${durations(base.timeLow, base.timeHigh)}. Most of those tokens are cached re-reads.`,
  );
  const paragraphs = [lines.join(' ')];
  for (const group of result.groups) {
    paragraphs.push(`Rebuilding the "${group.id}" group (${group.pattern}) as well (${group.pages} pages, ${group.saved} saved so far) adds about ${millions(group.tokens)} tokens and ${duration(group.minutes)}.`);
  }
  if (result.catalogue) paragraphs.push("The shop's catalogue, built from its feed, is not estimated yet.");
  if (where) paragraphs.push(`To carry on, run \`/seo-website-redesign:redesign ${where}\`. A new session costs less, because everything it needs is in the folder.`);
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
      preview: { built: result.built, stubs: result.stubs, ...(figures?.measured ? { tokens: round(figures.agents + (figures.main ?? 0)), minutes: Math.round(figures.minutesTotal) } : {}) },
      base: {
        pages: result.base.pages, write: result.base.write, kinds: result.base.kinds, capture: result.base.capture,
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
