import assert from 'node:assert/strict';
import { test } from 'node:test';

import { load as cheerioLoad } from 'cheerio';

import { siteColours, tidyReading } from './drawn.mjs';
import { groupPages, menuLinks, patternTest, pickSample, sitemapType } from './groups.mjs';
import { fileKey, originalOf, pictureKey } from './images.mjs';
import { chooseLogo, logoCandidates, logoOf } from './logo.mjs';
import { decodeHtml, isPublicUrl } from './net.mjs';
import { readPage, renderShared, renderText, sharedLines } from './read.mjs';
import { createSite, isAction, isArchiveSitemap, locsOf, ownDocuments, slugFor } from './urls.mjs';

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

test('a sitemap named for the main pages is never a group', () => {
  assert.equal(sitemapType('sitemap_main.xml'), '');
  assert.equal(sitemapType('pages-sitemap.xml'), '');
  assert.equal(sitemapType('post-sitemap.xml'), 'post');
  const pages = Array.from({ length: 30 }, (_, i) => ({ url: `https://x.test/page-${i}.html`, sitemap: 'sitemap_main.xml' }));
  assert.deepEqual(groupPages(pages).groups, []);
});

test('a page the main menu links to is never put in a group', () => {
  const urls = (count, make) => Array.from({ length: count }, (_, i) => make(i));
  const pages = [
    // 14 service pages in one folder, 12 of them in the menu: the 2 left are too few to be a group.
    ...urls(14, (i) => ({ url: `https://x.test/services/service-${i}/`, ...(i < 12 ? { menu: true } : {}) })),
    // A blog whose newest posts the menu names: the rest are still a group.
    ...urls(20, (i) => ({ url: `https://x.test/blog/post-${i}/`, ...(i < 2 ? { menu: true } : {}) })),
  ];
  const { groups, oneOff } = groupPages(pages);
  assert.deepEqual(groups.map((g) => [g.id, g.urls.length]), [['blog', 18]]);
  assert.ok(!groups[0].urls.includes('https://x.test/blog/post-0/'));
  assert.deepEqual(oneOff, [...pages.slice(0, 14), ...pages.slice(14, 16)].map((page) => page.url));
});

test("the main menu is read from the header and navigation, by tag or by name, never the footer", () => {
  const links = (html) => menuLinks(cheerioLoad(html), 'https://x.test/').map((url) => new URL(url).pathname).sort();
  // Tags: a header and its nav. A footer's nav and a post's own header are not the menu.
  assert.deepEqual(
    links(`<body><header><a href="/">Home</a><nav><a href="/services/drains/">Drains</a></nav></header>
      <main><h1>Plumbers</h1><article><header><a href="/blog/a-post/">A post</a></header></article><a href="/services/gas/">Gas</a></main>
      <footer><nav><a href="/privacy/">Privacy</a></nav></footer></body>`),
    ['/', '/services/drains/'],
  );
  // An old site with no such tags names its boxes: a list with the id "navigation". A footer box's menu is left out.
  assert.deepEqual(
    links(`<body><div id="header"><a href="/">Logo</a></div><ul id="navigation"><li><a href="/content/page/about.html">About</a></li>
      <li><a href="/content/page/fees.html">Fees</a></li></ul><div id="content"><h1>Lawyers</h1><a href="/content/page/links.html">Links</a></div>
      <div class="site-footer"><ul class="footer-menu"><li><a href="/content/page/privacy.html">Privacy</a></li></ul></div></body>`),
    ['/', '/content/page/about.html', '/content/page/fees.html'],
  );
  // A wrapper named for a menu or a footer that holds the whole page is neither: only the boxes inside it count.
  assert.deepEqual(
    links(`<body class="menu-closed has_footer_widgets"><div class="page-wrap footer-sticky"><nav class="main-nav"><a href="/about/">About</a></nav>
      <main><h1>Welcome</h1><a href="/blog/a-post/">A post</a></main></div></body>`),
    ['/about/'],
  );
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

test('an email address Cloudflare hides is read as the address, and its link as a mailto: link', () => {
  // hello@acme.test, coded with the key 1a.
  const coded = '1a727f7676755a7b79777f346e7f696e';
  const page = readPage(`<body><main><p>Email: <a href="/cdn-cgi/l/email-protection" class="__cf_email__" data-cfemail="${coded}">[email&#160;protected]</a></p>
    <p><a href="/cdn-cgi/l/email-protection#${coded}">Email us now</a> or <span data-cfemail="zz">[email protected]</span></p></main></body>`, 'https://x.test/');
  assert.deepEqual(page.pieces.map((piece) => piece.text), ['Email: hello@acme.test', 'Email us now or [email protected]']);
  assert.deepEqual(page.links, ['Email us now -> mailto:hello@acme.test', 'hello@acme.test -> mailto:hello@acme.test']);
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

test("a shop's actions are not pages: add to cart, wish list, compare, a comment's reply link", () => {
  const site = createSite('https://shop.test');
  for (const href of ['/?add-to-cart=3671', '/shop/?add_to_wishlist=12&_wpnonce=ab', '/product/x/?add-to-compare=4', '/?action=yith-woocompare-add-product&id=9', '/blog/a/?replytocom=55', '/cart/?remove_item=abc']) {
    assert.equal(site.clean(href), null, href);
    assert.ok(isAction(href), href);
  }
  assert.equal(site.clean('/?page_id=12'), 'https://shop.test/?page_id=12', 'a page named by its query is still a page');
  assert.equal(site.clean('/product/x/?colour=red'), 'https://shop.test/product/x/?colour=red');
});

test("a slider's image in an attribute of its own naming is read, at its largest", () => {
  const html = `<body><div class="slide"><img src="data:image/gif;base64,R0lGOD" alt="" data-depicter-src="https://x.test/up/slide1.jpg"></div>
    <div class="slide"><img src="data:image/gif;base64,R0lGOD" data-depicter-srcset="https://x.test/up/slide2-768x352.jpg, https://x.test/up/slide2.jpg 2x"></div>
    <img src="data:image/gif;base64,R0lGOD" data-flag-src="yes"><div data-bgset="/up/band.jpg"><p>On a band</p></div></body>`;
  const images = readPage(html, 'https://x.test/').pieces.filter((piece) => piece.role === 'img').map((piece) => piece.src);
  assert.deepEqual(images, ['https://x.test/up/slide1.jpg', 'https://x.test/up/slide2.jpg', 'https://x.test/up/band.jpg'], 'a word in a data attribute is not an address');
});

test("a banner set in the page's own <style> is the picture of the box its rule names, where that box sits", () => {
  const html = `<html><head><style>
    .et_pb_preload:before { background-image: url(/theme/preloader.gif) }
    .et_pb_slider .et_pb_slide_0 { background-image: url("/up/banner.jpg"); }
    @media (max-width: 980px) { div.band-2 { background: #fff url('/up/band.jpg') center / cover } }
    .icon { background: url(/theme/tick.png) } body { background: url(/theme/paper.png) }
    .frame { background-image: url(https://static.parastorage.com/services/frame.png) }
  </style></head><body><header><a href="/"><img src="/logo.png" alt="Acme"></a></header>
    <div class="et_pb_slider"><div class="et_pb_slide et_pb_slide_0"><h1>Smiles</h1></div></div>
    <h2>About</h2><div class="band-2 frame"><p>Words</p></div><i class="icon"></i><i class="icon"></i><i class="icon"></i><i class="icon"></i></body></html>`;
  const pieces = readPage(html, 'https://x.test/').pieces;
  assert.deepEqual(pieces.map((piece) => `${piece.role} ${piece.text ?? piece.src.replace('https://x.test', '')}`), [
    'img /logo.png', 'img /up/banner.jpg', 'h1 Smiles', 'h2 About', 'img /up/band.jpg', 'p Words',
    // Tied to the page only: a rule that names no box, one that names many (an icon), the page's own ground.
    'img /theme/preloader.gif', 'img /theme/tick.png', 'img /theme/paper.png',
  ]);
  assert.ok(pieces.find((piece) => piece.src?.endsWith('/up/banner.jpg')).background);
});

test("what Chrome saw a page's scripts draw: a notice is a line of the page, a background is tied to its box", () => {
  const html = '<body><header><nav><a href="/">Home</a></nav></header><section class="hero e-12ab"><h1>Gardens</h1></section><p>Open daily.</p></body>';
  const page = readPage(html, 'https://x.test/', {
    notices: ['Closed 24 to 27 December.', 'Open daily.'],
    backgrounds: [{ url: 'https://cdn.test/hero.jpg', selector: 'section.hero.e-12ab' }, { url: 'https://cdn.test/other.jpg', selector: 'div.gone' }],
  });
  assert.deepEqual(page.pieces.map((piece) => `${piece.region} ${piece.role} ${piece.text ?? piece.src}`), [
    'header notice Closed 24 to 27 December.',
    'header a Home',
    'main img https://cdn.test/hero.jpg',
    'main h1 Gardens',
    'main p Open daily.',
    'main img https://cdn.test/other.jpg',
  ], 'a notice the page as served already says is not added twice');
  assert.match(renderText(page, 'https://x.test/'), /--- header ---\n\[notice\] Closed 24 to 27 December\.\n/);
});

test("a line repeated within a page is kept: Sunday's \"Closed\" is not Monday's, and a page's own repeat stays", () => {
  const hours = [['dt', 'Monday'], ['dd', 'Closed'], ['dt', 'Tuesday'], ['dd', '9am - 5pm'], ['dt', 'Sunday'], ['dd', 'Closed']];
  const page = (path, own = []) => ({
    url: `https://a.test${path}`, title: path, description: '',
    pieces: [
      { role: 'h1', region: 'main', text: `Page ${path}` },
      ...own.map(([role, text]) => ({ role, region: 'main', text })),
      ...hours.map(([role, text]) => ({ role, region: 'footer', text })),
      { role: 'td', region: 'footer', text: 'Public holidays' }, { role: 'td', region: 'footer', text: 'Closed' },
    ],
    embeds: [], form: [], imageAlts: [], links: [],
  });
  // The services page has a price table of its own, two cells of which are the same.
  const pages = [page('/'), page('/a/'), page('/b/'), page('/services/', [['td', 'Cut'], ['td', '$40'], ['td', 'Colour'], ['td', '$40'], ['td', 'Closed']])];
  const shared = sharedLines(pages);
  const once = renderShared(pages, shared, 'https://a.test/');
  assert.match(once, /--- footer ---\n\[dt\] Monday\n\[dd\] Closed\n\[dt\] Tuesday\n\[dd\] 9am - 5pm\n\[dt\] Sunday\n\[dd\] Closed\n\[td\] Public holidays\n\[td\] Closed\n/);
  const own = renderText(pages[3], pages[3].url, shared);
  assert.match(own, /--- main ---\n\[h1\] Page \/services\/\n\[td\] Cut\n\[td\] \$40\n\[td\] Colour\n\[td\] \$40\n\[td\] Closed\n$/, "the page's own cells, repeats and all");
  const moved = [page('/'), page('/a/'), page('/b/'), { ...page('/c/'), pieces: page('/c/').pieces.map((piece) => (piece.text === '9am - 5pm' ? { ...piece, text: '10am - 2pm' } : piece)) }];
  const text = renderText(moved[3], moved[3].url, sharedLines(moved));
  assert.match(text, /--- footer ---\n\[dt\] Tuesday\n\[dd\] 10am - 2pm\n$/);
});

test('every size of one picture has one key: Duda and GoDaddy, Webflow, a query, a Wix transform, a CDN copy', () => {
  const same = (...addresses) => assert.equal(new Set(addresses.map(pictureKey)).size, 1, addresses.join(' '));
  same('https://lirp.cdn-website.com/ab12/dms3rep/multi/opt/Salon-Front-1920w.jpg', 'https://irp.cdn-website.com//ab12/dms3rep/multi/opt/Salon-Front-2880w.jpg', 'https://irp.cdn-website.com/ab12/dms3rep/multi/opt/Salon-Front-335w.jpg');
  same('https://cdn.webflow.test/5f/63ab_team-p-500.jpeg', 'https://cdn.webflow.test/5f/63ab_team-p-1080.jpeg', 'https://cdn.webflow.test/5f/63ab_team.jpeg');
  same('https://i0.wp.com/acme.test/wp-content/uploads/care.jpg?fit=410%2C460&ssl=1', 'https://acme.test/wp-content/uploads/care.jpg', 'https://www.acme.test/wp-content/uploads/care-1024x768.jpg');
  same('https://static.wixstatic.com/media/ab12_cd~mv2.png/v1/fill/w_600,h_230,al_c/ab12_cd~mv2.png', 'https://static.wixstatic.com/media/ab12_cd~mv2.png/v1/fill/w_161,h_87/Logo.png', 'https://static.wixstatic.com/media/ab12_cd~mv2.png');
  assert.notEqual(pictureKey('https://x.test/image.php?id=1'), pictureKey('https://x.test/image.php?id=2'), 'a query that names the picture stays');
  assert.notEqual(pictureKey('https://cdn.test/content/v1/a/1/image-asset.jpeg'), pictureKey('https://cdn.test/content/v1/a/2/image-asset.jpeg'), 'one name in two folders is two pictures');
  assert.equal(fileKey('salon-front-1920w.webp'), fileKey('salon-front.webp'));
  assert.notEqual(fileKey('care-2.webp'), fileKey('care.webp'), 'a second file of one name is not a size');
});

test('the logo someone confirmed is recorded, and is the logo every tool uses', () => {
  const logo = {
    best: { kind: 'image', src: 'https://static.wixstatic.com/media/ab_1~mv2.png/v1/fill/w_600/ab.png', file: 'ab-1-mv2.webp' },
    candidates: [
      { kind: 'image', src: 'https://x.test/partner.png', file: 'partner.webp' },
      { kind: 'image', src: 'https://static.wixstatic.com/media/ab_1~mv2.png/v1/fill/w_600/ab.png', file: 'ab-1-mv2.webp' },
      { kind: 'icon', src: 'https://x.test/favicon.ico' },
    ],
  };
  assert.deepEqual(logoOf(logo), { file: 'ab-1-mv2.webp', src: logo.best.src, confirmed: false });
  const two = chooseLogo(logo, '2', { today: '2026-01-07' });
  assert.deepEqual(two.chosen, { kind: 'image', file: 'ab-1-mv2.webp', src: logo.best.src, from: 'candidate 2', confirmed: '2026-01-07' });
  assert.deepEqual(logoOf(chooseLogo(logo, 'capture/images/wordmark.png', { hasFile: (file) => file === 'wordmark.png' })), { file: 'wordmark.png', src: null, confirmed: true });
  assert.equal(logoOf(chooseLogo(logo, 'none')), null, 'a site with no logo image has none to keep out of its photos');
  assert.throws(() => chooseLogo(logo, '3'), /candidate 3 was not saved/);
  assert.throws(() => chooseLogo(logo, '9'), /no candidate 9/);
  assert.throws(() => chooseLogo(logo, '../secret.png', { hasFile: () => true }), /no \.\.\/secret\.png/);
});

test('the logo is one candidate at whatever size each part of the page asks for it', () => {
  const html = `<html><head><script type="application/ld+json">{"logo":"https://static.wixstatic.com/media/ab_1~mv2.png"}</script></head><body>
    <header><a href="/"><img src="https://static.wixstatic.com/media/ab_1~mv2.png/v1/fill/w_161,h_87/Logo.png" alt="Acme"></a></header></body></html>`;
  const found = logoCandidates(cheerioLoad(html), 'https://x.test/', 'https://x.test');
  assert.equal(found.filter((candidate) => candidate.kind === 'image').length, 1);
});

test("the site's colours are read from its drawn pages, the home page counting double", () => {
  const page = (header, button, extra = {}) => tidyReading({
    url: 'https://x.test/', colours: { page: '#ffffff', text: '#222222', header: { ground: header, text: '#ffffff' }, footer: { ground: '#111111', text: '#eeeeee' },
      buttons: [[button, '#ffffff', 3]], links: [['#0a7f6f', 5]], headings: [['#1e295c', 2]], grounds: [['#ffffff', 900], ['#f4efe6', 100]], ...extra },
  });
  const colours = siteColours([page('#1e295c', '#e8a33d'), page('#ffffff', '#1e295c'), page('#1e295c', '#e8a33d')]);
  assert.deepEqual([colours.pages, colours.header, colours.footer, colours.text], [3, { ground: '#1e295c', text: '#ffffff' }, { ground: '#111111', text: '#eeeeee' }, '#222222']);
  assert.deepEqual(colours.buttons.map((entry) => [entry.ground, entry.text, entry.share]), [['#e8a33d', '#ffffff', 0.75], ['#1e295c', '#ffffff', 0.25]]);
  assert.deepEqual(colours.grounds.map((entry) => entry.colour), ['#ffffff', '#f4efe6']);
  assert.equal(tidyReading({ colours: { page: 'red; } body { x', buttons: [['#fff', 1]] } }).colours.page, null, 'what the page hands back is checked');
});
