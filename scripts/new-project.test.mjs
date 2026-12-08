import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const script = join(dirname(fileURLToPath(import.meta.url)), 'new-project.mjs');
const work = mkdtempSync(join(tmpdir(), 'new-project-'));
after(() => rmSync(work, { recursive: true, force: true }));

test('a new project has the library, the references and the example set aside', async () => {
  const { stdout } = await run('node', [script, 'www.example.com', '--no-install'], { cwd: work });
  const project = join(work, 'example-com');
  assert.match(stdout, /npm run capture -- map https:\/\/www\.example\.com/);

  assert.equal(JSON.parse(readFileSync(join(project, 'package.json'), 'utf8')).name, 'example-com');
  for (const kept of ['src/components/site/SitePages.tsx', 'scripts/capture.mjs', 'scripts/capture/read.mjs', 'scripts/check-plan.mjs', 'docs/components.md', 'public/robots.txt', 'references/catalogue.json', 'references/industries.md', 'references/style.md']) {
    assert.ok(existsSync(join(project, kept)), kept);
  }
  // None of the example business is left where the site is built from.
  assert.deepEqual(readdirSync(join(project, 'src/content')).sort(), ['pages', 'services']);
  assert.deepEqual(readdirSync(join(project, 'src/content/pages')), []);
  assert.deepEqual(readdirSync(join(project, 'public')).sort(), ['images', 'robots.txt']);
  assert.deepEqual(readdirSync(join(project, 'public/images')), []);
  for (const example of ['content/business.ts', 'content/pages/home.md', 'public/images/logo.png', 'theme.css', 'layout.tsx', 'README.md']) {
    assert.ok(existsSync(join(project, 'example', example)), example);
  }
  for (const never of ['node_modules', 'out', '.next', 'capture']) assert.ok(!existsSync(join(project, never)), never);
});

test('an existing project is never written into, and a bad address is refused', async () => {
  await assert.rejects(run('node', [script, 'www.example.com', '--no-install'], { cwd: work }), /already exists and is not empty/);
  await assert.rejects(run('node', [script, 'not a site', '--no-install'], { cwd: work }), /is not a web address/);
  await assert.rejects(run('node', [script], { cwd: work }), /give the address/);
});
