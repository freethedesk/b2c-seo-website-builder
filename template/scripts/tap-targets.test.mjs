// The look check's tap targets, measured in headless Chrome on a 390px page of cases.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { promisify } from 'node:util';

import { TAP_TARGETS, tapTargets } from './tap-targets.mjs';

const run = promisify(execFile);
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const skip = !existsSync(CHROME) && `no Chrome at ${CHROME} (set CHROME)`;

/** Each case is a section of its own, far enough below the last that no finger reaches across. Each one left alone
 * would be crowded if it counted. */
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Tap targets</title><style>
body { margin: 0; font: 16px/24px Arial, sans-serif; }
section { margin: 0 16px 120px; }
.icon { display: inline-block; width: 30px; height: 30px; padding: 0; border: 0; background: #036; vertical-align: top; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
ul { list-style: none; margin: 0; padding: 0; }
</style></head><body>
<a class="sr-only" href="#main">Skip to content</a>
<section id="crowded"><button class="icon" aria-label="Share"></button><button class="icon" aria-label="Save"></button></section>
<section id="spaced"><button class="icon" aria-label="Back"></button><span style="display:inline-block;width:80px"></span><button class="icon" aria-label="Next"></button></section>
<section id="big"><button style="width:120px;height:48px">Call</button><button style="width:120px;height:48px">Book</button></section>
<section id="sentence"><p style="line-height:18px">See <a href="/a/">this</a> now<br>or <a href="/b/">that</a> later.</p></section>
<section id="list"><ul style="line-height:20px"><li><a href="/c/">Gas fitting</a></li><li><a href="/d/">Hot water</a></li></ul></section>
<section id="same"><a href="https://example.com/e/" style="display:block;height:30px">Drains</a><a href="https://example.com/e/" style="display:block;height:20px">Read more</a></section>
<section id="hidden"><button class="icon" aria-label="Open"></button><button class="icon" aria-label="Close" style="visibility:hidden"></button></section>
<section id="carousel"><div style="display:flex;overflow:hidden;width:20px">
  <a href="/f/" style="flex:none;display:block;width:20px;height:30px">1</a><a href="/g/" style="flex:none;display:block;width:20px;height:30px">2</a>
</div></section>
<div style="position:fixed;left:0;right:0;top:0;height:30px"><a href="/h/" style="display:block;width:40px;height:30px">Top</a></div>
<script>document.body.insertAdjacentHTML('beforeend', '<output id="result">' + encodeURIComponent(JSON.stringify((${tapTargets})(${JSON.stringify(TAP_TARGETS)}))) + '</output>');</script>
</body></html>`;

let found = [];
before(async () => {
  if (skip) return;
  const dir = mkdtempSync(join(tmpdir(), 'tap-targets-'));
  try {
    writeFileSync(join(dir, 'page.html'), PAGE);
    const args = ['--headless=new', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${join(dir, 'profile')}`, '--window-size=390,844', '--dump-dom'];
    const { stdout } = await run(CHROME, [...args, `file://${join(dir, 'page.html')}`], { maxBuffer: 1 << 24, timeout: 60_000 });
    found = JSON.parse(decodeURIComponent(stdout.match(/<output id="result">([^<]*)<\/output>/)[1]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
const pair = (a, b) => found.find((f) => [f.text, f.near.text].sort().join('|') === [a, b].sort().join('|'));

test('two small buttons that touch are one crowded pair, with the size and place of the first', { skip }, () => {
  const share = pair('Share', 'Save');
  assert.ok(share, JSON.stringify(found));
  assert.equal(share.width, 30);
  assert.equal(share.height, 30);
  assert.match(share.selector, /section#crowded > button/);
  assert.ok(share.overlap >= TAP_TARGETS.overlap);
});

test('a list of short links with no space between them is crowded', { skip }, () => {
  assert.ok(pair('Gas fitting', 'Hot water'), JSON.stringify(found));
});

test('spaced or big targets, links in a sentence, two links to one page, and what cannot be seen are left alone', { skip }, () => {
  assert.equal(found.length, 2, JSON.stringify(found, null, 1));
});
