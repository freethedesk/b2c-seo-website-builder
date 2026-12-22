#!/usr/bin/env node
/**
 * Where the business is based, for the profile audit's rival searches and its service-area suburbs (agents/profile.md,
 * step 1). A profile that hides its address (a service-area business) carries a pin Google puts in the middle of its
 * service area, not at its base: there the address on the business's own site is used, found on OpenStreetMap; with
 * none, the pin. A profile that shows its address keeps its pin. `--help` gives the rules.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { CREDIT, NOMINATIM, PACE, askOsm, km, parseAt } from '../template/scripts/nearest-areas.mjs';
import { PHONE } from './site-nap.mjs';

/** A site's address found further than this from the profile's pin is taken for another place of the name. */
export const FAR = 100;
const STATES = '(?:WA|NSW|VIC|QLD|SA|TAS|ACT|NT)';
const POSTAL = /\b(?:P\.?\s?O\.?\s*Box|GPO Box|Locked Bag|Private Bag)\b/i;
const STREET_START = /\b(?:(?:Unit|Suite|Level|Shop|Lot)\s*\d+[A-Za-z]?\s*[,/]?\s*)?\d+[A-Za-z]?(?:[/-]\d+[A-Za-z]?)?\s+[A-Z][\w']+/;
const SUBURB = new RegExp(`((?:[A-Z][\\w'-]*\\s+){1,3})(${STATES})\\b\\s*,?\\s*(\\d{4})\\b`);

export const HELP = `usage: node scripts/gbp-base.mjs --dir <audit folder> [--address "<where the site says it is>"] [--country <cc>]
Where the business is based, for the rival searches (gbp-urls.mjs --centre) and the service-area suburbs
(nearest-areas.mjs --audit). Reads data/profile.json (its place, with the place and kind written) and data/site.json,
and writes data/base.json: { lat, lng, from, address, page, why }.
  Shows its address   (kind storefront or hybrid, or a place with an address): the profile's pin, "from": "pin".
  No profile          ("place": null): the site's address, as for a hidden one, with no pin to fall back on.
  Hides its address   (kind service-area): Google's pin is the middle of the service area, not the base. The site's
                      address (--address, else its JSON-LD address, else the address the most pages carry, else a
                      JSON-LD address that gives only its suburb, "Homeport WA"; a PO Box never) is found with
                      Nominatim, one request (and one more for its suburb alone where the street isn't found),
                      "from": "site". None on the site, not found, found over ${FAR} km from the pin, or
                      OpenStreetMap unreachable: the pin, "from": "pin", and why.
  No pin, and no site address found: "from": null; centre the searches on the city (--city).
  --address           what the site says where the scripts missed it, such as the suburb it says it is based in.
  --country           the country Nominatim is held to; an Australian state, with a postcode or ending the address,
                      means au.
Prints the --centre to search from. Sends the site's address to OpenStreetMap, and nothing else; a rerun with the
same address sends nothing. Data from OpenStreetMap, © OpenStreetMap contributors, ODbL.`;

const squash = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const point = (lat, lng) => (lat == null || lng == null ? null : parseAt(`${lat},${lng}`));

/** Whether the profile hides its address: its kind, else no address on the place. */
export function hidesAddress(profile) {
  if (profile?.kind === 'service-area') return true;
  if (profile?.kind === 'storefront' || profile?.kind === 'hybrid') return false;
  return !squash(profile?.place?.address);
}

/** An address line as the site gives it, cut to the address: phone numbers and words before it out; a PO Box none. */
export function cleanAddress(line) {
  const text = squash(String(line ?? '').replace(new RegExp(PHONE.source, 'g'), ' '));
  if (!text || POSTAL.test(text)) return null;
  const tail = SUBURB.exec(text);
  const end = tail ? tail.index + tail[0].length : text.length;
  const street = STREET_START.exec(text.slice(0, end));
  const start = street ? street.index : tail ? tail.index : -1;
  if (start < 0) return null;
  return text.slice(start, end).replace(/^[\s,.|:-]+|[\s,.|:-]+$/g, '') || null;
}

/** The suburb, state and postcode at the end of an address ("Homeport WA 6000"), or null. */
export function suburbOf(address) {
  const tail = SUBURB.exec(squash(address));
  return tail ? `${squash(tail[1])} ${tail[2]} ${tail[3]}` : null;
}

const ldAddress = (value) => {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return null;
  const place = [value.addressLocality, value.addressRegion, value.postalCode].filter(Boolean).join(' ');
  return [value.streetAddress, place].filter(Boolean).join(', ') || null;
};
/** A JSON-LD address that gives only its suburb (no street, no postcode): "Homeport WA", the suburb to centre on. */
const ldSuburb = (value) => (value && typeof value === 'object' && value.addressLocality && !value.streetAddress && !value.postalCode
  ? squash(`${value.addressLocality} ${value.addressRegion ?? ''}`) : null);

/** The site's addresses, best first: its JSON-LD's, the ones the most pages carry, then a JSON-LD suburb alone. No PO Box. */
export function siteAddresses(site) {
  const found = [];
  const add = (address, page) => {
    if (address && !found.some((entry) => entry.address.toLowerCase() === address.toLowerCase())) found.push({ address, page });
  };
  const ld = (site?.pages ?? []).flatMap((page) => (page.ld ?? []).flatMap((block) => [block.address ?? []].flat().map((value) => ({ value, page: page.url }))));
  for (const { value, page } of ld) add(cleanAddress(ldAddress(value)), page);
  for (const entry of site?.summary?.addresses ?? []) add(cleanAddress(entry.address), entry.pages?.[0] ?? null);
  for (const { value, page } of ld) add(ldSuburb(value), page);
  return found;
}

/**
 * The base, network passed in so a test sends nothing: `ask(url)` returns Nominatim's parsed answer or throws.
 * `previous`, the base.json already written: the same address again is not asked again.
 */
export async function findBase({ profile, site = null, address = null, country = null, ask, pause = () => wait(PACE), previous = null }) {
  const place = profile?.place ?? null;
  const pin = Array.isArray(place?.pin) ? point(place.pin[0], place.pin[1]) : null;
  const hidden = hidesAddress(profile);
  const hides = place ? 'the profile hides its address' : 'there is no Google profile';
  const atPin = (why) => ({ lat: pin?.lat ?? null, lng: pin?.lng ?? null, from: pin ? 'pin' : null, address: hidden ? null : squash(place?.address) || null, page: null, why: pin ? why : `${why}; and the profile has no pin: centre the searches on the city (--city)` });
  if (!hidden) return atPin('the profile shows its address');
  const given = address && squash(address);
  const candidates = given ? [{ address: cleanAddress(given) ?? given, page: 'given (--address)' }] : siteAddresses(site);
  if (!candidates.length) return atPin(site ? `${hides}, and the site gives none` : `${hides}, and no site was read`);
  const { address: wanted, page } = candidates[0];
  if (previous?.from === 'site' && previous.address === wanted && point(previous.lat, previous.lng)) return previous;
  const cc = country ?? (new RegExp(`\\b${STATES}\\b\\s*,?\\s*(?:\\d{4}\\b|$)`).test(wanted) ? 'au' : '');
  const what = STREET_START.test(wanted) ? 'address' : 'suburb';
  const tries = [...new Set([wanted, suburbOf(wanted)].filter(Boolean))];
  for (const [n, q] of tries.entries()) {
    if (n) await pause();
    const params = new URLSearchParams({ q, format: 'jsonv2', limit: '1' });
    if (cc) params.set('countrycodes', cc);
    let hit;
    try {
      hit = (await ask(`${NOMINATIM}?${params}`))?.[0];
    } catch (error) {
      return atPin(`the site's address "${wanted}" could not be looked up (OpenStreetMap: ${error.message})`);
    }
    const at = hit ? point(Number(hit.lat), Number(hit.lon)) : null;
    if (!at) continue;
    const off = pin ? Math.round(km(pin, at) * 10) / 10 : null;
    if (off !== null && off > FAR) return atPin(`the site's address "${wanted}" was found ${off} km from the profile's pin, over ${FAR} km: taken for another place of that name`);
    return { ...at, from: 'site', address: wanted, page, why: `${hides}: the site's ${what}, found ${q === wanted ? '' : 'by its suburb alone '}with Nominatim`, km_from_pin: off, credit: CREDIT };
  }
  return atPin(`OpenStreetMap has no place for the site's address "${wanted}"`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || !args.length) {
    console.log(HELP);
    process.exit(args.length ? 0 : 2);
  }
  const option = (name) => (args.includes(name) ? (args[args.indexOf(name) + 1] ?? null) : null);
  const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);
  if (!option('--dir')) {
    console.error('gbp-base: give --dir <audit folder>');
    process.exit(2);
  }
  const dir = resolve(option('--dir'));
  const profile = readJson(join(dir, 'data/profile.json'));
  if (!profile || profile.place === undefined) {
    console.error('gbp-base: data/profile.json has no place yet: write the place and kind first, or "place": null where there is no profile');
    process.exit(2);
  }
  const file = join(dir, 'data/base.json');
  const base = await findBase({ profile, site: readJson(join(dir, 'data/site.json')), address: option('--address'), country: option('--country'), ask: askOsm, previous: readJson(file) });
  writeFileSync(file, `${JSON.stringify(base, null, 1)}\n`);
  if (base.from === null) console.log(`gbp-base: no base: ${base.why} -> data/base.json`);
  else console.log(`gbp-base: from the ${base.from === 'site' ? `site's address, "${base.address}"` : "profile's pin"} (${base.why}) -> data/base.json\ngbp-base: search from --centre ${base.lat},${base.lng},13`);
}
