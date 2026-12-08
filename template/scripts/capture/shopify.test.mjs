import assert from 'node:assert/strict';
import { test } from 'node:test';

import { descriptionText, feedList, money, readCollection, readFeed, readProduct, summarise } from './shopify.mjs';

/* An invented product, in the feed's own shape. */
const GUITAR = {
  id: 11,
  title: ' Example  Dreadnought Acoustic ',
  handle: 'example-dreadnought-acoustic',
  body_html: '<p>Solid spruce top.</p><ul><li>Scale: 650mm</li><li>Case included</li></ul><table><tr><th>Top</th><td>Spruce</td></tr></table><script>alert(1)</script>',
  vendor: 'Example Guitars',
  product_type: 'Acoustic Guitars',
  tags: ['acoustic', ' left-handed '],
  published_at: '2026-01-05T10:00:00+08:00',
  updated_at: '2026-11-30T09:00:00+08:00',
  options: [{ name: 'Finish', position: 1, values: ['Natural', 'Sunburst'] }],
  variants: [
    { id: 1, title: 'Natural', option1: 'Natural', option2: null, option3: null, sku: 'EX-1N', price: '899.00', compare_at_price: '999.00', available: true, featured_image: { src: 'https://cdn.example.test/n.jpg' } },
    { id: 2, title: 'Sunburst', option1: 'Sunburst', option2: null, option3: null, sku: '', price: '949.00', compare_at_price: '949.00', available: false, featured_image: null },
  ],
  images: [{ src: 'https://cdn.example.test/n.jpg', width: 1200, height: 1600 }, { src: '' }],
};

const PICK = {
  id: 12,
  title: 'Example Pick',
  handle: 'example-pick',
  body_html: null,
  vendor: '',
  product_type: '',
  tags: 'picks, accessories',
  options: [{ name: 'Title', position: 1, values: ['Default Title'] }],
  variants: [{ id: 3, title: 'Default Title', option1: 'Default Title', sku: 'PK', price: 1.5, compare_at_price: null, available: false }],
  images: [],
};

test('a product keeps its choices, prices and stock', () => {
  const product = readProduct(GUITAR);
  assert.equal(product.title, 'Example Dreadnought Acoustic');
  assert.deepEqual(product.tags, ['acoustic', 'left-handed']);
  assert.deepEqual(product.options, [{ name: 'Finish', values: ['Natural', 'Sunburst'] }]);
  assert.deepEqual(product.price, { min: '899.00', max: '949.00' });
  // A "was" price equal to the price is not a saving.
  assert.deepEqual(product.compareAt, { min: '999.00', max: '999.00' });
  assert.equal(product.variants[1].compareAt, null);
  assert.equal(product.variants[1].sku, null);
  assert.equal(product.available, true);
  assert.equal(product.images.length, 1);
  assert.equal(product.variants[0].image, 'https://cdn.example.test/n.jpg');
});

test('a product with nothing to choose has no options', () => {
  const product = readProduct(PICK);
  assert.deepEqual(product.options, []);
  assert.equal(product.variants[0].title, null);
  assert.deepEqual(product.variants[0].options, []);
  assert.deepEqual(product.price, { min: '1.50', max: '1.50' });
  assert.equal(product.compareAt, null);
  assert.equal(product.available, false);
  assert.deepEqual(product.tags, ['picks', 'accessories']);
  assert.equal(product.vendor, null);
  assert.equal(product.description, '');
});

test('stock the feed does not state is unknown, not sold out', () => {
  const product = readProduct({ ...PICK, variants: [{ id: 3, title: 'Default Title', price: '2.00' }] });
  assert.equal(product.available, null);
});

test('a description is read for its words, a line each, and its scripts are dropped', () => {
  assert.equal(descriptionText(GUITAR.body_html), 'Solid spruce top.\nScale: 650mm\nCase included\nTop | Spruce');
  assert.equal(descriptionText('One<br>Two &amp; three'), 'One\nTwo & three');
  assert.equal(descriptionText(null), '');
});

test('money is two decimals or nothing', () => {
  assert.equal(money('1299'), '1299.00');
  assert.equal(money(0), '0.00');
  assert.equal(money(''), null);
  assert.equal(money('call us'), null);
});

test('a collection waits for its members', () => {
  const collection = readCollection({ id: 5, handle: 'acoustic-guitars', title: 'Acoustic Guitars', description: '<p>Steel and nylon.</p>', products_count: 42, image: { src: 'https://cdn.example.test/c.jpg', alt: 'A wall of guitars' } });
  assert.equal(collection.description, 'Steel and nylon.');
  assert.equal(collection.count, 42);
  assert.equal(collection.image.alt, 'A wall of guitars');
  assert.equal(collection.products, null);
});

test('only a list under the right name is the feed', () => {
  assert.deepEqual(feedList(Buffer.from('{"products":[{"id":1}]}'), 'products'), [{ id: 1 }]);
  assert.equal(feedList(Buffer.from('{"products":"none"}'), 'products'), null);
  assert.equal(feedList(Buffer.from('<html>Enter store using password</html>'), 'products'), null);
});

test('a feed is read until a page comes back short', async () => {
  const pages = [[1, 2, 3], [4, 5, 6], [7]];
  const whole = await readFeed(async (n) => pages[n - 1] ?? [], { pageSize: 3 });
  assert.deepEqual(whole, { items: [1, 2, 3, 4, 5, 6, 7], complete: true });
  // A last page that is exactly full is followed by an empty one.
  const even = await readFeed(async (n) => [[1, 2], [3, 4]][n - 1] ?? [], { pageSize: 2 });
  assert.deepEqual(even, { items: [1, 2, 3, 4], complete: true });
});

test('a feed that stops part way keeps what it read and says so', async () => {
  const broken = await readFeed(async (n) => (n === 1 ? [1, 2] : null), { pageSize: 2 });
  assert.deepEqual(broken, { items: [1, 2], complete: false, stoppedAt: 2 });
  const capped = await readFeed(async () => [1, 2], { pageSize: 2, maxItems: 4 });
  assert.equal(capped.complete, false);
  assert.equal(capped.items.length, 4);
});

test('a shop is summed up for the plan', () => {
  const s = summarise([readProduct(GUITAR), readProduct(PICK)], [readCollection({ handle: 'a', title: 'A', products_count: 0 })]);
  assert.equal(s.products, 2);
  assert.equal(s.inStock, 1);
  assert.equal(s.soldOut, 1);
  assert.equal(s.onSale, 1);
  assert.equal(s.withChoices, 1);
  assert.equal(s.noImage, 1);
  assert.equal(s.priceMin, '1.50');
  assert.equal(s.priceMax, '949.00');
  assert.deepEqual(s.vendors, [['Example Guitars', 1]]);
  assert.equal(s.emptyCollections, 1);
});
