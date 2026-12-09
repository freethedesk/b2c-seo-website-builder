// The look check's dead-space warning, measured in headless Chrome on a page of cases, at the desktop and tablet widths.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { promisify } from 'node:util';

import { DEAD_SPACE, deadSpace } from './dead-space.mjs';

const run = promisify(execFile);
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const skip = !existsSync(CHROME) && `no Chrome at ${CHROME} (set CHROME)`;
const WIDTHS = [1440, 1024];

/** Text that is the same height at any width: one short line each. */
const lines = (n) => Array.from({ length: n }, (_, i) => `Line ${i + 1}`).join('<br>');
const photo = (height, style = '') =>
  `<img alt="" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='3'/%3E" style="display:block;width:100%;height:${height};${style}">`;
const field = (label) => `<label style="display:block">${label}<input style="display:block;width:100%;height:36px;box-sizing:border-box"></label>`;

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Dead space</title><style>
body { margin: 0; font: 16px/24px Arial, sans-serif; }
main, footer { max-width: 1200px; margin: 0 auto; padding: 0 24px; }
p, ul, h2 { margin: 0 0 24px; }
.row { display: grid; grid-template-columns: 1fr 1fr; gap: 48px; margin-bottom: 96px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
</style></head><body><main>
<section id="story"><h2>Our story</h2><div class="row">
  <div>${photo('200px')}<span class="sr-only">Words a screen reader hears that take up no room on the page</span></div>
  <div><p>${lines(40)}</p></div>
</div></section>
<section id="filled"><h2>A photo filling its column</h2><div class="row">
  <div>${photo('100%', 'object-fit:cover')}</div><div><p>${lines(40)}</p></div>
</div></section>
<section id="sticky"><h2>A sticky column</h2><div class="row">
  <aside style="position:sticky;top:0"><p>Call us today</p>${photo('120px')}</aside><div><p>${lines(40)}</p></div>
</div></section>
<section id="contact"><h2>A form beside the contact details</h2><div class="row" style="align-items:start">
  <form>${['Name', 'Phone', 'Email', 'Suburb', 'Street', 'Job', 'When', 'Budget'].map(field).join('')}<button style="margin-top:12px;height:40px">Send</button></form>
  <ul><li>08 9000 0000</li><li>hello@example.com</li><li>Monday to Friday</li></ul>
</div></section>
<section id="cards"><h2>Cards of different lengths</h2><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:24px">
  ${[2, 6, 3].map((n) => `<div style="border:1px solid #ccc;padding:16px"><p>${lines(n)}</p></div>`).join('')}
</div></section>
<section id="steps"><h2>A numbered step</h2><div style="display:flex;gap:16px">
  <span style="flex:none;width:40px;height:40px;background:#036;color:#fff">1</span><p>${lines(24)}</p>
</div></section>
<section id="questions"><div class="row">
  <div><p>COMMON QUESTIONS</p><h2>Fencing questions</h2></div><div><p>${lines(30)}</p></div>
</div></section>
<section id="centred"><h2>Words centred beside a tall photo</h2><div class="row" style="align-items:center">
  <div><p>${lines(4)}</p></div><div>${photo('1000px')}</div>
</div></section>
<footer><div class="row"><p>Acme Plumbing</p><ul>${Array.from({ length: 24 }, (_, i) => `<li><a href="/s${i}/">Service ${i}</a></li>`).join('')}</ul></div></footer></main>
<script>document.body.insertAdjacentHTML('beforeend', '<output id="result">' + encodeURIComponent(JSON.stringify((${deadSpace})(${JSON.stringify(DEAD_SPACE)}))) + '</output>');</script>
</body></html>`;

/** What deadSpace finds on the page at a width, by section id. */
async function measure(width) {
  const dir = mkdtempSync(join(tmpdir(), 'dead-space-'));
  try {
    writeFileSync(join(dir, 'page.html'), PAGE);
    const args = ['--headless=new', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${join(dir, 'profile')}`, `--window-size=${width},900`, '--dump-dom'];
    const { stdout } = await run(CHROME, [...args, `file://${join(dir, 'page.html')}`], { maxBuffer: 1 << 24, timeout: 60_000 });
    const found = JSON.parse(decodeURIComponent(stdout.match(/<output id="result">([^<]*)<\/output>/)[1]));
    return Object.fromEntries(found.map((f) => [f.section.id, f]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const at = {};
before(async () => {
  if (!skip) for (const width of WIDTHS) at[width] = await measure(width);
});

test('a small photo beside a long column of text is flagged, with its section, width and both heights', { skip }, () => {
  for (const width of WIDTHS) {
    const story = at[width].story;
    assert.ok(story, `nothing flagged at ${width}`);
    assert.equal(story.width, width);
    assert.equal(story.section.heading, 'Our story');
    assert.equal(story.short.what, 'a photo');
    // The photo alone: the screen-reader text beside it takes no room.
    assert.equal(story.short.height, 200);
    assert.ok(story.tall.height > 900 && story.tall.height < 1000, `tall column ${story.tall.height}px`);
    assert.equal(story.where, 'below');
    assert.ok(Math.abs(story.empty - (story.tall.height - 200)) < 10, `empty ${story.empty}px`);
  }
});

test('words centred beside a tall photo are flagged too', { skip }, () => {
  for (const width of WIDTHS) {
    const centred = at[width].centred;
    assert.ok(centred, `nothing flagged at ${width}`);
    assert.equal(centred.tall.height, 1000);
    assert.equal(centred.tall.what, 'a photo');
    assert.ok(centred.empty > 420 && centred.empty < 480, `empty ${centred.empty}px`);
  }
});

test('a photo filling its column, a sticky column, a side heading, a form, short columns, a narrow badge and the footer are left alone', { skip }, () => {
  for (const width of WIDTHS) assert.deepEqual(Object.keys(at[width]).sort(), ['centred', 'story'], `at ${width}`);
});
