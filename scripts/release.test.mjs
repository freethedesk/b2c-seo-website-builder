import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { entryNotes, moveUnreleased, nextVersion, pinMarketplace, repoFromRemote } from './release.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHANGELOG = `# Changelog

## [Unreleased]

Fixes release: the photos step stops at the cap.

### Fixed

- The cap.

## [0.4.0] - 2026-12-12

Feature release: two commands.
`;

test('the bump follows semver, and an explicit version must be higher', () => {
  assert.equal(nextVersion('0.4.0', 'patch'), '0.4.1');
  assert.equal(nextVersion('0.4.1', 'minor'), '0.5.0');
  assert.equal(nextVersion('0.4.1', 'major'), '1.0.0');
  assert.equal(nextVersion('0.4.1', '0.6.0'), '0.6.0');
  assert.throws(() => nextVersion('0.4.1', '0.4.1'), /not above/);
  assert.throws(() => nextVersion('0.4.1', 'v0.5.0'), /not patch/);
});

test('[Unreleased] moves into the new version under its date, and an empty one is left above', () => {
  const moved = moveUnreleased(CHANGELOG, '0.4.1', '2026-12-20');
  assert.match(moved, /## \[Unreleased\]\n\n## \[0\.4\.1\] - 2026-12-20\n\nFixes release: the photos step stops at the cap\.\n\n### Fixed\n\n- The cap\.\n\n## \[0\.4\.0\]/);
  assert.equal(entryNotes(moved, '0.4.1'), 'Fixes release: the photos step stops at the cap.\n\n### Fixed\n\n- The cap.\n');
  assert.equal(entryNotes(moved, '0.4.0'), 'Feature release: two commands.\n');
});

test('nothing is released without an entry that opens with its kind line', () => {
  assert.throws(() => moveUnreleased(CHANGELOG.replace(/Fixes release: .*\n\n/, ''), '0.4.1', '2026-12-20'), /kind line/);
  assert.throws(() => moveUnreleased('## [Unreleased]\n\n## [0.4.0] - 2026-12-12\n', '0.4.1', '2026-12-20'), /empty/);
  assert.throws(() => moveUnreleased(CHANGELOG, '0.4.0', '2026-12-20'), /already/);
});

test('the marketplace entry points at the tag on GitHub over HTTPS, with no version of its own', () => {
  const pinned = pinMarketplace({ plugins: [{ name: 'p', source: './', version: '0.3.0', description: 'd' }] }, 'p', 'o/r', 'v0.4.0');
  assert.deepEqual(pinned.plugins[0], { name: 'p', source: { source: 'url', url: 'https://github.com/o/r.git', ref: 'v0.4.0' }, description: 'd' });
  const url = { name: 'p', source: { source: 'url', url: 'https://github.com/a/b.git', ref: 'v0.4.0' } };
  assert.deepEqual(pinMarketplace({ plugins: [url] }, 'p', 'o/r', 'v0.4.1').plugins[0].source, { source: 'url', url: 'https://github.com/a/b.git', ref: 'v0.4.1' });
  const github = { name: 'p', source: { source: 'github', repo: 'a/b', ref: 'v0.4.0' } };
  assert.deepEqual(pinMarketplace({ plugins: [github] }, 'p', 'o/r', 'v0.4.1').plugins[0].source, { source: 'url', url: 'https://github.com/a/b.git', ref: 'v0.4.1' });
  assert.equal(repoFromRemote('https://github.com/o/r.git\n'), 'o/r');
  assert.equal(repoFromRemote('git@github.com:o/r.git'), 'o/r');
});

test('this repo: the marketplace entry is pinned to the tag of plugin.json version over HTTPS, and only plugin.json has a version', () => {
  const plugin = JSON.parse(readFileSync(join(root, '.claude-plugin/plugin.json'), 'utf8'));
  const entry = JSON.parse(readFileSync(join(root, '.claude-plugin/marketplace.json'), 'utf8')).plugins.find((p) => p.name === plugin.name);
  assert.deepEqual(entry.source, { source: 'url', url: 'https://github.com/freethedesk/b2c-seo-website-builder.git', ref: `v${plugin.version}` });
  assert.equal(entry.version, undefined);
  assert.doesNotMatch(entry.description, /\bv?\d+\.\d+\.\d+\b/, 'no version history in the marketplace description');
  assert.match(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'), new RegExp(`^## \\[${plugin.version.replaceAll('.', '\\.')}\\] - \\d{4}-\\d{2}-\\d{2}$`, 'm'));
});

test('a release commits the bump, the changelog, the pin and the badge, and tags the commit', () => {
  const dir = mkdtempSync(join(tmpdir(), 'release-'));
  try {
    mkdirSync(join(dir, 'scripts'));
    mkdirSync(join(dir, '.claude-plugin'));
    copyFileSync(join(root, 'scripts/release.mjs'), join(dir, 'scripts/release.mjs'));
    writeFileSync(join(dir, '.claude-plugin/plugin.json'), '{\n  "name": "p",\n  "version": "0.4.0",\n  "keywords": ["a", "b"]\n}\n');
    writeFileSync(join(dir, '.claude-plugin/marketplace.json'), `${JSON.stringify({ name: 'm', plugins: [{ name: 'p', source: './' }] }, null, 2)}\n`);
    writeFileSync(join(dir, 'CHANGELOG.md'), CHANGELOG);
    writeFileSync(join(dir, 'README.md'), '[![Version 0.4.0](https://img.shields.io/badge/version-0.4.0-3b5b7a?style=flat)](x)\n');
    const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
    const git = (...args) => spawnSync('git', args, { cwd: dir, env, encoding: 'utf8' }).stdout.trim();
    git('init', '-q', '-b', 'main');
    git('config', 'commit.gpgsign', 'false');
    git('config', 'tag.gpgsign', 'false');
    git('remote', 'add', 'origin', 'https://github.com/o/r.git');
    git('add', '.');
    git('commit', '-q', '-m', 'start');
    const run = (...args) => spawnSync(process.execPath, ['scripts/release.mjs', ...args], { cwd: dir, env, encoding: 'utf8' });

    assert.match(run('patch', '--no-validate').stderr, /summary/);
    writeFileSync(join(dir, 'stray.txt'), 'x');
    assert.match(run('patch', 'the cap', '--no-validate').stderr, /every change/);
    rmSync(join(dir, 'stray.txt'));

    const done = run('patch', 'the photos step stops at the cap', '--no-validate');
    assert.equal(done.status, 0, done.stderr);
    assert.equal(git('log', '-1', '--format=%s'), 'Release v0.4.1');
    assert.equal(git('rev-parse', 'v0.4.1^{commit}'), git('rev-parse', 'HEAD'));
    assert.equal(git('tag', '-l', '--format=%(contents:subject)', 'v0.4.1'), 'v0.4.1: the photos step stops at the cap');
    assert.equal(git('status', '--porcelain'), '');
    assert.equal(readFileSync(join(dir, '.claude-plugin/plugin.json'), 'utf8'), '{\n  "name": "p",\n  "version": "0.4.1",\n  "keywords": ["a", "b"]\n}\n');
    assert.deepEqual(JSON.parse(readFileSync(join(dir, '.claude-plugin/marketplace.json'), 'utf8')).plugins[0].source, { source: 'url', url: 'https://github.com/o/r.git', ref: 'v0.4.1' });
    assert.match(readFileSync(join(dir, 'README.md'), 'utf8'), /Version 0\.4\.1\]\(https:\/\/img\.shields\.io\/badge\/version-0\.4\.1-/);
    assert.match(readFileSync(join(dir, 'CHANGELOG.md'), 'utf8'), /## \[Unreleased\]\n\n## \[0\.4\.1\] - \d{4}-\d{2}-\d{2}\n\nFixes release/);
    assert.equal(run('notes').stdout, 'Fixes release: the photos step stops at the cap.\n\n### Fixed\n\n- The cap.\n');
    assert.match(run('0.4.1', 'again', '--no-validate').stderr, /not above/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
