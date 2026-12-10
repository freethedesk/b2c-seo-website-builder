import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { formsWithoutPrivacy, idsOf, linksTo, pageFile, sectionLinks } from './check-links.mjs';

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));

function build(files) {
  const root = mkdtempSync(join(tmpdir(), 'links-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return root;
}

test('a page has the ids its elements carry, and scripts and templates add none', () => {
  const ids = idsOf('<main id="main"><h2 id="prices">Prices</h2><div data-id="x"></div><a name="old-anchor"></a><h2 id="prices">Again</h2><script>self.push("<div id=\\"fake\\">")</script><template id="t"><p id="inside"></p></template></main>');
  assert.deepEqual([...ids], [['main', 1], ['prices', 2], ['old-anchor', 1]]);
});

test('section links are read from the page: on itself, on another page, never to another site', () => {
  const links = sectionLinks('<a href="#prices">P</a><a href="/services/#hot-water">H</a><a href="/about#team?x">T</a><a href="#">Top</a><a href="#top">Top</a><a href="https://example.com/#x">X</a><a href="/guide.pdf#page=2">PDF</a>');
  assert.deepEqual(links, [{ path: '', id: 'prices' }, { path: '/services/', id: 'hot-water' }, { path: '/about', id: 'team?x' }, { path: '/guide.pdf', id: 'page=2' }]);
});

test('a path is the page the host serves for it, with or without its last slash; a file that is not a page has none', () => {
  const root = build({ 'services/index.html': '<h1>Services</h1>', 'old.html': '<h1>Old</h1>', 'guide.pdf': '%PDF' });
  assert.equal(pageFile(root, '/services'), join(root, 'services/index.html'));
  assert.equal(pageFile(root, '/services/'), join(root, 'services/index.html'));
  assert.equal(pageFile(root, '/old.html'), join(root, 'old.html'));
  assert.equal(pageFile(root, '/old'), join(root, 'old.html'));
  assert.equal(pageFile(root, '/guide.pdf'), null);
  assert.equal(pageFile(root, '/missing/'), null);
  rmSync(root, { recursive: true, force: true });
});

test('the check fails a link to a section no page has, and an id given twice', async () => {
  const page = (main) => `<!doctype html><html><body><main>${main}</main></body></html>`;
  const root = build({
    'index.html': page('<a href="/services/#hot-water">Hot water</a><a href="/services#blocked-drains">Drains</a><a href="#call">Call</a><p id="call">Call us</p>'),
    'services/index.html': page('<h2 id="hot-water">Hot water</h2><h2 id="gas">Gas</h2><a href="#gas">Gas</a><a href="#prices">Prices</a><div id="gas"></div>'),
  });
  const result = await run(process.execPath, [join(here, 'check-links.mjs'), '--root', root]).catch((error) => error);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /no section: \/services#blocked-drains: no element on that page has the id {2}<- \/\n/);
  assert.match(result.stderr, /no section: \/services\/#prices: no element on that page has the id {2}<- \/services\/\n/);
  assert.match(result.stderr, /id twice: \/services\/ gives id="gas" to 2 elements/);
  assert.doesNotMatch(result.stderr, /hot-water|#call/);
  assert.match(result.stdout, /2 section links to no section, 1 ids used twice on a page/);
  rmSync(root, { recursive: true, force: true });
});

test('every form that asks for a visitor\'s details links the privacy page inside it; a search or a shipping form need not', () => {
  const line = '<p>Read our <a href="/privacy-policy/">privacy policy</a>.</p>';
  assert.ok(linksTo('<footer><a href="/privacy-policy">Privacy policy</a></footer>', '/privacy-policy/'));
  assert.ok(linksTo('<a class="x" href="/privacy-policy/#cookies">Cookies</a>', '/privacy-policy'));
  assert.ok(!linksTo('<a href="/privacy-policy-old/">Old</a><script>"<a href=\\"/privacy-policy/\\">"</script>', '/privacy-policy/'));
  const forms = [
    `<form><input type="email" name="email"><button>Send</button>${line}</form>`,
    '<form><label>Name <input autocomplete="name"></label><textarea name="message"></textarea><button>Send</button></form>',
    '<form><input type="tel"></form><p>Read our <a href="/privacy-policy/">privacy policy</a>.</p>',
    '<form role="search"><input type="email" name="q"></form>',
    '<form><input autocomplete="postal-code"><button>Work out shipping</button></form>',
  ].join('');
  assert.equal(formsWithoutPrivacy(forms, '/privacy-policy/'), 2);
});
