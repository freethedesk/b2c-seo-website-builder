import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { CREDIT, countryOf, km, nearestAreas, optionOf, parseAt, pinIn, placesIn } from './nearest-areas.mjs';

const script = fileURLToPath(new URL('./nearest-areas.mjs', import.meta.url));
const shop = { lat: -31.9, lng: 115.8 };
/** A place this many km north of the shop (a degree of latitude is about 111.2 km). */
const north = (distance) => ({ lat: shop.lat + distance / 111.195, lng: shop.lng });
const node = (name, distance, place = 'suburb') => ({ type: 'node', ...north(distance), lon: north(distance).lng, tags: { name, place } });
const OVERPASS = {
  elements: [
    node('Homeport', 0.5), node('Northbay', 1.2), node('Eastvale', 2), node('Westhaven', 2.5), node('Sampleton', 3), node('Demo Heights', 4),
    node('Testville', 5), node('Mockford', 6), node('Placeholder Park', 7), node('Illustration Bay', 8), node('Farfield', 40, 'town'),
    node('Northbay', 60), // A second place of the name, further off: the nearer is taken.
    { type: 'node', lat: -31.95, lon: 115.85, tags: { place: 'suburb' } }, // No name.
  ],
};
const gbp = 'name: Example Panels\naddress: 1 Example Street, Homeport WA 6000\nreviews: https://www.google.com/maps/place/Example/@-31.91,115.81,17z/data=!3d-31.9!4d115.8!16s?hl=en\n';
const claimed = ['Northbay', 'Eastvale', 'Westhaven', 'Sampleton', 'Demo Heights', 'Testville', 'Mockford', 'Placeholder Park', 'Illustration Bay', 'Farfield', 'Outer Reach', 'Nowhere Flats'].map((name) => ({ name, source: 'https://www.example.com/areas/' }));
const area = { base: 'Homeport', within: 'WA', claimed };

/** Answers by address; anything else fails the test. */
function osm(answers) {
  const asked = [];
  const ask = async (url, form) => {
    asked.push(form ? `${url} ${form.data}` : url);
    for (const [part, answer] of Object.entries(answers)) if (url.includes(part)) return typeof answer === 'function' ? answer(url) : answer;
    throw new Error(`unexpected request: ${url}`);
  };
  return { ask, asked };
}
const nominatim = (url) => (new URL(url).searchParams.get('q') === 'Outer Reach, WA' ? [{ lat: String(north(30).lat), lon: '115.8', addresstype: 'suburb' }, { lat: '-20', lon: '120', addresstype: 'suburb' }] : []);
const ranked = (options) => nearestAreas({ area, region: 'au', gbp, pause: async () => {}, retry: async () => {}, ...options });

test("the base comes first, then the nearest claimed suburbs, ten in all; a suburb OpenStreetMap lacks is unplaced, never guessed", async () => {
  const { ask, asked } = osm({ 'overpass-api.de': OVERPASS, 'nominatim.openstreetmap.org': nominatim });
  const cache = {};
  const result = await ranked({ ask, cache });
  assert.equal(result.ranked, true);
  assert.deepEqual(result.origin, { ...shop, from: "capture/gbp.txt: the Google profile's pin" });
  assert.deepEqual(result.named, ['Homeport', 'Northbay', 'Eastvale', 'Westhaven', 'Sampleton', 'Demo Heights', 'Testville', 'Mockford', 'Placeholder Park', 'Illustration Bay']);
  assert.deepEqual(result.suburbs.map((row) => [row.name, row.km]).slice(0, 3), [['Homeport', 0.5], ['Northbay', 1.2], ['Eastvale', 2]]);
  assert.deepEqual(result.suburbs.slice(-2).map((row) => [row.name, row.km, row.named, row.found]), [['Outer Reach', 30, false, 'Nominatim, suburb'], ['Farfield', 40, false, 'Overpass, place=town']]);
  assert.deepEqual(result.unplaced, [{ name: 'Nowhere Flats', source: 'https://www.example.com/areas/', why: 'OpenStreetMap has no place of that name' }]);
  assert.equal(result.credit, CREDIT);
  assert.equal(asked.length, 3, 'one Overpass query, and Nominatim only for the two it missed');
  assert.match(asked[0], /around:80000,-31\.90000,115\.80000/);
  assert.match(asked[1], /countrycodes=au/);
  // Cached: a rerun sends nothing.
  const again = osm({});
  assert.deepEqual((await ranked({ ask: again.ask, cache })).named, result.named);
  assert.equal(again.asked.length, 0);
  assert.deepEqual((await ranked({ ask: again.ask, cache, keep: 4 })).named, ['Homeport', 'Northbay', 'Eastvale', 'Westhaven']);
  // A name OpenStreetMap knows by another is that place, named once.
  const alias = await ranked({ ask: again.ask, cache, keep: 3, area: { base: 'Homeport', within: 'WA', claimed: [{ name: 'Homeport Centre', lookup: 'Homeport', source: 'x' }, { name: 'Northbay', source: 'x' }] } });
  assert.deepEqual(alias.named, ['Homeport', 'Northbay', 'Eastvale']);
  assert.deepEqual(alias.suburbs.map((row) => [row.name, row.named, row.stated]), [['Homeport', true, true], ['Homeport Centre', false, true], ['Northbay', true, true], ['Eastvale', true, false]]);
  // A place the region's own words name ("from Northbay to Farfield") is not named again: the next nearest is.
  const region = await ranked({ ask: again.ask, cache, keep: 4, area: { ...area, region: [{ claim: 'from Northbay to Farfield', source: 'x' }] } });
  assert.deepEqual(region.named, ['Homeport', 'Eastvale', 'Westhaven', 'Sampleton']);
  assert.ok(region.notes.some((note) => note.includes('Northbay, Farfield')));
});

test("the profile's pin, else its map's centre; --at, the country and the distance", () => {
  assert.deepEqual(pinIn(gbp), { ...shop, how: 'pin' });
  assert.deepEqual(pinIn('https://www.google.com/maps/place/Example/@-31.91,115.81,17z'), { lat: -31.91, lng: 115.81, how: 'centre' });
  assert.equal(pinIn('address: 1 Example Street'), null);
  assert.equal(pinIn('@95,200'), null);
  assert.deepEqual(parseAt('-31.95, 115.86'), { lat: -31.95, lng: 115.86 });
  assert.equal(parseAt('Perth'), null);
  assert.deepEqual(['au', 'uk', 'eu', 'nz', ''].map(countryOf), ['au', 'gb', '', 'nz', '']);
  assert.equal(Math.round(km(shop, north(10)) * 10) / 10, 10);
});

test('with no pin the street address is looked up; with no address, the suburb it is based in', async () => {
  const noPin = 'name: Example Panels\naddress: 1 Example Street, Homeport WA 6000\n';
  const street = osm({ 'overpass-api.de': OVERPASS, 'q=1+Example+Street': [{ lat: '-31.9', lon: '115.8', addresstype: 'building' }], 'nominatim.openstreetmap.org': nominatim });
  const found = await ranked({ gbp: noPin, ask: street.ask });
  assert.equal(found.origin.from, 'the address "1 Example Street, Homeport WA 6000", found by Nominatim');
  assert.equal(found.named.length, 10);

  const based = osm({ 'overpass-api.de': OVERPASS, 'q=Homeport%2C+WA': [{ lat: '-31.9', lon: '115.8', addresstype: 'suburb' }], 'nominatim.openstreetmap.org': nominatim });
  const mobile = await ranked({ gbp: '', ask: based.ask });
  assert.equal(mobile.origin.from, 'the suburb it says it is based in, Homeport, found by Nominatim');
});

test('a mobile business with no pin, address or base: nothing is ranked or sent, and it says to name the region', async () => {
  const { ask, asked } = osm({});
  const result = await nearestAreas({ area: { claimed }, gbp: '', ask, pause: async () => {} });
  assert.equal(result.ranked, false);
  assert.match(result.why, /^No location.*name the business's stated region, with no suburbs/);
  assert.equal(result.unplaced.length, claimed.length);
  assert.equal(asked.length, 0);
});

test('offline: a clear reason, nothing ranked, and the plan goes on with the stated region', async () => {
  const ask = async () => {
    throw new Error('ENOTFOUND');
  };
  const result = await ranked({ ask });
  assert.equal(result.ranked, false);
  assert.equal(result.offline, true);
  assert.deepEqual(result.named, []);
  assert.match(result.why, /^OpenStreetMap could not be reached \(overpass-api\.de: ENOTFOUND, twice\).*stated region/);
});

test('Overpass down: asked once more after a wait, then a loud failure, never a short list', async () => {
  let waits = 0;
  const retry = async () => {
    waits += 1;
  };
  const down = osm({ 'overpass-api.de': () => { throw new Error('status 502'); }, 'nominatim.openstreetmap.org': nominatim });
  const result = await ranked({ ask: down.ask, retry });
  assert.equal(waits, 1);
  assert.equal(down.asked.filter((line) => line.includes('overpass-api.de')).length, 2, 'asked twice, no more');
  assert.equal(result.ranked, false);
  assert.equal(result.offline, true);
  assert.deepEqual(result.named, []);
  assert.equal(result.error, 'overpass-api.de: status 502, twice');
  assert.match(result.why, /^OpenStreetMap could not be reached \(overpass-api\.de: status 502, twice\)/);
  // Busy once, then answering: ranked as ever.
  let calls = 0;
  const flaky = osm({ 'overpass-api.de': () => (calls++ ? OVERPASS : (() => { throw new Error('status 504'); })()), 'nominatim.openstreetmap.org': nominatim });
  const again = await ranked({ ask: flaky.ask, retry });
  assert.equal(again.ranked, true);
  assert.equal(again.named.length, 10);
  assert.match(again.notes[0], /^Overpass failed \(overpass-api\.de: status 504\): asked once more/);
});

test('exactly ten stated: those, nearest first, and no other', async () => {
  const { ask } = osm({ 'overpass-api.de': OVERPASS });
  const result = await ranked({ ask, area: { base: 'Homeport', within: 'WA', claimed: [{ name: 'Homeport', source: 'x' }, ...claimed.slice(0, 9)] } });
  assert.deepEqual(result.named, ['Homeport', 'Northbay', 'Eastvale', 'Westhaven', 'Sampleton', 'Demo Heights', 'Testville', 'Mockford', 'Placeholder Park', 'Illustration Bay']);
  assert.ok(result.suburbs.every((row) => row.stated));
});

test('fewer than ten stated: those nearest first, then the nearest others to ten; none for project places only', async () => {
  const { ask } = osm({ 'overpass-api.de': OVERPASS });
  const few = { base: 'Homeport', within: 'WA', claimed: [{ name: 'Westhaven', source: 'x' }, { name: 'Northbay', source: 'x' }] };
  const result = await ranked({ ask, area: few });
  assert.deepEqual(result.named, ['Homeport', 'Northbay', 'Westhaven', 'Eastvale', 'Sampleton', 'Demo Heights', 'Testville', 'Mockford', 'Placeholder Park', 'Illustration Bay']);
  assert.deepEqual(result.suburbs.slice(2, 4).map((row) => [row.name, row.source, row.km, row.stated]), [['Westhaven', 'x', 2.5, true], ['Eastvale', 'nearest', 2, false]]);
  assert.match(result.notes.at(-1), /^2 suburbs stated, fewer than 10: the nearest 7 others fill the rest/);
  // None stated, a region only: the base and the nearest nine, less any the region's words name.
  const region = await ranked({ ask, area: { base: 'Homeport', within: 'WA', region: [{ claim: 'Eastvale and the northern suburbs', source: 'gbp' }], claimed: [] } });
  assert.deepEqual(region.named, ['Homeport', 'Northbay', 'Westhaven', 'Sampleton', 'Demo Heights', 'Testville', 'Mockford', 'Placeholder Park', 'Illustration Bay', 'Farfield']);
  // Project places only: never filled, as that would say it worked where it has not.
  assert.deepEqual((await ranked({ ask, area: { ...few, states: 'projects' } })).named, ['Homeport', 'Northbay', 'Westhaven']);
});

test('the command reads the plan and the capture, writes capture/areas.json, and sends nothing when cached', () => {
  const project = mkdtempSync(join(tmpdir(), 'areas-'));
  mkdirSync(join(project, 'capture'));
  writeFileSync(join(project, 'plan.json'), JSON.stringify({ region: 'au', serviceArea: { ...area, claimed: claimed.slice(0, 9) } }));
  writeFileSync(join(project, 'capture/gbp.txt'), gbp);
  const answers = { 'overpass:-31.9000,115.8000,80000': placesIn(OVERPASS) };
  writeFileSync(join(project, 'capture/osm-cache.json'), JSON.stringify({ credit: CREDIT, answers }));
  const out = execFileSync(process.execPath, [script, '--project', project], { encoding: 'utf8' });
  assert.match(out, /named 10: Homeport, Northbay, .*Illustration Bay -> capture\/areas\.json/);
  const written = JSON.parse(readFileSync(join(project, 'capture/areas.json'), 'utf8'));
  assert.equal(written.named.length, 10);
  assert.match(execFileSync(process.execPath, [script, '--help'], { encoding: 'utf8' }), /^usage: npm run -s areas/);
  // --at=<lat,lng> is --at <lat,lng>: the place given, not the profile's pin.
  for (const at of [['--at=-31.9,115.8'], ['--at', '-31.9,115.8']]) {
    execFileSync(process.execPath, [script, '--project', project, ...at], { encoding: 'utf8' });
    assert.equal(JSON.parse(readFileSync(join(project, 'capture/areas.json'), 'utf8')).origin.from, 'given (--at)');
  }
  rmSync(project, { recursive: true, force: true });
});

test("the profile audit's run: up to 20, from the profile's pin, in the audit's own folder", async () => {
  const { ask } = osm({ 'overpass-api.de': OVERPASS, 'nominatim.openstreetmap.org': nominatim });
  const result = await nearestAreas({ area, region: 'au', at: shop, most: 20, keep: 20, ask, pause: async () => {} });
  assert.deepEqual(result.named.slice(-3), ['Illustration Bay', 'Outer Reach', 'Farfield'], 'all 12 placed, past the ten');
  const few = await nearestAreas({ area: { base: 'Homeport', within: 'WA', claimed: claimed.slice(0, 2) }, region: 'au', at: shop, most: 20, keep: 20, ask, pause: async () => {} });
  assert.equal(few.named.length, 11, 'the nearest others fill towards 20, as many as are known');
  assert.match(few.notes.at(-1), /fewer than 20/);
  const dir = mkdtempSync(join(tmpdir(), 'audit-'));
  mkdirSync(join(dir, 'data'));
  writeFileSync(join(dir, 'data/area.json'), JSON.stringify({ ...area, region: 'au' }));
  writeFileSync(join(dir, 'data/profile.json'), JSON.stringify({ place: { pin: [shop.lat, shop.lng], address: '1 Example Street, Homeport WA 6000' } }));
  writeFileSync(join(dir, 'data/osm-cache.json'), JSON.stringify({ credit: CREDIT, answers: { 'overpass:-31.9000,115.8000,80000': placesIn(OVERPASS), 'nominatim:Outer Reach, WA|au': [], 'nominatim:Nowhere Flats, WA|au': [] } }));
  const out = execFileSync(process.execPath, [script, '--audit', dir], { encoding: 'utf8' });
  assert.match(out, /areas: 11, nearest first: Homeport, Northbay, .*Farfield -> data\/areas\.json/);
  const written = JSON.parse(readFileSync(join(dir, 'data/areas.json'), 'utf8'));
  assert.equal(written.origin.from, "the Google profile's pin");
  rmSync(dir, { recursive: true, force: true });
});

test("the profile audit ranks from data/base.json (the site's address for a hidden-address profile), and --at above it", () => {
  const dir = mkdtempSync(join(tmpdir(), 'audit-'));
  mkdirSync(join(dir, 'data'));
  const base = north(5); // Testville, 5 km north of the pin.
  writeFileSync(join(dir, 'data/area.json'), JSON.stringify({ base: 'Testville', within: 'WA', claimed: claimed.slice(0, 10), region: 'au' }));
  writeFileSync(join(dir, 'data/profile.json'), JSON.stringify({ kind: 'service-area', place: { pin: [shop.lat, shop.lng] } }));
  writeFileSync(join(dir, 'data/base.json'), JSON.stringify({ lat: base.lat, lng: base.lng, from: 'site', address: '5 Example Road, Testville WA 6000' }));
  const key = (at) => `overpass:${at.lat.toFixed(4)},${at.lng.toFixed(4)},80000`;
  writeFileSync(join(dir, 'data/osm-cache.json'), JSON.stringify({ credit: CREDIT, answers: { [key(base)]: placesIn(OVERPASS), [key(shop)]: placesIn(OVERPASS) } }));
  execFileSync(process.execPath, [script, '--audit', dir], { encoding: 'utf8' });
  let written = JSON.parse(readFileSync(join(dir, 'data/areas.json'), 'utf8'));
  assert.equal(written.origin.from, 'the business\'s address on its site, "5 Example Road, Testville WA 6000"');
  assert.equal(written.origin.lat, base.lat);
  assert.deepEqual(written.named.slice(0, 4), ['Testville', 'Demo Heights', 'Mockford', 'Sampleton'], 'nearest the base, not the pin');
  assert.equal(written.suburbs.find((row) => row.name === 'Northbay').km, 3.8);
  // --at is honoured, above the base.
  execFileSync(process.execPath, [script, '--audit', dir, '--at', `${shop.lat},${shop.lng}`], { encoding: 'utf8' });
  written = JSON.parse(readFileSync(join(dir, 'data/areas.json'), 'utf8'));
  assert.equal(written.origin.from, 'given (--at)');
  assert.equal(written.suburbs.find((row) => row.name === 'Northbay').km, 1.2);
  // A base that is the pin says so.
  writeFileSync(join(dir, 'data/base.json'), JSON.stringify({ lat: shop.lat, lng: shop.lng, from: 'pin', address: null }));
  execFileSync(process.execPath, [script, '--audit', dir], { encoding: 'utf8' });
  assert.equal(JSON.parse(readFileSync(join(dir, 'data/areas.json'), 'utf8')).origin.from, "the Google profile's pin");
  rmSync(dir, { recursive: true, force: true });
});

test('Overpass down twice: the command exits 1 with a clear message, after one retry', () => {
  const dir = mkdtempSync(join(tmpdir(), 'audit-'));
  mkdirSync(join(dir, 'data'));
  writeFileSync(join(dir, 'data/area.json'), JSON.stringify({ ...area, region: 'au' }));
  writeFileSync(join(dir, 'data/profile.json'), JSON.stringify({ place: { pin: [shop.lat, shop.lng] } }));
  // fetch stubbed before the script loads: every request answers 502, and is counted on stderr. Nothing is sent.
  const stub = join(dir, 'stub.mjs');
  writeFileSync(stub, "globalThis.fetch = async (url) => { process.stderr.write(`fetch ${new URL(url).hostname}\\n`); return new Response('Bad Gateway', { status: 502 }); };\n");
  const run = spawnSync(process.execPath, ['--import', pathToFileURL(stub).href, script, '--audit', dir], { encoding: 'utf8' });
  assert.equal(run.status, 1, run.stderr);
  assert.equal(run.stderr.match(/^fetch overpass-api\.de$/gm)?.length, 2);
  assert.match(run.stderr, /areas: OpenStreetMap could not be reached \(overpass-api\.de: status 502, twice\)\. Nothing is ranked: run this again in a few minutes/);
  const written = JSON.parse(readFileSync(join(dir, 'data/areas.json'), 'utf8'));
  assert.equal(written.ranked, false);
  assert.equal(written.offline, true);
  rmSync(dir, { recursive: true, force: true });
});

test('an option is read as --name value or --name=value', () => {
  assert.equal(optionOf(['--at=-31.9,115.8'], '--at'), '-31.9,115.8');
  assert.equal(optionOf(['--at', '-31.9,115.8'], '--at'), '-31.9,115.8');
  assert.equal(optionOf(['--address=1 Main St, Homeport'], '--address'), '1 Main St, Homeport');
  assert.equal(optionOf(['--keep', '12'], '--at'), null);
  assert.equal(optionOf(['--atlas=1'], '--at'), null);
});
