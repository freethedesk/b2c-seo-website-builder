#!/usr/bin/env node
/**
 * Cuts a release: the mechanical steps of .claude/CLAUDE.md's Releases section. Run it only when the owner has asked for one.
 *
 *   node scripts/release.mjs <patch|minor|major|X.Y.Z> "<plain summary>" [--no-validate]
 *   node scripts/release.mjs notes [X.Y.Z]    prints a version's changelog entry, the GitHub Release's notes
 *
 * On a clean main, with the kind line written first under [Unreleased] in CHANGELOG.md, it moves [Unreleased] into
 * the new version with today's date, bumps plugin.json and the README's version badge, points the marketplace entry at
 * the new tag, runs `claude plugin validate .` on the result (--no-validate skips it, for the tests), then commits
 * "Release vX.Y.Z" and tags it vX.Y.Z, its message the Release's title "vX.Y.Z: <summary>". A failed validation
 * restores the files and commits nothing. It pushes nothing.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;
const KIND = /^[A-Z][a-z]+ release\b/;

export function nextVersion(current, bump) {
  const [, major, minor, patch] = current.match(VERSION)?.map(Number) ?? [];
  if (major === undefined) throw new Error(`plugin.json's version ${current} is not X.Y.Z`);
  if (bump === 'major') return `${major + 1}.0.0`;
  if (bump === 'minor') return `${major}.${minor + 1}.0`;
  if (bump === 'patch') return `${major}.${minor}.${patch + 1}`;
  const wanted = bump.match(VERSION)?.slice(1).map(Number);
  if (!wanted) throw new Error(`${bump} is not patch, minor, major or X.Y.Z`);
  const order = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  if (order(wanted, [major, minor, patch]) <= 0) throw new Error(`${bump} is not above ${current}`);
  return bump;
}

/** The changelog with [Unreleased] moved into the new version, and an empty [Unreleased] left above it. */
export function moveUnreleased(changelog, version, date) {
  const start = changelog.indexOf('## [Unreleased]');
  if (start < 0) throw new Error('CHANGELOG.md has no ## [Unreleased] section');
  if (changelog.includes(`## [${version}]`)) throw new Error(`CHANGELOG.md already has ${version}`);
  const bodyStart = changelog.indexOf('\n', start) + 1;
  const next = changelog.indexOf('\n## [', bodyStart);
  const bodyEnd = next < 0 ? changelog.length : next + 1;
  const body = changelog.slice(bodyStart, bodyEnd).trim();
  if (!body) throw new Error('[Unreleased] is empty: nothing to release');
  if (!KIND.test(body)) throw new Error('[Unreleased] must open with its kind line, such as "Fixes release: ..."');
  return `${changelog.slice(0, start)}## [Unreleased]\n\n## [${version}] - ${date}\n\n${body}\n\n${changelog.slice(bodyEnd)}`.replace(/\n+$/, '\n');
}

/** A version's entry, without its heading: the GitHub Release's notes. */
export function entryNotes(changelog, version) {
  const start = changelog.indexOf(`## [${version}]`);
  if (start < 0) throw new Error(`CHANGELOG.md has no ${version}`);
  const bodyStart = changelog.indexOf('\n', start) + 1;
  const next = changelog.indexOf('\n## [', bodyStart);
  return `${changelog.slice(bodyStart, next < 0 ? undefined : next).trim()}\n`;
}

/**
 * The marketplace with the plugin's entry fetched from GitHub at the tag, over HTTPS (a `url` source: the `github` one
 * clones over SSH, which fails where no GitHub SSH is set up); the version stays in plugin.json alone.
 */
export function pinMarketplace(marketplace, name, repo, tag) {
  const entry = marketplace.plugins.find((plugin) => plugin.name === name);
  if (!entry) throw new Error(`marketplace.json has no entry named ${name}`);
  const from = entry.source?.repo ?? repo;
  entry.source = { source: 'url', url: entry.source?.url ?? (from && `https://github.com/${from}.git`), ref: tag };
  delete entry.version;
  return marketplace;
}

export function repoFromRemote(url) {
  return url.trim().match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?\/?$/)?.[1];
}

function release(root, bump, summary, validate) {
  const git = (...args) => {
    const run = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
    if (run.status !== 0) throw new Error(`git ${args.join(' ')}: ${run.stderr.trim()}`);
    return run.stdout.trim();
  };
  if (!summary?.trim()) throw new Error('give the release a plain summary, for its title "vX.Y.Z: <summary>"');
  if (git('branch', '--show-current') !== 'main') throw new Error('release from main');
  if (git('status', '--porcelain')) throw new Error('commit or set aside every change first');

  const files = {
    plugin: join(root, '.claude-plugin/plugin.json'),
    marketplace: join(root, '.claude-plugin/marketplace.json'),
    changelog: join(root, 'CHANGELOG.md'),
    readme: join(root, 'README.md'),
  };
  const pluginText = readFileSync(files.plugin, 'utf8');
  const plugin = JSON.parse(pluginText);
  const version = nextVersion(plugin.version, bump);
  const tag = `v${version}`;
  if (git('tag', '--list', tag)) throw new Error(`${tag} exists: a published tag is never moved`);
  const date = new Date().toLocaleDateString('en-CA');

  const changelog = moveUnreleased(readFileSync(files.changelog, 'utf8'), version, date);
  const repo = repoFromRemote(git('remote', 'get-url', 'origin'));
  const marketplace = pinMarketplace(JSON.parse(readFileSync(files.marketplace, 'utf8')), plugin.name, repo, tag);
  if (!marketplace.plugins.find((entry) => entry.name === plugin.name).source.url) throw new Error('no GitHub repo for the marketplace entry');

  writeFileSync(files.changelog, changelog);
  writeFileSync(files.plugin, pluginText.replace(`"version": "${plugin.version}"`, `"version": "${version}"`));
  writeFileSync(files.marketplace, `${JSON.stringify(marketplace, null, 2)}\n`);
  const changed = ['CHANGELOG.md', '.claude-plugin/plugin.json', '.claude-plugin/marketplace.json'];
  if (existsSync(files.readme)) {
    const readme = readFileSync(files.readme, 'utf8');
    const badged = readme.replace(/Version \d+\.\d+\.\d+\]\(https:\/\/img\.shields\.io\/badge\/version-\d+\.\d+\.\d+-/, `Version ${version}](https://img.shields.io/badge/version-${version}-`);
    if (badged !== readme) {
      writeFileSync(files.readme, badged);
      changed.push('README.md');
    }
  }
  if (validate) {
    const check = spawnSync('claude', ['plugin', 'validate', '.'], { cwd: root, encoding: 'utf8' });
    if (check.status !== 0) {
      git('checkout', '--', ...changed);
      throw new Error(check.error ? `claude plugin validate could not run (${check.error.code}): nothing changed` : `claude plugin validate failed, nothing changed:\n${check.stdout}${check.stderr}`);
    }
  }
  git('add', '--', ...changed);
  git('commit', '-q', '-m', `Release ${tag}`);
  git('tag', '-a', tag, '-m', `${tag}: ${summary.trim()}`);
  return { tag, title: `${tag}: ${summary.trim()}` };
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const args = process.argv.slice(2);
  const [first, second] = args.filter((arg) => arg !== '--no-validate');
  if (!first || first === '--help') {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').match(/\/\*\*([\s\S]*?)\*\//)[1].replace(/^ \* ?/gm, '').trim());
    return;
  }
  if (first === 'notes') {
    const version = (second ?? JSON.parse(readFileSync(join(root, '.claude-plugin/plugin.json'), 'utf8')).version).replace(/^v/, '');
    process.stdout.write(entryNotes(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'), version));
    return;
  }
  const { tag, title } = release(root, first, second, !args.includes('--no-validate'));
  console.log(`Committed and tagged ${tag}. Next:
  git push origin main ${tag}
  node scripts/release.mjs notes | gh release create ${tag} --verify-tag --title "${title}" --notes-file -`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(`release: ${error.message}`);
    process.exit(2);
  }
}
