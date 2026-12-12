import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createJiti } from 'jiti';
import { z } from 'zod';

const src = fileURLToPath(new URL('../src', import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { '@': src } });
const { rawHtmlIn, rawHtmlInData } = await jiti.import(`${src}/lib/raw-html.ts`);
const { isMapEmbed } = await jiti.import(`${src}/lib/business.ts`);

const work = mkdtempSync(join(tmpdir(), 'raw-html-'));
after(() => rmSync(work, { recursive: true, force: true }));

test("a section heading's id line is the one tag kept", () => {
  assert.deepEqual(rawHtmlIn('Intro.\n\n<h2 id="costs">What it costs</h2>\n\nText.\n\n<h3 id="gas_fitting">Gas</h3>\n'), []);
});

test('every other tag is found, with its line; code is text', () => {
  const body = [
    'Call us on <a href="tel:0400000000">0400 000 000</a>.', // 1
    '',
    '<script>document.write("x")</script>', // 3
    '',
    'Plain text with `<b>code</b>` in it.', // 5
    '',
    '<div style="display:none"><a href="https://spam.example/">cheap</a></div>', // 7
    '',
    '<h2 id="ok"><a href="/x/">A link inside</a></h2>', // 9
    '',
    '<h3>No id</h3>', // 11
    '',
    'A line<br>break and <!-- a note -->.', // 13
    '',
    '```',
    '<iframe src="https://x.example/"></iframe>',
    '```',
  ].join('\n');
  const found = rawHtmlIn(body, 4);
  assert.deepEqual(
    found.map((f) => f.line),
    [5, 5, 7, 11, 13, 15, 17, 17],
  );
  assert.ok(found.some((f) => f.html.startsWith('<script>')));
  assert.ok(found.every((f) => !f.html.includes('iframe') && !f.html.includes('<b>')));
});

test('frontmatter text holding a tag is found too, with its line in the file', () => {
  const raw = '---\ntitle: About\npeople:\n  - name: Sam\n    bio: "Sam <script>x()</script> fixes taps"\n---\nBody.\n';
  assert.deepEqual(rawHtmlInData({ title: 'About', people: [{ name: 'Sam', bio: 'Sam <script>x()</script> fixes taps' }] }, raw), [{ line: 5, html: '<script>' }]);
  assert.deepEqual(rawHtmlInData({ lead: 'Under 5 minutes, < 10 km away, 3 > 2' }, ''), []);
});

test('the content loader refuses raw HTML, naming each file and line', async () => {
  const project = join(work, 'site');
  mkdirSync(join(project, 'src', 'content', 'pages'), { recursive: true });
  writeFileSync(join(project, 'src', 'content', 'pages', 'about.md'), '---\ntitle: About\n---\n\nWho we are.\n\n<img src=x onerror="alert(1)">\n');
  writeFileSync(join(project, 'src', 'content', 'pages', 'home.md'), '---\ntitle: Home\n---\n\n<h2 id="welcome">Welcome</h2>\n');
  const cwd = process.cwd();
  process.chdir(project);
  try {
    const { loadCollection } = await createJiti(import.meta.url, { alias: { '@': src }, moduleCache: false }).import(`${src}/lib/content.ts`);
    assert.throws(() => loadCollection('', 'pages', z.object({ title: z.string() })), (error) => {
      assert.match(error.message, /Raw HTML in page text \(1\)/);
      assert.match(error.message, /src\/content\/pages\/about\.md:7: <img src=x onerror="alert\(1\)">/);
      assert.doesNotMatch(error.message, /home\.md/);
      return true;
    });
  } finally {
    process.chdir(cwd);
  }
});

test('a map is a Google Maps embed address, nothing else', () => {
  for (const url of [
    'https://www.google.com/maps/embed?pb=!1m18!1m12',
    'https://maps.google.com/maps?q=Perth%20WA&t=m&z=13&output=embed',
    'https://www.google.com/maps?q=Perth&output=embed',
    'https://www.google.com/maps/d/embed?mid=abc',
    'https://www.google.com.au/maps/embed?pb=1',
  ]) {
    assert.ok(isMapEmbed(url), url);
  }
  for (const url of [
    'http://www.google.com/maps/embed?pb=1',
    'https://www.google.com/maps?q=Perth',
    'https://www.google.com/search?q=x&output=embed',
    'https://evil.example/maps/embed?pb=1',
    'https://google.com.evil.example/maps/embed?pb=1',
    'https://user@www.google.com/maps/embed?pb=1',
    'javascript:alert(1)',
    'not a url',
  ]) {
    assert.ok(!isMapEmbed(url), url);
  }
});
