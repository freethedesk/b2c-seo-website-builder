/* The whole capture against a small site served from this machine: 6 one-off pages, a blog of 30 posts, a page
   only another page links to, a redirect, a logo, a photo and a PDF. */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import sharp from 'sharp';

const run = promisify(execFile);
const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'capture.mjs');
const out = mkdtempSync(join(tmpdir(), 'capture-test-'));
let server;
let origin;

const layout = (title, body) => `<!doctype html><html><head><title>${title}</title><meta name="description" content="About ${title}"></head><body>
<header><a href="/"><img class="site-logo" src="/img/logo.png" alt="Acme Plumbing"></a>
<nav><a href="/about/">About</a><a href="/services/">Services</a><a href="/blog/">Blog</a><a href="/contact/">Contact</a></nav></header>
<main>${body}</main><footer><p>Acme Plumbing, licence PL1234</p></footer></body></html>`;
const words = (seed) => Array.from({ length: 60 }, (_, i) => `word${(seed * 7 + i * 13) % 500}`).join(' ');
const post = (n) => layout(`Post ${n}`, `<article><h1>Post ${n}</h1><p>${words(n)}</p></article>`);
const urlset = (paths) => `<?xml version="1.0"?><urlset>${paths.map((path) => `<url><loc>${origin}${path}</loc></url>`).join('')}</urlset>`;

before(async () => {
  const logo = await sharp({ create: { width: 240, height: 80, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: { create: { width: 160, height: 40, channels: 4, background: '#0b6b63' } }, left: 40, top: 20 }])
    .png()
    .toBuffer();
  const photo = await sharp({ create: { width: 3000, height: 1000, channels: 3, background: '#996633' } }).jpeg().toBuffer();
  const pages = {
    '/': layout('Acme Plumbing', `<h1>Plumbers in Perth</h1><p>${words(1)}</p><img src="/img/van.jpg" alt="Our van"><a href="/files/price-list.pdf">Price list</a><a href="/?add-to-cart=12">Add the tap to your cart</a>`),
    '/about/': layout('About', `<h1>About us</h1><p>${words(2)}</p><a href="/hidden-page/">Our story</a>`),
    '/services/': layout('Services', `<h1>Services</h1><div>Copy in a bare box, not a paragraph.</div>`),
    '/contact/': layout('Contact', `<h1>Contact</h1><form><label>Name <input name="name"></label><button>Send</button></form>`),
    '/blog/': layout('Blog', `<h1>Blog</h1>${Array.from({ length: 30 }, (_, i) => `<a href="/blog/post-${i}/">Post ${i}</a>`).join('')}`),
    '/hidden-page/': layout('Our story', `<h1>Our story</h1><p>${words(3)}</p>`),
  };
  server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    const send = (type, body, status = 200, headers = {}) => res.writeHead(status, { 'content-type': type, ...headers }).end(body);
    if (path === '/sitemap.xml') return send('application/xml', `<sitemapindex>${['page-sitemap.xml', 'post-sitemap.xml', 'category-sitemap.xml'].map((name) => `<sitemap><loc>${origin}/${name}</loc></sitemap>`).join('')}</sitemapindex>`);
    if (path === '/page-sitemap.xml') return send('application/xml', urlset(['/', '/about/', '/services/', '/contact/', '/blog/', '/old-about/']));
    if (path === '/post-sitemap.xml') return send('application/xml', urlset(Array.from({ length: 30 }, (_, i) => `/blog/post-${i}/`)));
    if (path === '/category-sitemap.xml') return send('application/xml', urlset(['/category/news/']));
    if (path === '/old-about/') return send('text/html', '', 301, { location: '/about/' });
    if (path === '/img/logo.png') return send('image/png', logo);
    if (path === '/img/van.jpg') return send('image/jpeg', photo);
    if (path === '/files/price-list.pdf') return send('application/pdf', Buffer.from('%PDF-1.4 a small test file'.padEnd(400, ' ')));
    const blog = /^\/blog\/post-(\d+)\/$/.exec(path);
    if (blog) return send('text/html; charset=utf-8', post(Number(blog[1])));
    if (pages[path]) return send('text/html; charset=utf-8', pages[path]);
    return send('text/html', layout('Not found', '<h1>Not found</h1>'), 404);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  rmSync(out, { recursive: true, force: true });
});

const read = (file) => JSON.parse(readFileSync(join(out, file), 'utf8'));
const states = (map, test) => map.pages.filter(test).map((page) => `${new URL(page.url).pathname} ${page.state}`).sort();

test('the site is mapped, grouped and saved, with nothing dropped silently', async () => {
  const { stdout } = await run('node', [script, origin, '--out', out, '--pause', '0', '--no-render']);
  const map = read('site-map.json');

  assert.equal(map.pages.length, 37, 'home, 4 menu pages, 30 posts, the redirect, and the page only /about/ links to');
  assert.ok(!map.pages.some((page) => page.url.includes('add-to-cart')), 'an "add to cart" link is an action, not a page');
  assert.deepEqual(map.sitemaps.skipped, ['category-sitemap.xml']);
  assert.deepEqual(map.groups.map((g) => [g.id, g.pattern, g.count, g.decision, g.sample.length]), [['blog', '/blog/*', 30, 'sample', 5]]);
  assert.ok(map.groups[0].layoutAlike > 0.95 && map.groups[0].textAlike < 0.3, 'same layout, different words');

  assert.deepEqual(map.pages.filter((page) => page.menu).map((page) => new URL(page.url).pathname).sort(), ['/', '/about/', '/blog/', '/contact/', '/services/']);
  assert.deepEqual(states(map, (page) => !page.group), ['/ saved', '/about/ saved', '/blog/ saved', '/contact/ saved', '/hidden-page/ saved', '/old-about/ redirect', '/services/ saved']);
  assert.equal(map.pages.find((page) => page.url.endsWith('/hidden-page/')).from, 'link');
  assert.equal(map.pages.find((page) => page.url.endsWith('/old-about/')).to, `${origin}/about/`);
  assert.equal(states(map, (page) => page.group === 'blog' && page.state === 'saved').length, 5);
  assert.equal(states(map, (page) => page.group === 'blog' && page.state === 'listed').length, 25);

  const services = readFileSync(join(out, 'pages', 'services.txt'), 'utf8');
  assert.match(services, /\[h1\] Services\n\[text\] Copy in a bare box, not a paragraph\./);
  assert.doesNotMatch(services, /licence PL1234/);
  assert.match(services, /read them once in \.\.\/shared\.txt/);
  assert.match(readFileSync(join(out, 'shared.txt'), 'utf8'), /--- footer ---\n\[p\] Acme Plumbing, licence PL1234/);
  assert.match(JSON.stringify(read('pages/services.json').pieces), /licence PL1234/, 'the data file keeps every piece');
  assert.equal(Object.keys(read('index.json').pages).length, 11);

  const van = read('images.json')[`${origin}/img/van.jpg`];
  assert.deepEqual([van.file, van.width], ['van.webp', 2400]);
  assert.ok(existsSync(join(out, 'images', 'van.webp')) && existsSync(join(out, 'originals', 'van.jpg')));
  assert.match(readFileSync(join(out, 'pages', 'home.txt'), 'utf8'), /\[img\] Our van -> van\.webp/);
  assert.deepEqual(readdirSync(join(out, 'resources')), ['price-list.pdf']);

  const logo = read('logo.json').best;
  assert.equal(logo.file, 'logo.webp');
  assert.deepEqual([logo.transparent, logo.suits, logo.colours[0].hex], [true, 'light', '#0b6b63']);
  assert.match(stdout, /group blog {2}30 pages {2}\/blog\/\* {2}5 saved \(sample\)/);
  assert.match(stdout, /download --all blog/);
});

test('a group is saved in full once it is asked for, and a second run fetches nothing twice', async () => {
  await run('node', [script, 'download', '--all', 'blog', '--out', out, '--pause', '0', '--no-render']);
  const map = read('site-map.json');
  assert.equal(states(map, (page) => page.group === 'blog' && page.state === 'saved').length, 30);
  assert.equal(map.groups[0].decision, 'all');
  assert.equal(Object.keys(read('index.json').pages).length, 36);
  const { stdout } = await run('node', [script, 'status', '--out', out]);
  assert.match(stdout, /one-off pages {2}7: 6 saved, 0 not yet saved, 1 redirect, 0 failed/);
});

test('the inventory reads what the capture saved', async () => {
  await run('node', [join(dirname(script), 'inventory.mjs'), '--capture', out]);
  const inventory = read('inventory.json');
  assert.equal(inventory.pages.length, 36);
  assert.equal(inventory.pages.filter((page) => page.group === 'blog').length, 30);
  assert.deepEqual(inventory.forms.map((form) => [form.kind, form.fields.map((field) => field.label), form.submit]), [['enquiry', ['Name'], 'Send']]);
  assert.deepEqual(inventory.downloads.map((entry) => [entry.file, entry.saved]), [['price-list.pdf', true]]);
});

test('the logo someone looked at is recorded, and the saved pages can be read again without downloading them', async () => {
  const { stdout } = await run('node', [script, 'logo', '--out', out]);
  assert.match(stdout, /1\. capture\/images\/logo\.webp {2}<- best/);
  assert.match(stdout, /chosen: not yet/);
  await run('node', [script, 'logo', '1', '--out', out]);
  assert.deepEqual([read('logo.json').chosen.file, read('logo.json').chosen.from], ['logo.webp', 'candidate 1']);
  await assert.rejects(run('node', [script, 'logo', 'missing.png', '--out', out]), /no missing\.png in capture\/images/);

  const before = readFileSync(join(out, 'pages', 'services.txt'), 'utf8');
  const again = await run('node', [script, 'reread', '--offline', '--out', out]);
  assert.match(again.stdout, /36 saved pages read again/);
  assert.equal(readFileSync(join(out, 'pages', 'services.txt'), 'utf8'), before);
});
