/**
 * Fetching for the capture: one bounded GET at a time. Everything fetched comes from a site we do not control, so
 * it is treated as data: only http(s) is followed, private addresses are refused and sizes are capped.
 */
import { setTimeout as wait } from 'node:timers/promises';

/* To settle before release: the capture introduces itself as a desktop browser, because many sites refuse
   anything else, and it does not read robots.txt rules. */
export const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

const PRIVATE = [
  /^localhost$/, /\.local$/, /\.internal$/, /^127\./, /^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./, /^0\./, /^\[?::1\]?$/, /^\[?f[cd][0-9a-f]{2}:/, /^\[?fe80:/,
];
const allowed = new Set();

/** The site being captured is allowed whatever its address (a site under development on this machine). */
export function allowHost(hostname) {
  allowed.add(hostname.toLowerCase());
}

/** A page may name any address for an image: one on this machine or network is never fetched. */
export function isPublicUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  return allowed.has(host) || !PRIVATE.some((pattern) => pattern.test(host));
}

/**
 * GET a URL. Never throws: `{ ok, status, url (after redirects), type, bytes }` or `{ ok: false, error }`.
 * A dropped connection or a busy server (429, 502, 503, 504) is tried once more after a pause.
 */
export async function get(url, options = {}) {
  const first = await getOnce(url, options);
  if (first.ok || !(first.status === 0 || [429, 502, 503, 504].includes(first.status)) || first.error === 'not a public http(s) address') return first;
  // "Too many requests" is the site asking for a slower pace: wait as long as it says (a minute at most), then
  // longer each time. Anything else gets one more try.
  const waits = first.status === 429 ? [options.retryAfter ?? 5000, 20_000, 45_000] : [options.retryAfter ?? 3000];
  let last = first;
  for (const pause of waits) {
    await wait(Math.min(60_000, Math.max(pause, (last.retryAfter ?? 0) * 1000)));
    last = await getOnce(url, options);
    if (last.ok || last.status !== 429) return last;
  }
  return last;
}

async function getOnce(url, { timeout = 30_000, maxBytes = 40 * 1024 * 1024, accept = '*/*' } = {}) {
  if (!isPublicUrl(url)) return { ok: false, status: 0, url, error: 'not a public http(s) address' };
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(timeout),
      headers: { 'User-Agent': USER_AGENT, Accept: accept },
    });
    if (!isPublicUrl(res.url)) return { ok: false, status: 0, url: res.url, error: 'redirected to a private address' };
    if (Number(res.headers.get('content-length') ?? 0) > maxBytes) {
      await res.body?.cancel();
      return { ok: false, status: res.status, url: res.url, error: 'too large' };
    }
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > maxBytes) return { ok: false, status: res.status, url: res.url, error: 'too large' };
    const ok = res.status === 200;
    const retryAfter = Number(res.headers.get('retry-after')) || 0;
    return { ok, status: res.status, url: res.url, type: res.headers.get('content-type') ?? '', bytes, ...(ok ? {} : { error: `status ${res.status}` }), ...(retryAfter ? { retryAfter } : {}) };
  } catch (error) {
    return { ok: false, status: 0, url, error: error?.cause?.code ?? error?.name ?? String(error) };
  }
}

/**
 * A page's bytes as text. The header's charset, else the page's own meta charset, else UTF-8: a bare "text/html"
 * read as Latin-1 turns every UTF-8 apostrophe into "â".
 */
export function decodeHtml(bytes, type = '') {
  const header = /charset=["']?([\w-]+)/i.exec(type)?.[1];
  const meta = header ? null : /<meta[^>]+charset=["']?([\w-]+)/i.exec(bytes.subarray(0, 4096).toString('latin1'))?.[1];
  for (const label of [header, meta, 'utf-8']) {
    if (!label) continue;
    try {
      return new TextDecoder(label).decode(bytes);
    } catch {
      /* A charset this runtime does not know: try the next. */
    }
  }
  return bytes.toString('utf8');
}

export const sleep = (ms) => (ms > 0 ? wait(ms) : Promise.resolve());
