import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { cleanAddress, findBase, hidesAddress, siteAddresses, suburbOf } from './gbp-base.mjs';

const script = fileURLToPath(new URL('./gbp-base.mjs', import.meta.url));
// The pin Google gives a hidden-address profile: the middle of its service area, about 15 km from its base.
const pin = [-31.9, 115.8];
const home = { lat: -31.765, lng: 115.8 };
const hidden = { kind: 'service-area', place: { name: 'Example Gutters', address: null, pin } };
const storefront = { kind: 'storefront', place: { name: 'Example Panels', address: '1 Example Street, Homeport WA 6000', pin } };
const site = {
  pages: [{ url: 'https://www.example.com/', ld: [{ '@type': 'HomeAndConstructionBusiness', name: 'Example Gutters' }] }],
  summary: { addresses: [{ address: 'PO Box 9, Homeport WA 6000', pages: ['https://www.example.com/', 'https://www.example.com/contact/'] }, { address: 'Visit us: 7 Sample Road, Northbay WA 6001 Call 0412 345 678', pages: ['https://www.example.com/contact/'] }] },
};

/** Answers by query; anything else fails the test. */
function nominatim(answers) {
  const asked = [];
  const ask = async (url) => {
    const q = new URL(url).searchParams.get('q');
    asked.push(url);
    if (q in answers) {
      const answer = answers[q];
      if (answer instanceof Error) throw answer;
      return answer;
    }
    throw new Error(`unexpected request: ${q}`);
  };
  return { ask, asked };
}
const base = (options) => findBase({ pause: async () => {}, ...options });

test("a hidden-address profile with an address on its site: the base is the site's address, found with one request", async () => {
  const { ask, asked } = nominatim({ '7 Sample Road, Northbay WA 6001': [{ lat: String(home.lat), lon: String(home.lng), addresstype: 'building' }] });
  const found = await base({ profile: hidden, site, ask });
  assert.equal(found.from, 'site');
  assert.deepEqual([found.lat, found.lng], [home.lat, home.lng]);
  assert.equal(found.address, '7 Sample Road, Northbay WA 6001', 'the PO Box passed over, the words around the address cut');
  assert.equal(found.page, 'https://www.example.com/contact/');
  assert.equal(found.km_from_pin, 15);
  assert.equal(asked.length, 1);
  assert.match(asked[0], /countrycodes=au/);
  // A rerun with the same address sends nothing.
  const again = nominatim({});
  assert.deepEqual(await base({ profile: hidden, site, ask: again.ask, previous: found }), found);
  assert.equal(again.asked.length, 0);
});

test('the street not found: its suburb alone, once more; the JSON-LD address first; --address above the site', async () => {
  const { ask, asked } = nominatim({ '7 Sample Road, Northbay WA 6001': [], 'Northbay WA 6001': [{ lat: String(home.lat), lon: String(home.lng), addresstype: 'suburb' }] });
  const bySuburb = await base({ profile: hidden, site, ask });
  assert.equal(bySuburb.from, 'site');
  assert.match(bySuburb.why, /by its suburb alone/);
  assert.equal(asked.length, 2);

  const ld = { ...site, pages: [{ url: 'https://www.example.com/', ld: [{ name: 'Example Gutters', address: { streetAddress: '3 Demo Lane', addressLocality: 'Eastvale', addressRegion: 'WA', postalCode: '6002' } }] }] };
  assert.deepEqual(siteAddresses(ld).map((entry) => entry.address), ['3 Demo Lane, Eastvale WA 6002', '7 Sample Road, Northbay WA 6001']);

  const given = nominatim({ 'Westhaven WA 6003': [{ lat: '-31.8', lon: '115.8', addresstype: 'suburb' }] });
  const said = await base({ profile: hidden, site, address: 'Westhaven WA 6003', ask: given.ask });
  assert.equal(said.from, 'site');
  assert.equal(said.page, 'given (--address)');
  assert.equal(given.asked.length, 1, 'a suburb alone is asked once');
});

test('a JSON-LD address that gives only its suburb is the suburb to centre on, after any full address', async () => {
  const suburbOnly = { pages: [{ url: 'https://www.example.com/', ld: [{ '@type': 'LocalBusiness', name: 'Example Aircon', address: { '@type': 'PostalAddress', addressLocality: 'Kestrel Downs', addressRegion: 'WA' } }] }], summary: { addresses: [] } };
  assert.deepEqual(siteAddresses(suburbOnly), [{ address: 'Kestrel Downs WA', page: 'https://www.example.com/' }]);
  const { ask, asked } = nominatim({ 'Kestrel Downs WA': [{ lat: String(home.lat), lon: String(home.lng), addresstype: 'suburb' }] });
  const found = await base({ profile: { kind: null, place: null }, site: suburbOnly, ask });
  assert.deepEqual([found.from, found.lat, found.lng, found.address], ['site', home.lat, home.lng, 'Kestrel Downs WA']);
  assert.match(found.why, /there is no Google profile: the site's suburb, found with Nominatim/);
  assert.equal(asked.length, 1, 'one request');
  assert.match(asked[0], /countrycodes=au/, 'a state ending the address means au');
  const withStreet = { ...suburbOnly, summary: site.summary };
  assert.deepEqual(siteAddresses(withStreet).map((entry) => entry.address), ['7 Sample Road, Northbay WA 6001', 'Kestrel Downs WA']);
});

test('a hidden-address profile with no address on its site, not found, too far, or offline: the pin', async () => {
  const noAddress = { pages: [], summary: { addresses: [{ address: 'PO Box 9, Homeport WA 6000', pages: [] }] } };
  const none = nominatim({});
  const fromPin = await base({ profile: hidden, site: noAddress, ask: none.ask });
  assert.deepEqual([fromPin.from, fromPin.lat, fromPin.lng, fromPin.address], ['pin', ...pin, null]);
  assert.match(fromPin.why, /the site gives none/);
  assert.equal(none.asked.length, 0);
  assert.match((await base({ profile: hidden, ask: none.ask })).why, /no site was read/);

  const missing = await base({ profile: hidden, site, ask: nominatim({ '7 Sample Road, Northbay WA 6001': [], 'Northbay WA 6001': [] }).ask });
  assert.equal(missing.from, 'pin');
  assert.match(missing.why, /OpenStreetMap has no place/);

  const far = await base({ profile: hidden, site, ask: nominatim({ '7 Sample Road, Northbay WA 6001': [{ lat: '-33.9', lon: '151.2' }] }).ask });
  assert.equal(far.from, 'pin');
  assert.match(far.why, /over 100 km/);

  const offline = await base({ profile: hidden, site, ask: nominatim({ '7 Sample Road, Northbay WA 6001': new Error('status 503') }).ask });
  assert.equal(offline.from, 'pin');
  assert.match(offline.why, /could not be looked up \(OpenStreetMap: status 503\)/);

  const noPin = await base({ profile: { kind: 'service-area', place: { pin: null } }, site: noAddress, ask: none.ask });
  assert.equal(noPin.from, null);
  assert.match(noPin.why, /--city/);
});

test('a profile that shows its address keeps its pin, and nothing is sent', async () => {
  const { ask, asked } = nominatim({});
  const found = await base({ profile: storefront, site, ask });
  assert.deepEqual([found.from, found.lat, found.lng, found.address], ['pin', ...pin, '1 Example Street, Homeport WA 6000']);
  assert.equal(asked.length, 0);
  assert.equal(hidesAddress({ kind: 'hybrid', place: { address: null } }), false);
  assert.equal(hidesAddress({ place: { address: null } }), true, 'no kind: no address shown is hidden');
  assert.equal(hidesAddress({ place: { address: '1 Example Street' } }), false);
});

test('an address line is cut to the address; a PO Box is none', () => {
  assert.equal(cleanAddress('Visit us: 12 Wharf St, Homeport WA 6000 Call 0412 345 678'), '12 Wharf St, Homeport WA 6000');
  assert.equal(cleanAddress('Based in Homeport WA 6000'), 'Homeport WA 6000');
  assert.equal(cleanAddress('Unit 3/14 Example Road, Sampleton NSW 2000'), 'Unit 3/14 Example Road, Sampleton NSW 2000');
  assert.equal(cleanAddress('PO Box 12, Homeport WA 6000'), null);
  assert.equal(cleanAddress('Call (08) 9123 4567 today'), null);
  assert.equal(suburbOf('12 Wharf St, Homeport WA 6000'), 'Homeport WA 6000');
});

test('the command writes data/base.json and prints the centre to search from', () => {
  const dir = mkdtempSync(join(tmpdir(), 'base-'));
  mkdirSync(join(dir, 'data'));
  writeFileSync(join(dir, 'data/profile.json'), JSON.stringify(hidden));
  writeFileSync(join(dir, 'data/site.json'), JSON.stringify(site));
  // fetch stubbed before the script loads: Nominatim's answer, each request counted on stderr. Nothing is sent.
  const stub = join(dir, 'stub.mjs');
  writeFileSync(stub, `globalThis.fetch = async (url) => { process.stderr.write('fetch ' + new URL(url).hostname + '\\n'); return new Response(JSON.stringify([{ lat: '${home.lat}', lon: '${home.lng}' }]), { status: 200 }); };\n`);
  const run = (...args) => spawnSync(process.execPath, ['--import', pathToFileURL(stub).href, script, '--dir', dir, ...args], { encoding: 'utf8' });
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.stderr.match(/^fetch nominatim\.openstreetmap\.org$/gm)?.length, 1);
  assert.match(first.stdout, /search from --centre -31\.765,115\.8,13/);
  const written = JSON.parse(readFileSync(join(dir, 'data/base.json'), 'utf8'));
  assert.equal(written.from, 'site');
  assert.equal(written.address, '7 Sample Road, Northbay WA 6001');
  const second = run();
  assert.equal(second.stderr.match(/^fetch /gm), null, 'a rerun sends nothing');
  writeFileSync(join(dir, 'data/profile.json'), JSON.stringify(storefront));
  run();
  assert.equal(JSON.parse(readFileSync(join(dir, 'data/base.json'), 'utf8')).from, 'pin');
  writeFileSync(join(dir, 'data/profile.json'), JSON.stringify({ place: null }));
  const none = run();
  assert.equal(none.status, 0, 'no profile: the set-up report still needs a base');
  const base = JSON.parse(readFileSync(join(dir, 'data/base.json'), 'utf8'));
  assert.equal(base.from, 'site');
  assert.match(base.why, /there is no Google profile/);
  writeFileSync(join(dir, 'data/profile.json'), JSON.stringify({ notes: [] }));
  assert.equal(run().status, 2);
  rmSync(dir, { recursive: true, force: true });
});
