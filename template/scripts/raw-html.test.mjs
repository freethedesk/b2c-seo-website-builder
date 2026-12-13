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

test('ordinary formatting passes: each kind the old projects held, and more', () => {
  const body = [
    'Intro.',
    '',
    '<h2 id="costs">What it costs</h2>',
    '',
    '<h3>No id</h3>',
    '',
    '<h2 id="ibanez"><a href="/collections/ibanez">Ibanez</a></h2>',
    '',
    'Line one<br>',
    'Line two<br/> and <strong>bold</strong>, <b>b</b>, <em>em</em>, <i>i</i>, <u>u</u>, H<sub>2</sub>O, m<sup>2</sup>.',
    '',
    'Call <a href="tel:+61800000000">0800 000 000</a> or <a href="mailto:info@saltbush.example">email</a> or <a href="sms:+61400000000">text</a>.',
    '',
    'See <a rel="nofollow sponsored noopener" target="_blank" href="https://www.saltbush.example/">our partner</a>, <a href="#top">top</a>, <a href="//cdn.example/x">x</a>.',
    '',
    '<img src="/images/logo-paint.webp" alt="A paint brand\'s logo" width="120">',
    '',
    '<table> <caption>Prices</caption><thead><tr><th>Job</th><th>Price</th></tr></thead><tbody><tr><td>Rekey</td><td>$80</td></tr></tbody></table>',
    '',
    '<div class="note"><p>A <span style="color: #c00; font-weight: 700">red</span> note.</p><ul><li>one</li></ul><ol><li>two</li></ol></div>',
    '',
    '<blockquote>Quoted</blockquote>',
    '',
    '<hr>',
    '',
    'A note <!-- a comment, never shown or run --> in text.',
    '',
    '<p style="opacity: 0.8; margin-left: -10px; line-height: 0">Faded a little.</p>',
  ].join('\n');
  assert.deepEqual(rawHtmlIn(body), []);
});

test('each dangerous kind is refused, with its line; code is text', () => {
  const cases = [
    ['<script>document.write("x")</script>', 'a script'],
    ['<script src="https://evil.example/x.js"></script>', 'a script'],
    ['<noscript><a href="https://spam.example/">cheap</a></noscript>', 'hidden content'],
    ['<style>a { display: none }</style>', 'a style sheet'],
    ['<iframe src="https://www.youtube.com/embed/x"></iframe>', 'a frame showing another site'],
    ['<frame src="https://x.example/">', 'a frame showing another site'],
    ['<object data="https://x.example/x.swf"></object>', 'an embedded object'],
    ['<embed src="https://x.example/x.swf">', 'an embedded object'],
    ['<svg><script>x()</script></svg>', 'an inline SVG, which can hold a script'],
    ['<img src=x onerror="alert(1)">', 'code that runs on the page'],
    ['<a href="/x/" onclick="go()">x</a>', 'code that runs on the page'],
    ['<a href="javascript:alert(1)">x</a>', 'code that runs on the page'],
    ['<a href="&#106;avascript:alert(1)">x</a>', 'code that runs on the page'],
    ['<a href=" java\tscript:alert(1)">x</a>', 'code that runs on the page'],
    ['<a href="vbscript:x">x</a>', 'code that runs on the page'],
    ['<a href="data:text/html;base64,PHNjcmlwdD4=">x</a>', 'a data: address'],
    ['<img src="data:image/svg+xml,x">', 'a data: address'],
    ['<div hidden><a href="https://spam.example/">cheap</a></div>', 'hidden content'],
    ['<div style="display:none"><a href="https://spam.example/">cheap</a></div>', 'hidden content'],
    ['<span style="visibility: hidden">x</span>', 'hidden content'],
    ['<span style="font-size:0">x</span>', 'hidden content'],
    ['<span style="opacity:0">x</span>', 'hidden content'],
    ['<div style="position:absolute; left:-9999px">x</div>', 'hidden content'],
    ['<div style="text-indent: -5000px">x</div>', 'hidden content'],
    ['<div style="height:0;overflow:hidden">x</div>', 'hidden content'],
    ['<div style="width: expression(alert(1))">x</div>', 'a style that loads or runs something'],
    ['<div class="seo hidden">x</div>', 'hidden content'],
    ['<span aria-hidden="true"><a href="https://spam.example/">cheap</a></span>', 'hidden content'],
    ['<meta http-equiv="refresh" content="0;url=https://spam.example/">', 'a meta tag'],
    ['<link rel="stylesheet" href="https://x.example/x.css">', 'a link tag, which loads another file'],
    ['<base href="https://spam.example/">', 'a base tag, which redirects every link'],
    ['<form action="https://x.example/"><input name="card"></form>', 'a form'],
    ['<input type="text">', 'a form field'],
    ['<!--[if IE]><script src="x.js"></script><![endif]-->', 'a conditional comment, a way to hide a script'],
  ];
  const body = cases.flatMap(([html]) => [html, '']).join('\n');
  const found = rawHtmlIn(`${body}\n\`<script>code</script>\`\n\n\`\`\`\n<iframe src="https://x.example/"></iframe>\n\`\`\`\n`, 4);
  for (const [index, [html, why]] of cases.entries()) {
    const line = 5 + index * 2;
    assert.ok(found.some((f) => f.line === line && f.why === why), `${html}: ${why}, line ${line}; found ${JSON.stringify(found.filter((f) => f.line === line))}`);
  }
  assert.ok(found.every((f) => f.line < 5 + cases.length * 2), 'code is text');
});

test('a tag inside a block is found at its own line', () => {
  const found = rawHtmlIn('<div>\n<p>One</p>\n<p onclick="x()">Two</p>\n</div>\n', 3);
  assert.deepEqual(found, [{ line: 6, html: '<p onclick="x()">', why: 'code that runs on the page' }]);
});

test('frontmatter text holding a dangerous tag is found too, with its line in the file; formatting passes', () => {
  const raw = '---\ntitle: About\npeople:\n  - name: Sam\n    bio: "Sam <script>x()</script> fixes taps"\n---\nBody.\n';
  assert.deepEqual(rawHtmlInData({ title: 'About', people: [{ name: 'Sam', bio: 'Sam <script>x()</script> fixes taps' }] }, raw), [{ line: 5, html: '<script>', why: 'a script' }]);
  assert.deepEqual(rawHtmlInData({ lead: 'Under 5 minutes, < 10 km away, 3 > 2', note: 'Open <strong>every</strong> day<br>' }, ''), []);
});

test('the content loader refuses dangerous HTML, naming each file and line, and says to remove and record it', async () => {
  const project = join(work, 'site');
  mkdirSync(join(project, 'src', 'content', 'pages'), { recursive: true });
  writeFileSync(join(project, 'src', 'content', 'pages', 'about.md'), '---\ntitle: About\n---\n\nWho we are.\n\n<img src=x onerror="alert(1)">\n');
  writeFileSync(join(project, 'src', 'content', 'pages', 'home.md'), '---\ntitle: Home\n---\n\n<h2 id="welcome">Welcome</h2>\n\nCall <a href="tel:0800000000">us</a>.<br>\n');
  const cwd = process.cwd();
  process.chdir(project);
  try {
    const { loadCollection } = await createJiti(import.meta.url, { alias: { '@': src }, moduleCache: false }).import(`${src}/lib/content.ts`);
    assert.throws(() => loadCollection('', 'pages', z.object({ title: z.string() })), (error) => {
      assert.match(error.message, /Dangerous HTML in page text \(1\)/);
      assert.match(error.message, /hacked original site/);
      assert.match(error.message, /Remove it: never keep it or rewrite it into the page/);
      assert.match(error.message, /append a line to \.handoff\/site-findings\.md/);
      assert.match(error.message, /src\/content\/pages\/about\.md:7: <img src=x onerror="alert\(1\)"> \(code that runs on the page\)/);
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
