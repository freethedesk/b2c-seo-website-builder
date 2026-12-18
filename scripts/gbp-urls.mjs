#!/usr/bin/env node
/**
 * The Google addresses the profile audit's listing hunt and rival searches open (agents/profile.md): every form of a
 * phone number, each name, a trade at an address, each main service at the business's base, place pages, and the
 * Search panel. Node's own modules only. `--help` gives the rules.
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HELP = `usage: node scripts/gbp-urls.mjs [--city <city> | --centre <lat,lng[,zoom]>] [--phone "<phone>" ...]
  [--name "<name>" ...] [--trade "<trade>" ...] [--address "<street address>" ...] [--service "<service>" ...]
  [--place "<name>=<ftid>" ...] [--kg <kg id>] [--batch <tabId>]
Prints one address a line; with --batch, a browser_batch list for one tab instead: navigate, a 10 s wait, and
place.js's 'where' (stored as gbp_place) to say where each search landed. Keep a batch to 3 or 4 searches: past about
40 s the whole call times out. Maps pages need no pace; the Search panel (--kg) is one paced Google page.
  --phone    every form of it, since forms can land on different listings or on "can't find" (one audit found the
             listing by the spaced form alone, another by the bare digits alone): bare digits, spaced, (08) for a
             landline, and +61 (a 1300, 1800 or 13 number too). A bare-digit search can stay blank for 10 s or more:
             read the tab's title before calling it not found.
  --centre   searches carry /@lat,lng,zoom: with none, Maps centres on this Chrome's own location, so a business
             elsewhere gets the wrong feed and a wrong "can't find". --city knows Australia's capitals and some
             regional centres, and Auckland and Wellington; --centre takes any point (the business's base, from
             data/base.json, at 13z, loads more of a stalled city-wide feed).
  --trade    "<trade>" at the centre, and with --address, "<trade> <address>" at 18z: the same trade's listings at
             that address (a shared office or a building), since a bare-address search lists only some places.
  --service  one of the business's main services, searched at the centre at 13z: its rivals for that service.
  --place    the place page that carries the whole record (place.js): maps/place/<name>/data=!4m2!3m1!1s<ftid>.
  --kg       the Search panel for a place's knowledge id (/g/...): google.com/search?kgmid=<kg>&hl=en.`;

export const CITIES = {
  perth: [-31.95, 115.86, 11], sydney: [-33.87, 151.21, 11], melbourne: [-37.81, 144.96, 11], brisbane: [-27.47, 153.02, 11],
  adelaide: [-34.93, 138.6, 11], hobart: [-42.88, 147.33, 11], canberra: [-35.28, 149.13, 11], darwin: [-12.46, 130.84, 11],
  newcastle: [-32.93, 151.78, 11], 'gold coast': [-28.02, 153.4, 11], 'sunshine coast': [-26.65, 153.09, 11],
  geelong: [-38.15, 144.36, 11], wollongong: [-34.42, 150.89, 11], bunbury: [-33.33, 115.64, 12], mandurah: [-32.53, 115.72, 12],
  townsville: [-19.26, 146.82, 11], cairns: [-16.92, 145.77, 11], toowoomba: [-27.56, 151.95, 12],
  auckland: [-36.85, 174.76, 11], wellington: [-41.29, 174.78, 11],
};
const WHERE = "(0,eval)('(' + localStorage.getItem('gbp_place') + ')')('where')";

/** Every form a phone number is searched in. */
export function phoneForms(phone) {
  let d = String(phone).replace(/\D/g, '');
  if (d.startsWith('61')) d = d.slice(2).startsWith('0') ? d.slice(2) : `0${d.slice(2)}`;
  if (d.length === 10 && d.startsWith('04')) return [d, `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`, `+61 ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7)}`];
  if (d.length === 10 && ['02', '03', '07', '08'].includes(d.slice(0, 2))) return [d, `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}`, `(${d.slice(0, 2)}) ${d.slice(2, 6)} ${d.slice(6)}`, `+61 ${d[1]} ${d.slice(2, 6)} ${d.slice(6)}`];
  if (d.length === 10 && ['1300', '1800'].includes(d.slice(0, 4))) return [d, `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`, `+61 ${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`];
  if (d.length === 6 && d.startsWith('13')) return [d, `${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4)}`, `+61 ${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4)}`];
  return d && d !== String(phone) ? [d, String(phone)] : [String(phone)];
}

const plus = (text) => encodeURIComponent(text).replace(/%20/g, '+');

export function searchUrl(query, centre = null, zoom = null) {
  const tail = centre ? `/@${centre[0]},${centre[1]},${zoom ?? centre[2]}z` : '';
  return `https://www.google.com/maps/search/${plus(query)}${tail}?hl=en`;
}

export function placeUrl(name, ftid) {
  if (!/^0x[0-9a-f]+:0x[0-9a-f]+$/.test(ftid)) throw new Error(`gbp-urls: an ftid is 0x...:0x..., not "${ftid}"`);
  return `https://www.google.com/maps/place/${plus(name || 'place')}/data=!4m2!3m1!1s${ftid}?hl=en`;
}

export const panelUrl = (kg) => `https://www.google.com/search?kgmid=${encodeURIComponent(kg).replace(/%2F/g, '/')}&hl=en`;

/** "lat,lng[,zoom]" or a city's name: [lat, lng, zoom]. */
export function centreOf({ centre = null, city = null } = {}) {
  if (centre) {
    const [lat, lng, zoom] = String(centre).split(',').map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error(`gbp-urls: --centre is lat,lng[,zoom], not "${centre}"`);
    return [lat, lng, Number.isFinite(zoom) ? zoom : 11];
  }
  if (city) {
    const known = CITIES[String(city).toLowerCase()];
    if (!known) throw new Error(`gbp-urls: no centre known for "${city}": give --centre lat,lng[,zoom]`);
    return known;
  }
  return null;
}

export function urls({ phones = [], names = [], trades = [], addresses = [], services = [], places = [], kg = null, centre = null }) {
  const out = [];
  for (const phone of phones) out.push(...phoneForms(phone).map((form) => searchUrl(form, centre)));
  out.push(...names.map((name) => searchUrl(name, centre)));
  for (const trade of trades) {
    out.push(searchUrl(trade, centre));
    out.push(...addresses.map((address) => searchUrl(`${trade} ${address}`, centre, 18)));
  }
  if (!trades.length) out.push(...addresses.map((address) => searchUrl(address, centre, 18)));
  out.push(...services.map((service) => searchUrl(service, centre, 13)));
  for (const place of places) {
    const at = place.lastIndexOf('=');
    out.push(placeUrl(place.slice(0, at), place.slice(at + 1)));
  }
  if (kg) out.push(panelUrl(kg));
  return [...new Set(out)];
}

export function batch(list, tabId) {
  return list.flatMap((url) => [
    { name: 'navigate', input: { tabId, url } },
    { name: 'computer', input: { action: 'wait', duration: 10, tabId } },
    { name: 'javascript_tool', input: { action: 'javascript_exec', tabId, text: WHERE } },
  ]);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || !args.length) {
    console.log(HELP);
    process.exit(args.length ? 0 : 2);
  }
  const all = (flag) => args.flatMap((arg, i) => (arg === flag && args[i + 1] !== undefined ? [args[i + 1]] : []));
  const one = (flag) => all(flag)[0] ?? null;
  try {
    const centre = centreOf({ centre: one('--centre'), city: one('--city') });
    if (!centre) console.error('gbp-urls: no --city or --centre: Maps will centre on this Chrome\'s own location');
    const list = urls({ phones: all('--phone'), names: all('--name'), trades: all('--trade'), addresses: all('--address'), services: all('--service'), places: all('--place'), kg: one('--kg'), centre });
    const tab = one('--batch');
    console.log(tab === null ? list.join('\n') : JSON.stringify(batch(list, Number(tab))));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
}
