import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createJiti } from 'jiti';

import sharp from 'sharp';

import { artLeft, problemsOf, render, sheet } from './art.mjs';

const DRAWING = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900" role="img" aria-label="A switchboard"><defs><pattern id="d" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="3" fill="#d99988"/></pattern></defs><rect width="1200" height="900" fill="#f3e8e5"/><rect width="300" height="300" fill="url(#d)"/><use href="#d"/></svg>';

test('a drawing is shapes and fills only: no text, script, image or outside file, and a viewBox', () => {
  assert.deepEqual(problemsOf(DRAWING), []);
  const one = (svg) => problemsOf(svg).join('; ');
  assert.equal(one(DRAWING.replace(' viewBox="0 0 1200 900"', ' width="1200"')), 'no viewBox in its <svg> tag');
  assert.equal(one(DRAWING.replace('</svg>', '<text x="9">Call us</text></svg>')), 'holds text');
  assert.equal(one(DRAWING.replace('</svg>', '<script>alert(1)</script></svg>')), 'holds a script');
  assert.equal(one(DRAWING.replace('<rect ', '<rect onclick="x()" ')), 'holds an event handler');
  assert.match(one(DRAWING.replace('</svg>', '<image href="https://example.com/a.png"/></svg>')), /holds an image; holds a link to another file/);
  assert.equal(one(DRAWING.replace('url(#d)', 'url(https://example.com/a.svg)')), 'holds a url() to another file');
  assert.deepEqual(problemsOf(DRAWING, 50 * 1024), ['is 50 KB, over 40 KB']);
  assert.equal(one(`<p>${DRAWING}</p>`), 'does not start with <svg>');
});

test('a drawing renders at 1200 wide, a join at twice the size, and the set on one sheet', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'art-'));
  try {
    const file = join(dir, 'switchboard.svg');
    writeFileSync(file, DRAWING);
    await render(file, join(dir, 'switchboard.png'));
    assert.deepEqual(await sharp(join(dir, 'switchboard.png')).metadata().then(({ width, height }) => [width, height]), [1200, 900]);
    await render(file, join(dir, 'zoom.png'), { zoom: [100, 100, 200, 150] });
    assert.deepEqual(await sharp(join(dir, 'zoom.png')).metadata().then(({ width, height }) => [width, height]), [400, 300]);
    await sheet([file, file, file, file], join(dir, 'sheet.png'));
    assert.deepEqual(await sharp(join(dir, 'sheet.png')).metadata().then(({ width, height }) => [width, height]), [3 * 400 + 4 * 16, 2 * 300 + 3 * 16]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the build sizes an illustration in /images/art/ by its viewBox, and refuses an SVG anywhere else", async () => {
  const src = join(dirname(fileURLToPath(import.meta.url)), '../src');
  const jiti = createJiti(import.meta.url, { alias: { '@': src } });
  const { siteHelpers } = await jiti.import(`${src}/lib/site-helpers.ts`);
  const { business } = await jiti.import(`${src}/content/business.ts`);
  const dir = mkdtempSync(join(tmpdir(), 'art-size-'));
  const back = process.cwd();
  try {
    mkdirSync(join(dir, 'public/images/art'), { recursive: true });
    writeFileSync(join(dir, 'public/images/art/switchboard.svg'), DRAWING.replace('0 0 1200 900', '0 0 1600 900'));
    writeFileSync(join(dir, 'public/images/badge.svg'), DRAWING);
    process.chdir(dir);
    const helpers = siteHelpers(business);
    assert.deepEqual(helpers.size('/images/art/switchboard.svg'), { width: 1600, height: 900 });
    assert.deepEqual(helpers.size('art/switchboard.svg'), { width: 1600, height: 900 });
    assert.throws(() => helpers.size('/images/badge.svg'), /badge\.svg is not a WebP, PNG or JPEG, nor an SVG in \/images\/art\//);
  } finally {
    process.chdir(back);
    rmSync(dir, { recursive: true, force: true });
  }
});

test('--left counts the art entries of the built pages whose file is not drawn yet', () => {
  const plan = {
    pages: [
      { path: '/', art: [{ file: 'art/van.svg', subject: 'a van' }] },
      { path: '/switchboards/', art: [{ file: 'art/switchboard.svg', subject: 'a switchboard' }, { file: 'art/van.svg', subject: 'a van' }] },
      { path: '/later/', stub: true, art: [{ file: 'art/later.svg', subject: 'later' }] },
      { path: '/about/' },
    ],
  };
  assert.deepEqual(artLeft(plan, () => false), ['art/van.svg', 'art/switchboard.svg']);
  assert.deepEqual(artLeft(plan, (file) => file === 'art/van.svg'), ['art/switchboard.svg']);
  assert.deepEqual(artLeft({}, () => false), []);

  const dir = mkdtempSync(join(tmpdir(), 'art-left-'));
  const script = join(dirname(fileURLToPath(import.meta.url)), 'art.mjs');
  try {
    writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan));
    mkdirSync(join(dir, 'public/images/art'), { recursive: true });
    writeFileSync(join(dir, 'public/images/art/van.svg'), DRAWING);
    assert.equal(execFileSync(process.execPath, [script, '--left'], { cwd: dir, encoding: 'utf8' }), 'art left: 1\nart/switchboard.svg\n');
    writeFileSync(join(dir, 'public/images/art/switchboard.svg'), DRAWING);
    assert.equal(execFileSync(process.execPath, [script, '--left'], { cwd: dir, encoding: 'utf8' }), 'art left: 0\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
