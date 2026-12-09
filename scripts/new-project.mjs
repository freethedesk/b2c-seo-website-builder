#!/usr/bin/env node
/**
 * Starts a redesign: copies the template into a new folder, sets the example business aside, and installs.
 *
 *   node scripts/new-project.mjs <site address> [folder] [--no-install]
 *   node scripts/new-project.mjs --scratch <folder> [--no-install]
 *   node scripts/new-project.mjs --update <folder> [--no-install]
 *
 * `--scratch` starts a site for a business with no site to start from: its capture starts empty (no pages, no jobs),
 * and the business's own words and files are added to it as the run gathers them.
 *
 * `--update` brings a project's tools up to this plugin's: its scripts, docs, lint rules, component library
 * (src/components, src/lib, src/styles), references (replaced whole, so a file the plugin has retired goes) and
 * package.json scripts, and any file of the template's src/app it lacks. It never touches the content: the capture, the plan, src/content, the theme, the fonts, the custom
 * components and the built pages stay as they are. A preview made by an older plugin is updated before it carries on.
 *
 * The folder defaults to the site's host (www.example.com becomes ./example-com). An existing folder is never
 * written into. The new project holds everything a run reads, so it does not depend on where the plugin is:
 *
 *   src/          the component library, with no content yet
 *   example/      the template's made-up business, as a worked example. Nothing in it is built
 *   references/   the catalogue of checks, the legal rules by region (legal/<region>.md, an index, and a file a
 *                 section in legal/<region>/) and the style rules
 *   docs/         how the library, the theme and the capture work
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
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
const version = JSON.parse(readFileSync(join(root, '.claude-plugin/plugin.json'), 'utf8')).version;

/** The run record's plugin version: the run log starts each run from it. */
function recordVersion(project) {
  const file = join(project, 'run.json');
  const record = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { runs: [] };
  writeFileSync(file, `${JSON.stringify({ ...record, plugin: version }, null, 1)}\n`);
}

function installIn(target) {
  console.log('new-project: installing (a minute or two)');
  const done = spawnSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: target, stdio: 'inherit', shell: process.platform === 'win32' });
  if (done.status !== 0) fail(`npm install failed in ${target}. Fix it there, then carry on.`);
}

if (args.includes('--update')) {
  const folder = args[args.indexOf('--update') + 1];
  const target = folder && !folder.startsWith('--') ? resolve(folder) : null;
  if (!target || !existsSync(join(target, 'package.json')) || !existsSync(join(target, 'src'))) fail(`--update needs a project folder (one with package.json and src/): ${folder ?? '(none given)'}`);
  if (`${target}${sep}`.startsWith(`${root}${sep}`)) fail(`${target} is inside the plugin's own folder`);
  const LIBRARY = ['scripts', 'docs', 'lint', 'src/components', 'src/lib', 'src/styles'];
  for (const part of LIBRARY) cpSync(join(template, part), join(target, part), { recursive: true, force: true });
  rmSync(join(target, 'references'), { recursive: true, force: true });
  cpSync(join(root, 'references'), join(target, 'references'), { recursive: true });
  // A route the library needs that the project has not got yet. The project's own files are left as they are.
  const added = [];
  cpSync(join(template, 'src/app'), join(target, 'src/app'), {
    recursive: true,
    force: false,
    filter: (source) => {
      const there = join(target, 'src/app', relative(join(template, 'src/app'), source));
      if (!existsSync(there) && !statSync(source).isDirectory()) added.push(relative(target, there));
      return true;
    },
  });
  const packageFile = join(target, 'package.json');
  const own = JSON.parse(readFileSync(packageFile, 'utf8'));
  const theirs = JSON.parse(readFileSync(join(template, 'package.json'), 'utf8'));
  let changed = false;
  for (const key of ['dependencies', 'devDependencies']) {
    for (const [name, wanted] of Object.entries(theirs[key] ?? {})) {
      if (own[key]?.[name] === wanted) continue;
      own[key] = { ...own[key], [name]: wanted };
      changed = true;
    }
  }
  own.scripts = { ...own.scripts, ...theirs.scripts };
  writeFileSync(packageFile, `${JSON.stringify(own, null, 2)}\n`);
  recordVersion(target);
  console.log(`new-project: ${target} updated to the plugin's ${version}: ${[...LIBRARY, 'references', 'package.json scripts'].join(', ')}${added.length ? `; added ${added.join(', ')}` : ''}. Its content is as it was.`);
  if (changed && install) installIn(target);
  else if (changed) console.log('new-project: its dependencies changed: run npm install there');
  // Content written for an older library can use what the library has since changed.
  if (existsSync(join(target, 'node_modules/typescript'))) {
    const typed = spawnSync('npx', ['tsc', '--noEmit', '-p', '.'], { cwd: target, encoding: 'utf8', shell: process.platform === 'win32' });
    if (typed.status !== 0) {
      const errors = `${typed.stdout ?? ''}${typed.stderr ?? ''}`.trim().split('\n');
      console.log(`new-project: the project no longer type-checks against the updated library. Fix these in its content or its own components before carrying on:\n${errors.slice(0, 20).join('\n')}${errors.length > 20 ? `\n(${errors.length - 20} more lines: npx tsc --noEmit)` : ''}`);
    }
  }
  process.exit(0);
}

// A new site, with no site to start from: the folder is named, and the capture starts empty.
const scratch = args.includes('--scratch');
const [address, folder] = scratch ? [null, args[args.indexOf('--scratch') + 1]] : args.filter((arg) => !arg.startsWith('--'));
if (scratch && (!folder || folder.startsWith('--'))) fail('give the new site a folder: node scripts/new-project.mjs --scratch <folder>');
if (!scratch && !address) fail('give the address of the site to redesign: node scripts/new-project.mjs https://example.com [folder]');
let site;
if (!scratch) {
  try {
    site = new URL(/^https?:\/\//i.test(address) ? address : `https://${address}`);
  } catch {
    fail(`"${address}" is not a web address`);
  }
  if (!site.hostname.includes('.')) fail(`"${address}" is not a web address`);
}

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

recordVersion(target);

if (scratch) {
  // An empty capture, so every tool that reads one works. Capturing an old site of the business's replaces it.
  const capture = join(target, 'capture');
  mkdirSync(join(capture, 'pages'), { recursive: true });
  mkdirSync(join(capture, 'images'), { recursive: true });
  const captured = new Date().toISOString().slice(0, 10);
  const files = {
    'site-map.json': { site: null, captured, scratch: true, groups: [], documents: {}, otherDocuments: [], pages: [] },
    'index.json': { captured, site: null, pages: {} },
    'images.json': {},
    'inventory.json': { pages: [], forms: [], booking: [], downloads: [], logins: [], maps: [], socials: [], addons: [], contact: { phones: [], emails: [], addresses: [] }, named_services: [] },
  };
  for (const [name, body] of Object.entries(files)) writeFileSync(join(capture, name), `${JSON.stringify(body, null, 1)}\n`);
}

console.log(`new-project: ${target}`);
if (install) installIn(target);
console.log(`new-project: ready. Next, in ${target}:\n  ${scratch ? 'npm run own-files -- <folder of the logo and photos>' : `npm run capture -- map ${site.origin}`}`);
