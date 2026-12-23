// The Chrome snippets' 'boxes' modes, feed.js 'fetch' and each one's answer to an unknown mode (references/gbp/place.js, feed.js), run in node on a small fake page: each file
// stored as its header says, then called by its one line, as the profile and rivals steps call it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const gbp = join(dirname(fileURLToPath(import.meta.url)), '..', 'references', 'gbp');
const source = (name) => readFileSync(join(gbp, name), 'utf8');

// Enough of a selector for the snippets: tag, [attr], [attr=v], [attr^=v], [attr*=v], comma lists.
const matches = (el, selector) => selector.split(',').some((part) => {
  const [, tag, attrs] = part.trim().match(/^([a-z0-9]*)(.*)$/);
  if (tag && el.tag !== tag) return false;
  return [...attrs.matchAll(/\[([\w-]+)(?:([\^*]?=)"?([^"\]]*)"?)?\]/g)].every(([, name, op, want]) => {
    const have = el.getAttribute(name);
    if (have === null) return false;
    return !op || (op === '=' ? have === want : op === '^=' ? have.startsWith(want) : have.includes(want));
  });
});

class El {
  constructor(tag, attrs = {}, box = null, text = '', children = []) {
    Object.assign(this, { tag, attrs, box, text, children, parentElement: null, scrollTop: 0, scrollHeight: 0, clientHeight: 0 });
    for (const child of children) child.parentElement = this;
  }
  getAttribute(name) { return name in this.attrs ? this.attrs[name] : null; }
  getBoundingClientRect() {
    const [left, top, right, bottom] = this.box || [0, 0, 0, 0];
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }
  get innerText() { return [this.text, ...this.children.map((child) => child.innerText)].filter(Boolean).join('\n'); }
  descendants() { return this.children.flatMap((child) => [child, ...child.descendants()]); }
  querySelectorAll(selector) { return this.descendants().filter((el) => matches(el, selector)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  closest(selector) { for (let el = this; el; el = el.parentElement) if (matches(el, selector)) return el; return null; }
  contains(other) { for (let el = other; el; el = el.parentElement) if (el === this) return true; return false; }
}
const el = (tag, attrs, box, text, children) => new El(tag, attrs, box, text, children);

function page(body) {
  const store = {};
  const root = el('body', {}, [0, 0, 1400, 800], '', [body]);
  const ctx = {
    innerWidth: 1400, innerHeight: 800, document: { body: root, title: 'Maps', querySelector: (s) => root.querySelector(s), querySelectorAll: (s) => root.querySelectorAll(s) },
    localStorage: { setItem: (k, v) => { store[k] = String(v); }, getItem: (k) => (k in store ? store[k] : null) },
    location: { href: 'https://www.google.com/maps/search/plumber', pathname: '/maps/search/plumber' },
    performance: { now: () => 20000 }, setInterval: () => 1, clearInterval: () => {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  return { ctx, store, run: (code) => vm.runInContext(code, ctx) };
}
const call = (name, args) => `(0,eval)('(' + localStorage.getItem('gbp_${name}') + ')')(${args})`;

const placePanel = (extra = []) => {
  const scroller = el('div', {}, [72, 0, 480, 800], '', [
    el('button', { 'aria-label': 'Photo of Harbour Taps' }, [72, 0, 480, 250], '', [el('img', {}, [72, 0, 480, 250])]),
    el('h1', {}, [96, 260, 400, 300], 'Harbour Taps'),
    el('span', { role: 'img', 'aria-label': ' 4.8 stars ' }, [130, 305, 200, 320]),
    el('button', { jsaction: 'pane.rating.category' }, [96, 325, 200, 345], 'Plumber'),
    el('button', { 'data-item-id': 'address' }, [72, 400, 480, 450], '1 Quay St'),
    el('div', { jsaction: 'pane.openhours.x.dropdown' }, [72, 450, 480, 500], 'Open'),
    el('a', { 'data-item-id': 'authority' }, [72, 500, 480, 550], 'harbourtaps.example'),
    el('button', { 'data-item-id': 'phone:tel:0400000000' }, [72, 780, 480, 830], '0400 000 000'),
    ...extra,
  ]);
  Object.assign(scroller, { scrollHeight: 2000, clientHeight: 800 });
  return el('div', { role: 'main', 'aria-label': 'Harbour Taps' }, [72, 0, 480, 800], '', [scroller]);
};

test('place.js stores itself and its boxes give the panel, its rows and the details', () => {
  const { run, store } = page(placePanel());
  run(source('place.js'));
  assert.match(store.gbp_place, /^function gbpPlace\(MODE, FROM, FRAME\)/);
  const out = run(call('place', "'boxes'"));
  assert.equal(out[0], 'viewport 1400x800');
  assert.equal(out[1], "maps-panel [66, 0, 486, 800] (cut at the window's edge)");
  assert.deepEqual(JSON.parse(out[2].slice('rows '.length)), {
    photo: [72, 0, 480, 250], name: [72, 260, 480, 300], rating: [72, 305, 480, 320], category: [72, 325, 480, 345],
    address: [72, 400, 480, 450], hours: [72, 450, 480, 500], website: [72, 500, 480, 550], phone: [72, 780, 480, 800],
  });
  assert.equal(out[3], "maps-details [66, 394, 486, 800] (cut at the window's edge)");
  assert.match(out[4], /^hours-list: not open/);
  assert.equal(out[5], 'reviews: not on this tab');
});

test('place.js boxes scale to a screenshot frame, and name the rows not shown', () => {
  const panel = placePanel();
  panel.children[0].children = panel.children[0].children.filter((child) => child.attrs['data-item-id'] !== 'authority');
  const { run } = page(panel);
  run(source('place.js'));
  const out = run(call('place', "'boxes', '', 700"));
  assert.equal(out[0], 'viewport 1400x800; boxes scaled by 0.500 to the frame');
  assert.match(out[2], /"phone":\[36,390,240,400\]\}; website not found$/);
});

test('place.js boxes find the opened hours, the ratings with the first reviews, and one reviewer\'s review', () => {
  const review = (name, box) => el('div', { 'data-review-id': name, 'aria-label': name }, box, name, [el('button', { 'data-review-id': name }, box)]);
  const summary = el('div', {}, [96, 120, 460, 260], '4.8', [
    el('table', {}, [96, 120, 300, 260], '', [5, 4, 3, 2, 1].map((n, i) => el('tr', { 'aria-label': `${n} stars, ${n * 3} reviews` }, [96, 120 + i * 28, 300, 148 + i * 28]))),
  ]);
  const { run } = page(placePanel([
    el('table', {}, [96, 560, 460, 740], 'Monday 9 am–5 pm\nSunday Closed'),
    summary,
    review('Sam Kerr', [72, 270, 480, 420]), review('Lee Wu', [72, 420, 480, 600]), review('Ann Bo', [72, 600, 480, 900]),
  ]));
  run(source('place.js'));
  const out = run(call('place', "'boxes', 'sam'"));
  assert.equal(out.find((l) => l.startsWith('hours-list')), 'hours-list [88, 552, 468, 748]');
  assert.equal(out.find((l) => l.startsWith('reviews')), 'reviews [66, 114, 486, 606]');
  assert.equal(out.at(-1), 'review [66, 264, 486, 426]');
  assert.equal(run(call('place', "'boxes', 'Zed'")).at(-1), 'review: no loaded review by Zed');
});

test('feed.js boxes scroll to the first unpaid row and give it and the 3 below', () => {
  const rows = [['Ad Co\nSponsored', 120], ['Harbour Taps', 240], ['Quay Plumbing', 360], ['Bay Drains', 480], ['Cove Pipes', 600], ['Reef Gas', 720]];
  const feed = el('div', { role: 'feed' }, [72, 120, 480, 800], '', rows.map(([text, top]) => el('div', { role: 'article' }, [72, top, 480, top + 120], text)));
  const { run, store } = page(el('div', { role: 'main' }, [72, 0, 480, 800], '', [feed]));
  assert.equal(run(source('feed.js')), 'stored as localStorage.gbp_feed');
  assert.match(store.gbp_feed, /MODE === 'boxes'/);
  const out = [...run(call('feed', "'boxes'"))];
  assert.equal(feed.scrollTop, 120);
  assert.deepEqual(out, [
    'viewport 1400x800', 'results [72, 234, 480, 726] (4 rows)',
    'row 1 [72, 240, 480, 360]', 'row 2 [72, 360, 480, 480]', 'row 3 [72, 480, 480, 600]', 'row 4 [72, 600, 480, 720]',
  ]);
});

test('feed.js boxes say so where no results list shows', () => {
  const { run } = page(el('div', { role: 'main' }, [72, 0, 480, 800]));
  run(source('feed.js'));
  assert.equal(run(call('feed', "'boxes'")), 'no unpaid results rows on this page');
});

test('feed.js read says so first where Maps opened one listing in place of a list', () => {
  const { run } = page(placePanel());
  run(source('feed.js'));
  assert.equal(run(call('feed', "'read', 'harbour'"))[0], 'no results list: Maps opened one listing, Harbour Taps (the business)');
  assert.equal(run(call('feed', "'read', 'quay'"))[0], 'no results list: Maps opened one listing, Harbour Taps', 'another business: not marked');
  const list = page(el('div', { role: 'main' }, [72, 0, 480, 800], '', [el('h1', {}, [72, 0, 480, 40], 'Results'), el('div', { role: 'feed' }, [72, 40, 480, 800])]));
  list.run(source('feed.js'));
  assert.match(list.run(call('feed', "'read'"))[0], /^feed: /, 'a results list: no such line');
});

test('place.js boxes lift an opened hours list that runs below the window into view', () => {
  const panel = placePanel([el('table', {}, [96, 700, 460, 900], 'Monday 9 am–5 pm\nSunday Closed')]);
  const { run } = page(panel);
  run(source('place.js'));
  run(call('place', "'boxes'"));
  assert.equal(panel.children[0].scrollTop, 610);
});

// A results list, and a hidden frame whose place record is the ftid's in `records` (none: it never loads).
function feedWithFrame(records, frameText = '') {
  const row = (name, ftid) => {
    const link = el('a', { href: `/maps/place/x/data=!1s${ftid}` });
    link.href = `https://www.google.com/maps/place/x/data=!4m7!3m6!1s${ftid}!8m2`;
    return el('div', { role: 'article' }, [72, 0, 480, 100], name, ftid ? [link] : []);
  };
  const feed = el('div', { role: 'feed' }, [72, 120, 480, 800], '', [
    row('Ad Co\nSponsored', '0x1:0xa'), row('Harbour Taps', '0x1:0xb'), row('Quay Plumbing', '0x1:0xc'),
    row('Bay Drains', null), row('Cove Pipes', '0x1:0xd'), row('Reef Gas', '0x1:0xe'),
  ]);
  const { ctx, run } = page(el('div', { role: 'main' }, [72, 0, 480, 800], '', [feed]));
  const frame = { style: {}, setAttribute() {}, removed: false, remove() { this.removed = true; } };
  Object.defineProperty(frame, 'src', {
    set(url) {
      const ftid = url.match(/1s(0x[0-9a-f]+:0x[0-9a-f]+)/)[1];
      frame.contentDocument = { body: { innerText: frameText } };
      frame.contentWindow = {
        location: { pathname: '/maps/place/x' },
        eval: () => () => (records[ftid] ? [JSON.stringify({ name: records[ftid], ftid })] : ['no place record yet']),
      };
    },
  });
  ctx.setTimeout = (ok) => queueMicrotask(ok);
  ctx.document.createElement = () => frame;
  ctx.document.body.appendChild = () => frame;
  ctx.localStorage.setItem('gbp_place', 'function () {}');
  run(source('feed.js'));
  return { run, frame };
}

test('feed.js fetch reads the top unpaid rows in a hidden frame, the business left out, and marks the rest', async () => {
  const { run, frame } = feedWithFrame({ '0x1:0xc': 'Quay Plumbing', '0x1:0xe': 'Reef Gas' });
  const out = [...await run(call('feed', "'fetch', 'harbour', 4"))];
  assert.deepEqual(out, [
    'fetch: 2 of 4 read; read each MANUAL one by hand',
    '2. {"name":"Quay Plumbing","ftid":"0x1:0xc"}',
    '3. MANUAL Bay Drains (no ftid): open it from the list',
    '4. MANUAL Cove Pipes 0x1:0xd: no record in the frame in 12 s',
    '5. {"name":"Reef Gas","ftid":"0x1:0xe"}',
  ]);
  assert.equal(frame.removed, true);
  assert.deepEqual([...await run(call('feed', "'fetch', 'harbour', 4"))], out);
});

test('feed.js fetch stops at a block and fetches nothing more', async () => {
  const { run } = feedWithFrame({}, 'Our systems have detected unusual traffic');
  const out = [...await run(call('feed', "'fetch', 'harbour', 2"))];
  assert.equal(out[0], 'fetch: 0 of 2 read; read each MANUAL one by hand');
  assert.match(out[1], /^BLOCK at Quay Plumbing: .*chrome\.md/);
  assert.deepEqual(out.slice(2), ['2. MANUAL Quay Plumbing 0x1:0xc: not fetched after the stop', '3. MANUAL Bay Drains (no ftid): open it from the list']);
});

test('feed.js fetch asks for place.js where it isn\'t stored', () => {
  const { run } = page(el('div', { role: 'main' }, [72, 0, 480, 800]));
  run(source('feed.js'));
  assert.equal(run(call('feed', "'fetch'")), 'place.js is not stored: paste it, then run fetch again');
});

test('the boxes one-liners are in each snippet\'s header', () => {
  assert.match(source('place.js'), /^\/\/ {3}\(0,eval\)\('\(' \+ localStorage\.getItem\('gbp_place'\) \+ '\)'\)\('boxes'\)/m);
  assert.match(source('feed.js'), /^\/\/ {3}\(0,eval\)\('\(' \+ localStorage\.getItem\('gbp_feed'\) \+ '\)'\)\('boxes'\)/m);
});

test('each snippet answers "unknown mode" for a mode it lacks, and knows every mode its header calls', () => {
  for (const name of ['place', 'feed', 'panel', 'reviews']) {
    const text = source(`${name}.js`);
    const known = JSON.parse(text.match(/if \((\[[^\]]*\])\.indexOf\(MODE\) < 0\)/)[1].replace(/'/g, '"'));
    const called = [...text.matchAll(new RegExp(`^//.*getItem\\('gbp_${name}'\\) \\+ '\\)'\\)\\('(\\w+)'`, 'gm'))].map((m) => m[1]);
    assert.ok(called.length, `${name}.js: no calls in its header`);
    assert.deepEqual([...new Set(called)].filter((mode) => !known.includes(mode)), [], `${name}.js`);
    const { run } = page(el('div', { role: 'main' }, [72, 0, 480, 800]));
    run(text);
    assert.equal(run(call(name, "'nope'")), `unknown mode nope: paste ${name}.js again`);
  }
});
