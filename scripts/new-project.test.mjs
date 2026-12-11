import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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
  const lock = JSON.parse(readFileSync(join(project, 'package-lock.json'), 'utf8'));
  const templateLock = JSON.parse(readFileSync(join(dirname(script), '../template/package-lock.json'), 'utf8'));
  assert.deepEqual([lock.name, lock.packages[''].name], ['example-com', 'example-com'], 'the lockfile is named for the project');
  assert.deepEqual(lock.packages['node_modules/next'], templateLock.packages['node_modules/next'], "the lockfile is the template's");
  for (const kept of ['src/components/site/SitePages.tsx', 'scripts/capture.mjs', 'scripts/capture/read.mjs', 'scripts/check-plan.mjs', 'docs/components.md', 'worker/index.ts', 'wrangler.jsonc', 'src/app/robots.ts', 'src/app/sitemap.ts', 'references/catalogue.json', 'references/legal/au.md', 'references/style.md']) {
    assert.ok(existsSync(join(project, kept)), kept);
  }
  assert.deepEqual(readdirSync(join(project, 'src/content')).sort(), ['pages', 'services']);
  assert.deepEqual(readdirSync(join(project, 'src/content/pages')), []);
  assert.deepEqual(readdirSync(join(project, 'public')).sort(), ['images']);
  assert.deepEqual(readdirSync(join(project, 'public/images')), []);
  for (const example of ['content/business.ts', 'content/pages/home.md', 'public/images/logo.png', 'theme.css', 'layout.tsx', 'README.md']) {
    assert.ok(existsSync(join(project, 'example', example)), example);
  }
  for (const never of ['node_modules', 'out', '.next', 'capture']) assert.ok(!existsSync(join(project, never)), never);
  const version = JSON.parse(readFileSync(join(dirname(script), '../.claude-plugin/plugin.json'), 'utf8')).version;
  assert.deepEqual(JSON.parse(readFileSync(join(project, 'run.json'), 'utf8')), { runs: [], plugin: version });
});

test('an existing project is never written into, and a bad address is refused', async () => {
  await assert.rejects(run('node', [script, 'www.example.com', '--no-install'], { cwd: work }), /already exists and is not empty/);
  await assert.rejects(run('node', [script, 'not a site', '--no-install'], { cwd: work }), /is not a web address/);
  await assert.rejects(run('node', [script], { cwd: work }), /give the address/);
});

test('a new site with no site to start from gets its named folder and an empty capture', async () => {
  const { stdout } = await run('node', [script, '--scratch', 'harbour-plumbing', '--no-install'], { cwd: work });
  const project = join(work, 'harbour-plumbing');
  assert.match(stdout, /npm run own-files/);
  assert.equal(JSON.parse(readFileSync(join(project, 'package.json'), 'utf8')).name, 'harbour-plumbing');
  assert.deepEqual(readdirSync(join(project, 'capture')).sort(), ['images', 'images.json', 'index.json', 'inventory.json', 'pages', 'site-map.json']);
  const map = JSON.parse(readFileSync(join(project, 'capture/site-map.json'), 'utf8'));
  assert.deepEqual([map.site, map.pages, map.groups], [null, [], []]);
  assert.deepEqual(JSON.parse(readFileSync(join(project, 'capture/inventory.json'), 'utf8')).forms, []);
  assert.ok(existsSync(join(project, 'example/content/business.ts')));
  await assert.rejects(run('node', [script, '--scratch', '--no-install'], { cwd: work }), /give the new site a folder/);
});

test("an update brings a project's tools up to the plugin's and leaves its content alone", async () => {
  await run('node', [script, 'www.example.org', '--no-install'], { cwd: work });
  const project = join(work, 'example-org');
  const at = (file) => join(project, file);
  const template = (file) => readFileSync(join(dirname(script), '../template', file), 'utf8');
  writeFileSync(at('scripts/check-plan.mjs'), '// an older check');
  writeFileSync(at('src/components/site/SitePages.tsx'), '// an older library');
  writeFileSync(at('worker/enquiry.ts'), '// an older worker');
  writeFileSync(at('references/style.md'), 'older rules');
  writeFileSync(at('references/industries.md'), 'a file the plugin has retired');
  rmSync(at('src/app/not-found.tsx'));
  mkdirSync(at('capture'), { recursive: true });
  const content = {
    'src/content/business.ts': '// the business', 'src/content/pages/home.md': '---\ntitle: Home\n---\n', 'src/app/theme.css': '/* its theme */',
    'src/app/layout.tsx': '// its fonts', 'src/app/_components/Timetable.tsx': '// its own component', 'plan.json': '{"preview":true}', 'wrangler.jsonc': '{ "name": "its-own-worker" }', 'capture/site-map.json': '{}', 'photos.txt': 'a.webp | x',
  };
  for (const [file, body] of Object.entries(content)) {
    mkdirSync(dirname(at(file)), { recursive: true });
    writeFileSync(at(file), body);
  }
  const settings = JSON.parse(readFileSync(at('package.json'), 'utf8'));
  writeFileSync(at('package.json'), JSON.stringify({ ...settings, scripts: { ...settings.scripts, lint: 'an older lint', mine: 'its own' } }));
  writeFileSync(at('package-lock.json'), '{"name":"example-org","lockfileVersion":3,"packages":{"":{"name":"example-org"}}}');
  writeFileSync(at('run.json'), JSON.stringify({ plugin: '0.0.1', runs: [{ kind: 'preview', started: '2026-12-07T01:00:00.000Z', steps: [], finished: '2026-12-07T02:00:00.000Z' }] }));

  const { stdout } = await run('node', [script, '--update', project, '--no-install'], { cwd: work });
  assert.match(stdout, /updated .*added src\/app\/not-found\.tsx\. Its content is as it was\./);
  assert.match(stdout, /run npm ci --ignore-scripts there/);
  assert.equal(JSON.parse(readFileSync(at('package-lock.json'), 'utf8')).packages['node_modules/next']?.version, JSON.parse(readFileSync(join(dirname(script), '../template/package-lock.json'), 'utf8')).packages['node_modules/next'].version);
  for (const file of ['scripts/check-plan.mjs', 'src/components/site/SitePages.tsx', 'src/app/not-found.tsx', 'worker/enquiry.ts']) assert.equal(readFileSync(at(file), 'utf8'), template(file), file);
  assert.equal(readFileSync(at('references/style.md'), 'utf8'), readFileSync(join(dirname(script), '../references/style.md'), 'utf8'));
  assert.ok(existsSync(at('references/legal/au.md')) && !existsSync(at('references/industries.md')), 'the references are the plugin\'s, retired files gone');
  for (const [file, body] of Object.entries(content)) assert.equal(readFileSync(at(file), 'utf8'), body, file);
  const scripts = JSON.parse(readFileSync(at('package.json'), 'utf8')).scripts;
  assert.deepEqual([scripts.lint, scripts.mine, scripts.estimate], ['eslint src', 'its own', 'node scripts/estimate.mjs']);
  const record = JSON.parse(readFileSync(at('run.json'), 'utf8'));
  assert.deepEqual([record.plugin, record.runs.length], [JSON.parse(readFileSync(join(dirname(script), '../.claude-plugin/plugin.json'), 'utf8')).version, 1]);

  await assert.rejects(run('node', [script, '--update', join(work, 'nowhere'), '--no-install'], { cwd: work }), /needs a project folder/);
});

test("an older preview's own robots.txt and layout noindex give way to live mode on update", async () => {
  await run('node', [script, '--scratch', 'older-noindex', '--no-install'], { cwd: work });
  const at = (file) => join(work, 'older-noindex', file);
  writeFileSync(at('public/robots.txt'), 'User-agent: *\n# A preview of a redesign: not indexed until it replaces the live site on the business\'s own domain.\nDisallow: /\n');
  writeFileSync(at('src/app/layout.tsx'), "// its fonts\nexport const metadata: Metadata = { ...siteLayoutMetadata(site), robots: { index: false, follow: false } };\n");
  await run('node', [script, '--update', at(''), '--no-install'], { cwd: work });
  assert.ok(!existsSync(at('public/robots.txt')));
  assert.equal(readFileSync(at('src/app/layout.tsx'), 'utf8'), '// its fonts\nexport const metadata: Metadata = siteLayoutMetadata(site);\n');

  writeFileSync(at('public/robots.txt'), 'User-agent: *\nAllow: /\n');
  const { stdout } = await run('node', [script, '--update', at(''), '--no-install'], { cwd: work });
  assert.ok(existsSync(at('public/robots.txt')), "a robots.txt of the project's own is kept");
  assert.match(stdout, /public\/robots\.txt clashes/);
});
