import assert from 'node:assert/strict';
import { test } from 'node:test';

import { groupPages, patternTest, pickSample, sitemapType } from './groups.mjs';
import { originalOf } from './images.mjs';
import { decodeHtml, isPublicUrl } from './net.mjs';
import { readPage, renderShared, renderText, sharedLines } from './read.mjs';
import { createSite, isArchiveSitemap, locsOf, ownDocuments, slugFor } from './urls.mjs';

test('a page is named from its address', () => {
  assert.equal(slugFor('https://x.test/'), 'home');
  assert.equal(slugFor('https://x.test/services/hot-water/'), 'services-hot-water');
  assert.equal(slugFor('https://x.test/?page_id=243'), 'page-id-243');
  assert.equal(slugFor('https://x.test/?homes_tax=single-storey'), 'homes-tax-single-storey');
  assert.equal(slugFor('https://x.test/home/'), 'home-path');
  assert.equal(slugFor('https://x.test/?s=taps'), 'search');
  assert.equal(slugFor('https://x.test/about/?utm_source=x'), 'about');
});

test('one site, one form of each address', () => {
  const site = createSite('https://www.x.test');
  assert.equal(site.clean('http://x.test/about#team'), 'https://www.x.test/about');
  assert.equal(site.clean('/feedback/'), 'https://www.x.test/feedback/');
  assert.equal(site.clean('/feed/'), null);
  assert.equal(site.clean('/files/prices.pdf'), null);
  assert.equal(site.clean('/photo.jpg?w=200'), null);
  assert.equal(site.clean('/cdn-cgi/l/email-protection'), null);
  assert.equal(site.clean('https://other.test/'), null);
  assert.equal(site.clean('mailto:a@x.test'), null);
  assert.equal(site.key('https://www.x.test/about/'), site.key('https://www.x.test/about'));
});

test('a sitemap is read whether or not it wraps addresses in CDATA', () => {
  const xml = '<url><loc>https://x.test/a/</loc></url><url><loc><![CDATA[ https://x.test/b/?x=1&amp;y=2 ]]></loc></url>';
  assert.deepEqual(locsOf(xml), ['https://x.test/a/', 'https://x.test/b/?x=1&y=2']);
  assert.ok(isArchiveSitemap('https://x.test/category-sitemap.xml'));
  assert.ok(isArchiveSitemap('https://x.test/wp-sitemap-taxonomies-post_tag-1.xml'));
  assert.ok(!isArchiveSitemap('https://x.test/page-sitemap.xml'));
  assert.equal(sitemapType('page-sitemap.xml'), '');
  assert.equal(sitemapType('wp-sitemap-posts-post-1.xml'), 'post');
  assert.equal(sitemapType('sitemap_products_1.xml'), 'product');
});

test('pages are grouped by folder, by sitemap, then by a shared word', () => {
  const urls = (count, make) => Array.from({ length: count }, (_, i) => make(i));
  const pages = [
    ...['about', 'contact', 'services', 'services/gas'].map((path) => ({ url: `https://x.test/${path}/`, sitemap: 'page-sitemap.xml' })),
    ...urls(20, (i) => ({ url: `https://x.test/blog/post-${i}/`, sitemap: 'post-sitemap.xml' })),
    ...urls(15, (i) => ({ url: `https://x.test/news-item-${i}x/`, sitemap: 'post-sitemap.xml' })),
    ...urls(45, (i) => ({ url: `https://x.test/tiling-suburb${i}x/`, sitemap: 'page-sitemap.xml' })),
    ...urls(13, (i) => ({ url: `https://x.test/2024/0${(i % 9) + 1}/story-${i}/` })),
  ];
  const { groups, oneOff } = groupPages(pages);
  assert.deepEqual(groups.map((g) => [g.id, g.pattern, g.urls.length]), [
    ['blog', '/blog/*', 20],
    ['dated', '/#/#/*', 13],
    ['post', '(post-sitemap.xml)', 15],
    ['tiling-pages', '/tiling-*', 45],
  ]);
  assert.deepEqual(oneOff, pages.slice(0, 4).map((page) => page.url));
  assert.ok(patternTest('/blog/*')('https://x.test/blog/new-post/'));
  assert.ok(!patternTest('/blog/*')('https://x.test/blog/'));
  assert.ok(patternTest('/#/#/*')('https://x.test/2025/11/x/'));
  assert.ok(patternTest('/tiling-*')('https://x.test/tiling-perth'));
  assert.equal(pickSample(groups[0].urls, 5).length, 5);
});

test('a page is read whole, whatever tags hold its words', () => {
  const html = `<html><head><title>Hot water</title><meta name="Description" content="We fix it."></head><body>
    <header><a href="/"><img src="/logo.png" alt="Acme"></a><nav><a href="/about/">About</a><a href="/contact/">Contact</a></nav></header>
    <main>
      <h1>Hot <em>water</em> repairs</h1>
      <div>Copy in a bare box.<br>Second line</div>
      <ul><li><p>A paragraph inside a list item</p></li><li>Plain item</li></ul>
      <p>Read our <a href="/guide/">guide</a>. Call<a href="tel:0491570156">0491 570 156</a></p>
      <a class="btn" href="/quote/"><span>Get a quote</span></a>
      <button>Send</button>
      <p>Before <img data-src="/a.jpg" src="data:image/gif;base64,AAAA" alt="A tap"> after.</p>
      <pre>First paragraph\nstill first\n\nSecond paragraph</pre>
      <form><label>Suburb <select name="s"><option>Perth</option></select></label><input type="hidden" name="k" value="v"><input type="email" name="e" placeholder="Email"></form>
      <svg><title>An icon</title></svg><script>var hidden = 'not page text';</script>
    </main>
    <footer><p>Licence PL1234</p></footer></body></html>`;
  const page = readPage(html, 'https://x.test/hot-water/');
  const line = (piece) => `${piece.region} ${piece.role} ${piece.text ?? piece.src}${piece.href ? ` -> ${piece.href}` : ''}`;
  assert.deepEqual(page.pieces.map(line), [
    'header img https://x.test/logo.png',
    'header a About -> https://x.test/about/',
    'header a Contact -> https://x.test/contact/',
    'main h1 Hot water repairs',
    'main text Copy in a bare box. Second line',
    'main li A paragraph inside a list item',
    'main li Plain item',
    'main p Read our guide. Call 0491 570 156',
    'main a Get a quote -> https://x.test/quote/',
    'main button Send',
    'main p Before after.',
    'main img https://x.test/a.jpg',
    'main p First paragraph still first',
    'main p Second paragraph',
    'main label Suburb',
    'footer p Licence PL1234',
  ]);
  assert.equal(page.title, 'Hot water');
  assert.equal(page.description, 'We fix it.');
  assert.deepEqual(page.form, ['button: Send', 'select : name=s placeholder= value=', 'option: Perth', 'input email: name=e placeholder=Email value=']);
  const text = renderText(page, 'https://x.test/hot-water/');
  assert.match(text, /^# Hot water\ndescription: We fix it\.\nurl: https:\/\/x\.test\/hot-water\/\n/);
  assert.match(text, /\n--- footer ---\n\[p\] Licence PL1234\n/);
  assert.match(text, /## Links\n/);
  assert.ok(!text.includes('not page text'));
});

test('boxes side by side are separate words, and styled letters are one word', () => {
  const text = (html) => readPage(`<body>${html}</body>`, 'https://x.test/').pieces.map((piece) => piece.text);
  assert.deepEqual(text('<a href="/r/"><span>5.0</span><span>by our clients</span><span>Read reviews</span></a>'), ['5.0 by our clients Read reviews']);
  assert.deepEqual(text('<p><strong>Phone:</strong><span>0400 000 000</span></p>'), ['Phone: 0400 000 000']);
  assert.deepEqual(text('<p>The 1<sup>st</sup> job, 20m<sup>2</sup>, ex<span>am</span>ple</p>'), ['The 1st job, 20m2, example']);
  assert.deepEqual(text('<h2><span>H</span><span>e</span><span>y</span></h2><a href="/a/"><span>Automation</span><span>→</span></a>'), ['Hey', 'Automation→']);
  assert.deepEqual(text('<p>Hello <b>world</b>! See <a href="/g/">the guide</a>.</p>'), ['Hello world! See the guide.']);
});

test('an image behind a resizer is fetched as the original', () => {
  assert.equal(originalOf('https://x.test/_next/image?url=%2Flogo-mark.png&w=96&q=75'), 'https://x.test/logo-mark.png');
  assert.equal(originalOf('https://x.test/_next/image?url=https%3A%2F%2Fcdn.test%2Fa.jpg&w=640'), 'https://cdn.test/a.jpg');
  assert.equal(originalOf('https://x.test/photo.jpg?w=200'), 'https://x.test/photo.jpg?w=200');
  assert.equal(
    originalOf('https://static.wixstatic.com/media/ab12_cd~mv2.jpg/v1/fill/w_147,h_98,al_c,q_80,blur_2,enc_avif/van.jpg'),
    'https://static.wixstatic.com/media/ab12_cd~mv2.jpg',
  );
  assert.equal(originalOf('https://static.wixstatic.com/media/ab12_cd~mv2.jpg'), 'https://static.wixstatic.com/media/ab12_cd~mv2.jpg');
});

test('an entry header inside the article is still the main part of the page', () => {
  const page = readPage('<body><article><header><h1>The title</h1></header><p>Body.</p></article></body>', 'https://x.test/a/');
  assert.deepEqual(page.pieces.map((piece) => piece.region), ['main', 'main']);
});

test('text is decoded by the page\'s own charset when the server names none', () => {
  const bytes = Buffer.concat([Buffer.from('<meta charset="utf-8"><p>It'), Buffer.from([0xe2, 0x80, 0x99]), Buffer.from('s</p>')]);
  assert.ok(decodeHtml(bytes, 'text/html').includes('It’s'));
  assert.ok(decodeHtml(Buffer.from([0x63, 0x61, 0x66, 0xe9]), 'text/html; charset=iso-8859-1').includes('café'));
});

test('only public web addresses are fetched', () => {
  assert.ok(isPublicUrl('https://example.com/a.jpg'));
  for (const url of ['http://localhost:3000/x', 'http://127.0.0.1/x', 'http://192.168.1.10/x', 'http://10.0.0.5/x', 'file:///etc/passwd', 'ftp://x.test/a']) {
    assert.ok(!isPublicUrl(url), url);
  }
});

test("a document on another host is the site's own when its images are kept in the same place", () => {
  const images = ['https://files.builder.test/sites/uploads/1001/files/logo.png', 'https://cdn.photos.test/a/b/c.jpg'];
  const documents = [
    'https://files.builder.test/sites/uploads/1001/files/Ankle-Sprains.pdf',
    'https://files.builder.test/other/terms.pdf',
    'https://www.tax-office.test/forms/declaration.pdf',
  ];
  assert.deepEqual(ownDocuments(documents, images), { own: [documents[0]], others: documents.slice(1) });
  assert.deepEqual(ownDocuments(documents, []), { own: [], others: documents });
});

test('lines most pages share are written once, and never a page\'s H1', () => {
  const page = (path, own) => ({
    url: `https://a.test${path}`, title: own, description: '',
    pieces: [
      { role: 'a', region: 'header', text: 'Skip to content', href: `https://a.test${path}#content` },
      { role: 'li', region: 'header', text: 'Services', href: 'https://a.test/services/' },
      { role: 'h1', region: 'main', text: 'Plumbing' },
      { role: 'p', region: 'main', text: own },
      { role: 'p', region: 'footer', text: 'Licence PL1234' },
    ],
    embeds: [], form: ['input email: name=email placeholder= value='], imageAlts: [], links: ['https://a.test/services/', `https://a.test${path}#content`],
  });
  const pages = [page('/', 'Home words'), page('/a/', 'A words'), page('/b/', 'B words'), page('/c/', 'C words')];
  const shared = sharedLines(pages);
  assert.equal(sharedLines(pages.slice(0, 3)).size, 0, 'too few pages to call anything shared');

  const own = renderText(pages[1], pages[1].url, shared);
  assert.match(own, /--- main ---\n\[h1\] Plumbing\n\[p\] A words\n$/);
  const once = renderShared(pages, shared, 'https://a.test/');
  assert.match(once, /--- header ---\n\[a\] Skip to content -> #content\n\[li\] Services -> https:\/\/a\.test\/services\/\n\n--- footer ---\n\[p\] Licence PL1234\n\n## Form\ninput email: name=email placeholder= value=\n\n## Links\n/);
  assert.doesNotMatch(once, /Plumbing|words/);
});

test('words the markup hides when the page opens are marked, and kept apart from the words beside them', () => {
  const html = `<body><main>
    <label>I agree. For more, <a href="#">read the disclaimer</a>.</label>
    <div class="popup" style="display:none;"><p>Email is not secure.</p><img src="/lock.png" alt="A lock"></div>
    <p>Seen <span style="visibility: hidden">unseen</span> seen again.</p>
    <section hidden><h2>A closed panel</h2><div style="display: none">A note inside it</div></section>
    <p style="display:block">Shown.</p>
  </main></body>`;
  const page = readPage(html, 'https://x.test/');
  assert.deepEqual(
    page.pieces.map((piece) => `${piece.role}${piece.hidden ? ` hidden${piece.hidden}` : ''}: ${piece.text ?? piece.alt}`),
    ['label: I agree. For more, read the disclaimer.', 'p hidden1: Email is not secure.', 'img hidden1: A lock', 'p: Seen', 'p hidden1: unseen', 'p: seen again.', 'h2 hidden1: A closed panel', 'text hidden2: A note inside it', 'p: Shown.'],
  );
  const text = renderText(page, 'https://x.test/');
  assert.match(text, /\n\[p, hidden\] Email is not secure\.\n\[img, hidden\] A lock -> /);
  assert.match(text, /\n\[text, hidden x2\] A note inside it\n\[p\] Shown\.\n/);
});

test('a box with a background photo is one of the page\'s images, where it sits: a slider\'s slides in order', () => {
  const html = `<body><nav><a href="/">Home</a></nav>
    <div class="slide" data-background="/uploads/1.jpg"><h1>First</h1></div>
    <div class="slide" data-bg="https://cdn.x.test/2.jpg"><h1>Second</h1></div>
    <section style="color: red; background-image: url('/uploads/3.jpg')"><h2>About</h2></section>
    <div style="background: #fff url(data:image/png;base64,AAAA)"><p>Words</p></div></body>`;
  const images = readPage(html, 'https://x.test/').pieces.filter((piece) => piece.role === 'img');
  assert.deepEqual(images.map((piece) => [piece.src, piece.background]), [
    ['https://x.test/uploads/1.jpg', true], ['https://cdn.x.test/2.jpg', true], ['https://x.test/uploads/3.jpg', true],
  ]);
});
