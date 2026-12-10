#!/usr/bin/env node
/** Refuses a half-set live site before the build (prebuild). The rules are in src/lib/live.ts. */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createJiti } from 'jiti';

import { STATIC_LIMIT, readRedirects, redirectLines } from './cloudflare-redirects.mjs';

export function problemsOf(site, live, redirects = []) {
  const problems = live.liveProblems(site);
  if (live.isLive(site.business)) {
    const { over } = redirectLines(redirects);
    if (over) problems.push(`src/content/redirects.json: ${over} old address${over === 1 ? '' : 'es'} over Cloudflare's ${STATIC_LIMIT} redirects. Fold them into fewer in the plan.`);
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--help')) {
    console.log("usage: node scripts/live-check.mjs   with live.mode 'live', fails a site not ready to go live; a preview passes");
    process.exit(0);
  }
  const project = resolve(fileURLToPath(new URL('..', import.meta.url)));
  process.chdir(project);
  const src = resolve(project, 'src');
  const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
  const { site } = await jiti.import(`${src}/content/data.ts`);
  const live = await jiti.import(`${src}/lib/live.ts`);
  const problems = problemsOf(site, live, readRedirects(resolve(project, 'src/content/redirects.json')));
  if (problems.length) {
    console.error(`live-check: the site cannot go live:\n${problems.map((line) => `- ${line}`).join('\n')}\nSet them, or set live.mode back to 'preview'.`);
    process.exit(1);
  }
  console.log(live.isLive(site.business) ? `live-check: live, at ${site.business.url}` : 'live-check: a preview (noindex, robots.txt blocks all)');
}
