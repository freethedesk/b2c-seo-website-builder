#!/usr/bin/env node
/**
 * Prints the catalogue of checks, short enough to read whole: one line a check. The catalogue is
 * references/catalogue.json.
 *
 *   node scripts/checks.mjs                    the checks a site's plan, words and build decide
 *   node scripts/checks.mjs --where live       those that hold only once the site is on its own domain
 *   node scripts/checks.mjs --where outside    those about listings, reviews and reputation
 *   node scripts/checks.mjs --where all
 *   node scripts/checks.mjs <id> [<id> ...]    those checks in full, with why, measure and sources
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.argv.includes('--help')) {
  console.log('usage: node scripts/checks.mjs [--where site|live|outside|all] | <id> [<id> ...]   one line a check, or those checks in full');
  process.exit(0);
}
const here = dirname(fileURLToPath(import.meta.url));
// In a project the references sit beside src/; in the plugin's own repository, one folder up from the template.
const file = ['../references/catalogue.json', '../../references/catalogue.json'].map((path) => resolve(here, path)).find(existsSync);
if (!file) {
  console.error('checks: references/catalogue.json is missing');
  process.exit(2);
}
const { checks } = JSON.parse(readFileSync(file, 'utf8'));
const args = process.argv.slice(2);
const at = args.indexOf('--where');
const where = at === -1 ? 'site' : args[at + 1];
const ids = args.filter((arg, i) => !arg.startsWith('--') && (at === -1 || i !== at + 1));

if (ids.length) {
  const unknown = ids.filter((id) => !checks.some((check) => check.id === id));
  if (unknown.length) {
    console.error(`checks: no check called ${unknown.join(', ')}`);
    process.exit(2);
  }
  for (const check of checks.filter((entry) => ids.includes(entry.id))) {
    console.log(`${check.id} (${check.strength} evidence, ${check.where})\n  ${check.name}\n  Should: ${check.should}\n  Why: ${check.why}`);
    if (check.measure) console.log(`  Measure: ${check.measure}`);
    console.log(`  Sources:\n${check.sources.map((source) => `    ${source}`).join('\n')}\n`);
  }
} else {
  if (!['site', 'live', 'outside', 'all'].includes(where)) {
    console.error('checks: --where takes site, live, outside or all');
    process.exit(2);
  }
  const listed = checks.filter((check) => where === 'all' || check.where === where);
  const rank = { high: 0, medium: 1, low: 2 };
  console.log(`${listed.length} checks (${where}). Each line: id [strength of evidence] what a site that passes looks like.\n`);
  for (const check of listed.sort((a, b) => rank[a.strength] - rank[b.strength])) console.log(`${check.id} [${check.strength}] ${check.should}`);
}
