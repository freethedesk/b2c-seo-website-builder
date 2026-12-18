#!/usr/bin/env node
/**
 * The suburbs a business says it serves, nearest first, filled with the nearest others where it states fewer than
 * ten, for the one sentence in the home page's map section
 * (agents/plan.md, "The service area"). Points come from OpenStreetMap: one Overpass query for the places around the
 * business, Nominatim for the few it misses. Every answer is cached in capture/osm-cache.json, so a rerun sends
 * nothing. `--help` gives the rules.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

/** Ten suburbs in the sentence at most: the base, the stated suburbs nearest first, then the nearest others. */
export const KEEP = 10;
/** The most a profile audit lists: Google takes up to 20 service areas. */
export const AUDIT_MOST = 20;
/** The places searched around the business: 80 km covers a city and its edges. */
export const RADIUS = 80_000;
/** Nominatim's usage policy: an absolute maximum of one request a second, and a User-Agent naming the application. */
export const PACE = 1_100;
/** Overpass busy or down (a 502 or 504): asked once more after this wait, then a loud failure. */
export const RETRY = 5_000;
export const USER_AGENT = 'b2c-seo-website-builder (+https://github.com/freethedesk/b2c-seo-website-builder)';
export const CREDIT = 'Places from OpenStreetMap, © OpenStreetMap contributors, available under the Open Database Licence: https://www.openstreetmap.org/copyright';
const OVERPASS = 'https://overpass-api.de/api/interpreter';
export const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const PLACES = ['city', 'town', 'village', 'hamlet', 'suburb', 'quarter', 'neighbourhood', 'locality'];
/** Nominatim lookups in one run at most, at a second each. */
const LOOKUPS = 100;
/** The kinds of place that fill the ten where the business states fewer suburbs. */
const FILL = ['suburb', 'town', 'village', 'quarter', 'neighbourhood'];

export const HELP = `usage: npm run -s areas [-- --at <lat,lng>] [--address "<street address>"] [--keep <n>]
       node <plugin>/template/scripts/nearest-areas.mjs --audit <audit folder> [--keep <n>]
Ranks the suburbs the business itself claims (plan.json "serviceArea") by straight-line distance from it, and writes
capture/areas.json: each suburb with its km and "stated", and "named", the ones the home page's map sentence names.
  Where it is   --at, else the pin in the Google profile's link in capture/gbp.txt (!3d<lat>!4d<lng>; else the
                map's centre, @lat,lng), else the street address (--address, gbp.txt's "address:", else the
                inventory's first) found with Nominatim, else the suburb it says it is based in ("base").
                None of those (a mobile business with no base): nothing is ranked, and it says so. Name the
                business's stated region, with no suburbs.
  The suburbs   "claimed": every suburb the business names as served or worked in, { name, source }; "lookup"
                where OpenStreetMap knows it by another name (Perth CBD: Perth). One Overpass query finds every
                place within ${RADIUS / 1000} km; Nominatim ("<lookup>, <within>", one a second) the rest, the
                nearest settlement of that name. A suburb not found is listed as unplaced, never guessed.
  Named         "base" first, then the claimed suburbs nearest first, ${KEEP} in all at most (--keep fewer). Where
                fewer than ${KEEP} are claimed, the nearest other suburbs fill the ${KEEP} ("stated": false), except
                where the business names only project places ("states": "projects"). Less any the region's own
                words ("region" claims) already name, so the sentence names each place once.
  --audit <dir> For the profile audit (commands/audit-gbp.md), run from the plugin's own copy: reads
                <dir>/data/area.json ({ base, within, claimed, region }, the plan's serviceArea shape) and where the
                business is: --at, else data/base.json (scripts/gbp-base.mjs: the site's address where the profile
                hides its own, else the pin), else the profile's pin (data/profile.json place.pin) or address. Writes
                <dir>/data/areas.json, up to ${AUDIT_MOST} suburbs (Google takes up to ${AUDIT_MOST} service areas), cached in
                data/osm-cache.json.
  Offline       OpenStreetMap unreachable, or Overpass failing twice (asked again once, ${RETRY / 1000} s on): a clear
                error, exit 1, and areas.json says nothing was ranked. The plan goes on with the business's stated
                region, and says so in "owner". Run it again later.
Sends the business's address (only where gbp.txt has no pin) and the suburbs' names to OpenStreetMap, and nothing
else. Every answer is cached in capture/osm-cache.json. Data from OpenStreetMap, © OpenStreetMap contributors, ODbL.`;

/** The business's own words for its region, as the plan gives them (`serviceArea.region`: `{ claim }`s, or one string). */
export function regionText(area) {
  const region = area?.region;
  return (Array.isArray(region) ? region.map((entry) => entry?.claim ?? '') : [typeof region === 'string' ? region : region?.claim ?? '']).join('\n');
}

/** Whether the text names the place, as a whole word, any case. */
export function mentions(text, name) {
  const escaped = String(name).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return Boolean(escaped) && new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(text);
}

export function km(a, b) {
  const p = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * p) / 2) ** 2 + Math.cos(a.lat * p) * Math.cos(b.lat * p) * Math.sin(((b.lng - a.lng) * p) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const point = (lat, lng) => (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null);

/** The pin in a Google Maps place link (!3d<lat>!4d<lng>); else the map's centre (@lat,lng), a few hundred metres off. */
export function pinIn(text) {
  const pin = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(text ?? '');
  const at = pin && point(Number(pin[1]), Number(pin[2]));
  if (at) return { ...at, how: 'pin' };
  const centre = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(text ?? '');
  const middle = centre && point(Number(centre[1]), Number(centre[2]));
  return middle ? { ...middle, how: 'centre' } : null;
}

/** "--at -31.9,115.8" */
export function parseAt(value) {
  const [lat, lng] = String(value ?? '').split(',').map((part) => Number(part.trim()));
  return point(lat, lng);
}

/** An option's value, given as `--name value` or `--name=value`; null when not given. */
export function optionOf(args, name) {
  const joined = args.find((arg) => arg.startsWith(`${name}=`));
  if (joined !== undefined) return joined.slice(name.length + 1);
  return args.includes(name) ? (args[args.indexOf(name) + 1] ?? null) : null;
}

/** The country Nominatim is held to: plan.json's region, uk as gb; eu and anything else, none. */
export function countryOf(region) {
  if (region === 'uk') return 'gb';
  return /^[a-z]{2}$/.test(region ?? '') && region !== 'eu' ? region : '';
}

const norm = (name) => String(name ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Overpass's answer, kept small: each named place, its kind and point. */
export function placesIn(answer) {
  return (answer?.elements ?? []).filter((element) => element.tags?.name && point(element.lat, element.lon)).map((element) => ({ name: element.tags.name, place: element.tags.place, lat: element.lat, lng: element.lon }));
}

class Unreachable extends Error {}

/**
 * The ranking, network and cache passed in, so a test sends nothing. `ask(url, form?)` returns the parsed answer or
 * throws; `cache` is the answers so far, by request, added to as it goes.
 */
export async function nearestAreas({ area, region = '', gbp = '', inventory = null, at = null, address = null, keep = KEEP, most = KEEP, cache = {}, ask, pause = () => wait(PACE), retry = () => wait(RETRY), saved = () => {} }) {
  const country = countryOf(region);
  const within = String(area.within ?? '').trim();
  const base = String(area.base ?? '').trim() || null;
  const notes = [];
  let asked = false;
  let lookups = 0;
  const request = async (key, url, form, keep = (answer) => answer) => {
    if (key in cache) return cache[key];
    if (asked) await pause();
    asked = true;
    let answer;
    try {
      answer = await ask(url, form);
    } catch (error) {
      throw new Unreachable(`${new URL(url).hostname}: ${error.message}`);
    }
    cache[key] = keep(answer);
    saved(cache);
    return cache[key];
  };
  const search = (q) => {
    const params = new URLSearchParams({ q, format: 'jsonv2', limit: '5' });
    if (country) params.set('countrycodes', country);
    return request(`nominatim:${q}|${country}`, `${NOMINATIM}?${params}`);
  };
  const settlements = (answer) => (Array.isArray(answer) ? answer : []).filter((hit) => PLACES.includes(hit.addresstype) || PLACES.includes(hit.type)).map((hit) => ({ ...hit, lat: Number(hit.lat), lng: Number(hit.lon) })).filter((hit) => point(hit.lat, hit.lng));
  const where = (name) => [name, within].filter(Boolean).join(', ');

  const claimed = [];
  for (const entry of Array.isArray(area.claimed) ? area.claimed : []) {
    if (!entry?.name || claimed.some((seen) => norm(seen.name) === norm(entry.name))) continue;
    claimed.push({ name: String(entry.name).trim(), source: entry.source ?? null, lookup: entry.lookup ?? null });
  }
  const result = { credit: CREDIT, origin: null, ranked: false, base, within, keep, named: [], suburbs: [], unplaced: [], notes };

  try {
    // 1. Where the business is.
    let origin = null;
    const pin = pinIn(gbp);
    const street = address ?? /^address:\s*(.+)$/m.exec(gbp ?? '')?.[1]?.trim() ?? inventory?.contact?.addresses?.[0]?.address ?? null;
    if (at) origin = { ...at, from: 'given (--at)' };
    else if (pin) origin = { lat: pin.lat, lng: pin.lng, from: pin.how === 'pin' ? "capture/gbp.txt: the Google profile's pin" : "capture/gbp.txt: the centre of the Google profile's map, a few hundred metres off" };
    if (!origin && street) {
      const hit = (await search(street))?.[0];
      if (hit && point(Number(hit.lat), Number(hit.lon))) origin = { lat: Number(hit.lat), lng: Number(hit.lon), from: `the address "${street}", found by Nominatim` };
      else notes.push(`Nominatim found no place for the address "${street}".`);
    }
    if (!origin && base) {
      const hit = settlements(await search(where(base)))[0];
      if (hit) origin = { lat: hit.lat, lng: hit.lng, from: `the suburb it says it is based in, ${base}, found by Nominatim` };
    }
    if (!origin) {
      result.why = 'No location: no pin in capture/gbp.txt, no street address, and no base suburb found. Nothing is ranked: name the business\'s stated region, with no suburbs, and say so in "owner".';
      result.unplaced = claimed.map(({ name, source }) => ({ name, source, why: 'not ranked: no location' }));
      return result;
    }
    result.origin = { lat: origin.lat, lng: origin.lng, from: origin.from };

    // 2. Every place around it, once. Overpass busy or down: asked once more after a wait, then a loud failure, since
    // without it no other suburb can fill the list.
    let places;
    const query = `[out:json][timeout:60];node["place"~"^(${PLACES.join('|')})$"](around:${RADIUS},${origin.lat.toFixed(5)},${origin.lng.toFixed(5)});out;`;
    const overpass = () => request(`overpass:${origin.lat.toFixed(4)},${origin.lng.toFixed(4)},${RADIUS}`, OVERPASS, { data: query }, placesIn);
    try {
      places = await overpass();
    } catch (error) {
      if (!(error instanceof Unreachable)) throw error;
      notes.push(`Overpass failed (${error.message}): asked once more.`);
      await retry();
      try {
        places = await overpass();
      } catch (again) {
        if (again instanceof Unreachable) again.message = `${again.message}, twice`;
        throw again;
      }
    }
    const nearest = new Map();
    for (const place of places) {
      const at = { ...place, km: km(origin, place) };
      const key = norm(place.name);
      if (!nearest.has(key) || at.km < nearest.get(key).km) nearest.set(key, at);
    }

    // 3. Each claimed suburb's point, and the base's.
    const wanted = [...claimed];
    if (base && !claimed.some((entry) => norm(entry.name) === norm(base))) wanted.unshift({ name: base, source: 'base', lookup: null });
    const rows = [];
    for (const entry of wanted) {
      const name = entry.lookup || entry.name;
      let hit = nearest.get(norm(name));
      let found = hit ? `Overpass, place=${hit.place}` : null;
      if (!hit && lookups >= LOOKUPS) {
        result.unplaced.push({ name: entry.name, source: entry.source, why: `not looked up: over ${LOOKUPS} Nominatim lookups in one run` });
        continue;
      }
      if (!hit) {
        lookups += 1;
        const options = settlements(await search(where(name))).map((option) => ({ ...option, km: km(origin, option) })).sort((a, b) => a.km - b.km);
        if (options[0]) {
          hit = options[0];
          found = `Nominatim, ${hit.addresstype || hit.type}`;
        }
      }
      if (!hit) result.unplaced.push({ name: entry.name, source: entry.source, why: 'OpenStreetMap has no place of that name' });
      else rows.push({ name: entry.name, source: entry.source, km: Math.round(hit.km * 10) / 10, found, stated: true, place: norm(name) });
    }
    rows.sort((a, b) => a.km - b.km);

    // 4. The base first, then the nearest stated, to `keep` in all.
    const limit = Math.max(1, Math.min(most, Math.floor(keep) || most));
    // A name looked up as another (Perth CBD as Perth) is the same place, named once.
    const named = base ? [base] : [];
    const seen = new Set(base ? [norm(wanted.find((entry) => norm(entry.name) === norm(base))?.lookup || base)] : []);
    // The sentence names the region in the business's words: a place those words name is not named again.
    const regionWords = regionText(area);
    const inRegion = rows.filter((row) => row.name !== base && mentions(regionWords, row.name)).map((row) => row.name);
    if (inRegion.length) notes.push(`Not in "named", as the region's own words name them: ${inRegion.join(', ')}.`);
    for (const row of rows) {
      if (named.length >= limit || seen.has(row.place) || inRegion.includes(row.name)) continue;
      named.push(row.name);
      seen.add(row.place);
    }
    // 5. Fewer than ten stated: the nearest other suburbs fill the ten. Never for project places only.
    if (claimed.length < most && named.length < limit && area.states !== 'projects') {
      const stated = new Set(wanted.flatMap((entry) => [norm(entry.name), norm(entry.lookup)]).filter(Boolean));
      const others = [...nearest.values()].filter((place) => FILL.includes(place.place) && !stated.has(norm(place.name)) && !seen.has(norm(place.name)) && !mentions(regionWords, place.name)).sort((a, b) => a.km - b.km);
      const before = named.length;
      for (const place of others.slice(0, limit - named.length)) {
        named.push(place.name);
        seen.add(norm(place.name));
        rows.push({ name: place.name, source: 'nearest', km: Math.round(place.km * 10) / 10, found: `Overpass, place=${place.place}`, stated: false, place: norm(place.name) });
      }
      notes.push(named.length > before ? `${claimed.length} suburbs stated, fewer than ${most}: the nearest ${named.length - before} others fill the rest ("stated": false).` : `${claimed.length} suburbs stated, fewer than ${most}, and no other places known around it to fill the rest.`);
    }
    result.named = named;
    result.suburbs = rows.map(({ place, ...row }) => ({ ...row, named: named.includes(row.name) }));
    result.ranked = true;
    return result;
  } catch (error) {
    if (!(error instanceof Unreachable)) throw error;
    result.origin = null;
    result.ranked = false;
    result.named = [];
    result.suburbs = [];
    result.unplaced = claimed.map(({ name, source }) => ({ name, source, why: 'not ranked: OpenStreetMap unreachable' }));
    result.why = `OpenStreetMap could not be reached (${error.message}). Nothing is ranked: name the business's stated region, with no suburbs, say so in "owner", and run npm run areas again later.`;
    result.offline = true;
    result.error = error.message;
    return result;
  }
}

/** One request to OpenStreetMap: the parsed answer, or an error naming what failed. */
export async function askOsm(url, form) {
  const res = await fetch(url, {
    method: form ? 'POST' : 'GET',
    body: form ? new URLSearchParams(form) : undefined,
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(90_000),
  }).catch((error) => {
    throw new Error(error?.cause?.code ?? error?.name ?? String(error));
  });
  if (!res.ok) throw new Error(`status ${res.status}`);
  return res.json();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log(HELP);
    process.exit(0);
  }
  const option = (name) => optionOf(args, name);
  const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);
  if (option('--audit')) {
    const dir = resolve(option('--audit'));
    const area = readJson(join(dir, 'data/area.json'));
    if (!area) {
      console.error(`areas: no data/area.json in ${dir}: write the suburbs the business claims first`);
      process.exit(2);
    }
    const place = readJson(join(dir, 'data/profile.json'))?.place ?? {};
    const pin = Array.isArray(place.pin) ? parseAt(place.pin.join(',')) : null;
    // Where it is: --at, else the base gbp-base.mjs found (the site's address where the profile hides its own), else
    // the pin.
    const given = option('--at') ? parseAt(option('--at')) : null;
    if (option('--at') && !given) {
      console.error('areas: --at is "<lat>,<lng>", such as -31.95,115.86');
      process.exit(2);
    }
    const base = readJson(join(dir, 'data/base.json'));
    const based = base && base.lat != null && base.lng != null ? parseAt(`${base.lat},${base.lng}`) : null;
    const at = given ?? based ?? pin;
    const from = given ? 'given (--at)' : based ? (base.from === 'site' ? `the business's address on its site, "${base.address}"` : "the Google profile's pin") : pin ? "the Google profile's pin" : null;
    const cacheFile = join(dir, 'data/osm-cache.json');
    console.log('areas: asking OpenStreetMap for what is not cached yet (Overpass can take a minute)');
    const result = await nearestAreas({
      area,
      region: area.region ?? '',
      at,
      address: option('--address') ?? place.address ?? null,
      keep: Number(option('--keep') ?? AUDIT_MOST),
      most: AUDIT_MOST,
      cache: readJson(cacheFile)?.answers ?? {},
      ask: askOsm,
      saved: (answers) => writeFileSync(cacheFile, `${JSON.stringify({ credit: CREDIT, answers }, null, 1)}\n`),
    });
    if (result.origin && from) result.origin.from = from;
    if (result.offline) result.why = `OpenStreetMap could not be reached (${result.error}). Nothing is ranked: run this again in a few minutes; still failing, list the suburbs the business names, unranked (references/gbp/paste.md).`;
    writeFileSync(join(dir, 'data/areas.json'), `${JSON.stringify(result, null, 1)}\n`);
    if (result.origin) console.log(`areas: from ${result.origin.from} (${result.origin.lat}, ${result.origin.lng})`);
    for (const note of result.notes) console.log(`areas: ${note}`);
    if (!result.ranked) {
      console.error(`areas: ${result.why}`);
      process.exit(result.offline ? 1 : 0);
    }
    console.log(`areas: ${result.named.length}, nearest first: ${result.named.join(', ') || 'none'} -> data/areas.json. ${CREDIT}`);
    process.exit(0);
  }
  const project = resolve(option('--project') ?? fileURLToPath(new URL('..', import.meta.url)));
  const plan = readJson(join(project, 'plan.json'));
  if (!plan?.serviceArea) {
    console.error('areas: plan.json has no "serviceArea" yet: record what the business claims first (agents/plan.md, "The service area")');
    process.exit(2);
  }
  const at = option('--at') ? parseAt(option('--at')) : null;
  if (option('--at') && !at) {
    console.error('areas: --at is "<lat>,<lng>", such as -31.95,115.86');
    process.exit(2);
  }
  const cacheFile = join(project, 'capture/osm-cache.json');
  const cache = readJson(cacheFile)?.answers ?? {};
  const gbpFile = join(project, 'capture/gbp.txt');
  console.log('areas: asking OpenStreetMap for what is not cached yet (Overpass can take a minute)');
  const result = await nearestAreas({
    area: plan.serviceArea,
    region: plan.region,
    gbp: existsSync(gbpFile) ? readFileSync(gbpFile, 'utf8') : '',
    inventory: readJson(join(project, 'capture/inventory.json')),
    at,
    address: option('--address'),
    keep: Number(option('--keep') ?? KEEP),
    cache,
    ask: askOsm,
    saved: (answers) => writeFileSync(cacheFile, `${JSON.stringify({ credit: CREDIT, answers }, null, 1)}\n`),
  });
  writeFileSync(join(project, 'capture/areas.json'), `${JSON.stringify(result, null, 1)}\n`);
  if (result.origin) console.log(`areas: from ${result.origin.from} (${result.origin.lat}, ${result.origin.lng})`);
  for (const [n, row] of result.suburbs.entries()) console.log(`${String(n + 1).padStart(3)} ${row.named ? 'named' : '     '} ${row.name.padEnd(24)} ${String(row.km).padStart(6)} km  ${row.found}${row.stated ? '' : ', not stated: nearest'}`);
  for (const row of result.unplaced) console.log(`    unplaced ${row.name}: ${row.why}`);
  for (const note of result.notes) console.log(`areas: ${note}`);
  if (!result.ranked) {
    console.error(`areas: ${result.why}`);
    process.exit(result.offline ? 1 : 0);
  }
  console.log(`areas: named ${result.named.length}: ${result.named.join(', ') || 'none'} -> capture/areas.json. ${CREDIT}`);
}
