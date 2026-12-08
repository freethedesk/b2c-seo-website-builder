#!/usr/bin/env node
/**
 * Starts a redesign: copies the template into a new folder, sets the example business aside, and installs.
 *
 *   node scripts/new-project.mjs <site address> [folder] [--no-install]
 *
 * The folder defaults to the site's host (www.example.com becomes ./example-com). An existing folder is never
 * written into. The new project holds everything a run reads, so it does not depend on where the plugin is:
 *
 *   src/          the component library, with no content yet
 *   example/      the template's made-up business, as a worked example. Nothing in it is built
 *   references/   the catalogue of checks, the industry rules and the style rules
 *   docs/         how the library, the theme and the capture work
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const template = join(root, 'template');
/* Never copied from the template's top folder: installs, builds and anything a run of the template itself left behind. */
const SKIP = new Set(['node_modules', 'out', '.next', '.look', '.built', 'capture', 'example', 'references', 'plan.json', 'tsconfig.tsbuildinfo']);

const fail = (message) => {
  console.error(`new-project: ${message}`);
  process.exit(2);
};

const args = process.argv.slice(2);
const install = !args.includes('--no-install');
const [address, folder] = args.filter((arg) => !arg.startsWith('--'));
if (!address) fail('give the address of the site to redesign: node scripts/new-project.mjs https://example.com [folder]');
let site;
try {
  site = new URL(/^https?:\/\//i.test(address) ? address : `https://${address}`);
} catch {
  fail(`"${address}" is not a web address`);
}
if (!site.hostname.includes('.')) fail(`"${address}" is not a web address`);

const target = resolve(folder ?? site.hostname.replace(/^www\./, '').replaceAll('.', '-'));
if (existsSync(target) && readdirSync(target).length) fail(`${target} already exists and is not empty. Name another folder, or carry on in that one.`);
if (`${target}${sep}`.startsWith(`${root}${sep}`)) fail(`${target} is inside the plugin's own folder. Run this from the folder your projects live in.`);

cpSync(template, target, { recursive: true, filter: (source) => !SKIP.has(relative(template, source)) });
cpSync(join(root, 'references'), join(target, 'references'), { recursive: true });

// The example business steps aside, so none of it can end up in the new site.
const example = join(target, 'example');
mkdirSync(join(example, 'public'), { recursive: true });
renameSync(join(target, 'src/content'), join(example, 'content'));
for (const name of readdirSync(join(target, 'public'))) {
  if (name !== 'robots.txt') renameSync(join(target, 'public', name), join(example, 'public', name));
}
cpSync(join(target, 'src/app/theme.css'), join(example, 'theme.css'));
cpSync(join(target, 'src/app/layout.tsx'), join(example, 'layout.tsx'));
writeFileSync(
  join(example, 'README.md'),
  [
    '# The worked example',
    '',
    'A made-up plumber, written to the content contract in `docs/components.md`. Read it to see how a finished',
    "site's content, theme and fonts are written. Nothing in this folder is built or published, and none of its",
    'words, photos or colours belong in the new site.',
    '',
    '| Here | Is the example of |',
    '|---|---|',
    '| `content/` | `src/content/` |',
    '| `public/` | `public/` |',
    '| `theme.css` | `src/app/theme.css` |',
    '| `layout.tsx` | `src/app/layout.tsx` |',
    '',
    'Delete this folder when the site is finished.',
    '',
  ].join('\n'),
);
for (const empty of ['src/content/pages', 'src/content/services', 'public/images']) mkdirSync(join(target, empty), { recursive: true });

const packageFile = join(target, 'package.json');
const settings = JSON.parse(readFileSync(packageFile, 'utf8'));
settings.name = basename(target).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
writeFileSync(packageFile, `${JSON.stringify(settings, null, 2)}\n`);

console.log(`new-project: ${target}`);
if (install) {
  console.log('new-project: installing (a minute or two)');
  const done = spawnSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: target, stdio: 'inherit', shell: process.platform === 'win32' });
  if (done.status !== 0) fail(`npm install failed in ${target}. Fix it there, then carry on.`);
}
console.log(`new-project: ready. Next, in ${target}:\n  npm run capture -- map ${site.origin}`);
