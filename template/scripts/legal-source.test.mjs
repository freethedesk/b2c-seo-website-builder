import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { decode, htmlToText, nameOf, today } from './legal-source.mjs';

const run = promisify(execFile);
const script = join(dirname(fileURLToPath(import.meta.url)), 'legal-source.mjs');
const work = mkdtempSync(join(tmpdir(), 'legal-source-'));

/** A made-up register: an act as HTML, the same act as a PDF, a page built by script, and one that is gone. */
const ACT = `<!doctype html><html><head><title>Example Trading Act 2020</title><style>p { color: red }</style>
<script>window.track = "Do not read this";</script></head><body><nav><a href="/">Home</a></nav>
<h1>Example Trading Act 2020</h1><h2>12&nbsp;&nbsp;Misleading statements</h2>
<p>(1) A person must not, in trade, make a statement that is
   false or misleading.</p><ul><li>(a) about a price; or</li><li>(b) about a licence.</li></ul>
<table><tr><th>Item</th><th>Penalty</th></tr><tr><td>1</td><td>200 units</td></tr></table></body></html>`;
let server;
let base;
before(async () => {
  server = createServer((req, res) => {
    if (req.url === '/act') return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(ACT);
    if (req.url === '/moved') return res.writeHead(301, { Location: '/act' }).end();
    if (req.url === '/act.pdf') return res.writeHead(200, { 'Content-Type': 'application/pdf' }).end('%PDF-1.7 ...');
    if (req.url === '/app') return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<html><body><div id="root">Loading…</div><script src="/app.js"></script></body></html>');
    return res.writeHead(404).end('not here');
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.close();
  rmSync(work, { recursive: true, force: true });
});

test("a page's words are kept one block a line, without its scripts and styles", () => {
  const { title, text } = htmlToText(ACT);
  assert.equal(title, 'Example Trading Act 2020');
  assert.deepEqual(text.split('\n'), [
    'Home',
    'Example Trading Act 2020',
    '12 Misleading statements',
    '(1) A person must not, in trade, make a statement that is false or misleading.',
    '(a) about a price; or',
    '(b) about a licence.',
    'Item Penalty',
    '1 200 units',
  ]);
  assert.ok(!text.includes('Do not read this') && !text.includes('color'));
});

test('a page is read in its own character set, and UTF-8 where it names none', () => {
  assert.equal(decode(Buffer.from('section 18 — “misleading”'), 'text/html'), 'section 18 — “misleading”');
  assert.equal(decode(Buffer.from([0x93, 0x6f, 0x6b, 0x94]), 'text/html; charset=windows-1252'), '“ok”');
  assert.equal(decode(Buffer.from('<meta charset="windows-1252"><p>\x93ok\x94</p>', 'latin1')), '<meta charset="windows-1252"><p>“ok”</p>');
  assert.equal(nameOf('https://www.legislation.example/Details/C2020A00012/Latest?view=html'), 'legislation-example-details-c2020a00012-latest-view-html');
});

test('a source is saved with its address and the date it was read, under its own name or one made from the address', async () => {
  const { stdout } = await run('node', [script, `${base}/moved`, '--name', 'trading-act', '--project', work]);
  assert.match(stdout, /legal\/sources\/trading-act\.txt: 8 lines, "Example Trading Act 2020", read \d{4}-\d{2}-\d{2}\. Cite it as "trading-act"/);
  const saved = readFileSync(join(work, 'legal/sources/trading-act.txt'), 'utf8');
  // The address it settled on, and the one asked for.
  assert.ok(saved.startsWith(`address: ${base}/act\nasked: ${base}/moved\nread: ${today()}\ntitle: Example Trading Act 2020\nvia: fetched\n\nHome\n`), saved);
  assert.match((await run('node', [script, `${base}/act`, '--project', work])).stdout, /legal\/sources\/127-0-0-1-act\.txt/);
  assert.match((await run('node', [script, `${base}/act`, '--name', 'trading-act', '--project', work])).stdout, /trading-act\.txt \(replaced\)/);
});

test('a page saved another way is read from its file, and the header says so', async () => {
  const file = join(work, 'saved.html');
  writeFileSync(file, ACT.replace('200 units', '300 units'));
  await run('node', [script, 'https://register.example/act', '--from', file, '--name', 'from-browser', '--project', work]);
  const saved = readFileSync(join(work, 'legal/sources/from-browser.txt'), 'utf8');
  assert.match(saved, /^address: https:\/\/register\.example\/act\nread: .*\ntitle: Example Trading Act 2020\nvia: file saved\.html\n\n/m);
  assert.match(saved, /1 300 units/);
});

test('a PDF, a missing page and a bad address are refused; a page built by script is saved with a warning', async () => {
  await assert.rejects(run('node', [script, `${base}/act.pdf`, '--project', work]), /is a PDF, which this tool does not read\. Find the same text as HTML/);
  await assert.rejects(run('node', [script, `${base}/gone`, '--project', work]), /answered 404/);
  await assert.rejects(run('node', [script, 'legislation', '--project', work]), /give the source's web address/);
  const { stdout } = await run('node', [script, `${base}/app`, '--name', 'shell', '--project', work]);
  assert.match(stdout, /only 8 characters of text: the page may be built by script/);
});
