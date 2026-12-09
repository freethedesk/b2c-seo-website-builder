// The page data Next writes beside each page goes after the build; robots.txt, llms.txt and a business's own files stay.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

import { dropRouteData } from './drop-route-data.mjs';

const DATA = '1:"$Sreact.fragment"\n2:I["/_next/static/chunks/a.js"]\n';

function site(files) {
  const dir = mkdtempSync(join(tmpdir(), 'drop-route-data-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

test('every page data file goes, in a trailing-slash export and in one with <name>.txt beside a <name>/ folder', () => {
  const dir = site({
    'out/index.html': '<a href="/about/">About</a>',
    'out/index.txt': DATA,
    'out/__next._tree.txt': ':HL["/_next/static/chunks/a.css","style"]\n',
    'out/about/index.html': '<p>About</p>',
    'out/about/index.txt': DATA,
    'out/about/__next.$c$path.__PAGE__.txt': '2:"$Sreact.fragment"\n',
    'out/cart.txt': DATA,
    'out/cart/index.html': '<p>Cart</p>',
    'out/_next/static/chunks/a.js': '',
  });
  assert.equal(dropRouteData(join(dir, 'out'), join(dir, 'public')).files, 5);
  for (const gone of ['index.txt', '__next._tree.txt', 'about/index.txt', 'about/__next.$c$path.__PAGE__.txt', 'cart.txt']) {
    assert.equal(existsSync(join(dir, 'out', gone)), false, gone);
  }
  assert.ok(existsSync(join(dir, 'out/about/index.html')));
});

test('robots.txt, llms.txt, a file from public/ and a .txt a page links stay, even one that starts like data', () => {
  const dir = site({
    'public/robots.txt': 'User-agent: *\nDisallow: /\n',
    'public/notes.txt': DATA,
    'out/robots.txt': 'User-agent: *\nDisallow: /\n',
    'out/llms.txt': '# A business\n',
    'out/index.html': '<a href="guide.txt">The guide</a> <a href="/notes/">Notes</a> <a href="/guide/">Guide</a>',
    'out/notes/index.html': '<p>Notes</p>',
    'out/notes.txt': DATA,
    'out/guide/index.html': '<p>Guide</p>',
    'out/guide.txt': DATA,
    'out/faq/index.html': '<p>FAQ</p>',
    'out/faq.txt': 'add: a line that is not page data\n',
  });
  assert.equal(dropRouteData(join(dir, 'out'), join(dir, 'public')).files, 0);
  for (const kept of ['robots.txt', 'llms.txt', 'notes.txt', 'guide.txt', 'faq.txt']) {
    assert.ok(existsSync(join(dir, 'out', kept)), kept);
  }
});
