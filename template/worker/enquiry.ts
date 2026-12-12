/**
 * Sends the enquiry form through Resend to the business's own inbox; nothing is stored. Every answer is JSON,
 * `{ ok: true }` or `{ ok: false, error, message, field? }`, and the form shows `message`. Only the form's own fields
 * (business.ts) are read, and the recipient never comes from the post. In order: POST only, from the site's own pages
 * (Origin, or Referer, must match), a few sends a minute from one address (`ENQUIRY_LIMIT`), the trap and the time
 * taken, Cloudflare Turnstile where business.ts has a site key, then each field, and each file against its `accept`.
 */
import type { EnquiryField, EnquiryFormSettings } from '../src/lib/business';
import { ELAPSED_FIELD, MIN_ELAPSED_MS, PAGE_FIELD, TRAP_FIELD, TURNSTILE_FIELD, TURNSTILE_ORIGIN } from '../src/lib/forms';

/** Cloudflare's Workers rate-limiting binding (wrangler.jsonc `ratelimits`). */
export interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  RESEND_API_KEY?: string;
  /** Turnstile's secret key, a host secret. Needed only where business.ts sets `live.turnstileSiteKey`. */
  TURNSTILE_SECRET_KEY?: string;
  /** Absent (a test, an old wrangler.jsonc): no limit. */
  ENQUIRY_LIMIT?: RateLimit;
}

/** From business.ts. `forms` is set only in live mode. */
export interface EnquirySite {
  name: string;
  /** The email names the page an enquiry came from. */
  url: string;
  form?: EnquiryFormSettings;
  forms?: { to: string; from: string };
  /** Turnstile's site key, set only in live mode: every enquiry then needs a token Siteverify passes. */
  turnstile?: string;
}

export const RESEND_URL = 'https://api.resend.com/emails';
export const SITEVERIFY_URL = `${TURNSTILE_ORIGIN}/turnstile/v0/siteverify`;

/**
 * The file types the worker knows, by extension. A file field takes a file only when its extension is in the field's
 * `accept` (as `.ext`, or through a type such as `image/*`) and its type agrees; with no `accept`, these. Not SVG or
 * HTML: either can carry a script.
 */
export const FILE_TYPES: Record<string, string[]> = {
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  png: ['image/png'],
  gif: ['image/gif'],
  webp: ['image/webp'],
  heic: ['image/heic', 'image/heif'],
  heif: ['image/heif', 'image/heic'],
  avif: ['image/avif'],
  tif: ['image/tiff'],
  tiff: ['image/tiff'],
  pdf: ['application/pdf'],
  doc: ['application/msword'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  xls: ['application/vnd.ms-excel'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  odt: ['application/vnd.oasis.opendocument.text'],
  rtf: ['application/rtf', 'text/rtf'],
  txt: ['text/plain'],
  csv: ['text/csv'],
  mp4: ['video/mp4'],
  mov: ['video/quicktime'],
  dwg: ['image/vnd.dwg', 'application/acad'],
  dxf: ['image/vnd.dxf', 'application/dxf'],
};

const DEFAULT_ACCEPT = Object.keys(FILE_TYPES)
  .map((ext) => `.${ext}`)
  .join(',');

/**
 * A file's extension must be accepted, and its type too: matching a listed type, or the extension's own where `.ext`
 * is listed. A browser that doesn't know a type sends none, so an empty or generic type rests on the extension.
 */
export function acceptsFile(accept: string, file: { name: string; type: string }): boolean {
  const tokens = accept
    .toLowerCase()
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean);
  const ext = /\.([a-z0-9]+)$/i.exec(file.name.trim())?.[1]?.toLowerCase();
  if (!ext) return false;
  const known = FILE_TYPES[ext];
  const types = tokens.filter((token) => !token.startsWith('.'));
  const matches = (type: string) => types.some((token) => (token.endsWith('/*') ? type.startsWith(token.slice(0, -1)) : type === token));
  const listed = tokens.includes(`.${ext}`);
  if (!listed && !(known ?? []).some(matches)) return false;
  const type = file.type.toLowerCase().split(';')[0].trim();
  if (!type || type === 'application/octet-stream') return true;
  return matches(type) || (listed && (!known || known.includes(type)));
}

/** "images or PDF", from an `accept` such as "image/*,.pdf". */
function kinds(accept: string): string {
  const words = accept.split(',').flatMap((raw) => {
    const token = raw.trim().toLowerCase();
    if (token.startsWith('.')) return [token.slice(1).toUpperCase()];
    if (token.endsWith('/*')) return [{ image: 'images', video: 'videos', audio: 'audio' }[token.slice(0, -2)] ?? `${token.slice(0, -2)} files`];
    const ext = Object.keys(FILE_TYPES).find((key) => FILE_TYPES[key].includes(token));
    return ext ? [ext.toUpperCase()] : [];
  });
  const unique = [...new Set(words.map((word) => (word === 'JPEG' ? 'JPG' : word)))];
  return unique.length > 1 ? `${unique.slice(0, -1).join(', ')} or ${unique.at(-1)}` : (unique[0] ?? 'other files');
}

/** Most characters in a one-line field and in a text box; most links in the whole enquiry. */
export const LIMITS = { line: 500, text: 5000, links: 3, fileBytes: 10 * 1024 * 1024, filesBytes: 10 * 1024 * 1024 } as const;

const MAX_BODY = { plain: 100 * 1024, files: LIMITS.filesBytes + 1024 * 1024 } as const;

const EMAIL = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[^\s@<>()[\],;:"]+$/;
const LINK = /\b(?:https?:\/\/|www\.)\S+/gi;

type Fail = { status: number; error: string; message: string; field?: string };

function json(status: number, body: Record<string, unknown>, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
}

const failed = ({ status, ...body }: Fail) => json(status, { ok: false, ...body });

const plainLabel = (label: string) => label.replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1');

const headerText = (text: string) => text.replace(/[\r\n"<>]+/g, ' ').replace(/\s+/g, ' ').trim();

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

interface Answer {
  field: EnquiryField;
  text: string;
  files: File[];
}

function readField(data: FormData, field: EnquiryField): Answer | Fail {
  const label = plainLabel(field.label);
  const bad = (status: number, error: string, message: string): Fail => ({ status, error, message, field: field.name });
  const strings = data.getAll(field.name).filter((value): value is string => typeof value === 'string');

  if (field.type === 'file') {
    const files = data.getAll(field.name).filter((value): value is File => typeof value !== 'string' && value.size > 0);
    if (field.required && !files.length) return bad(400, 'required', `${label} is needed.`);
    if (files.length > (field.max ?? 1)) return bad(400, 'too_many_files', `${label}: send up to ${field.max ?? 1} files.`);
    if (files.some((file) => file.size > LIMITS.fileBytes)) return bad(413, 'too_large', `${label}: each file can be up to 10 MB.`);
    const accept = field.accept?.trim() || DEFAULT_ACCEPT;
    if (files.some((file) => !acceptsFile(accept, file))) {
      const takes = field.accept?.trim() ? kinds(accept) : 'a photo, a PDF or a document';
      return bad(415, 'file_type', `${label}: that type of file can't be sent here. Choose ${takes}.`);
    }
    return { field, text: files.map((file) => file.name).join(', '), files };
  }
  if (field.type === 'checkboxes') {
    const ticked = strings.filter((value) => field.options?.includes(value));
    if (ticked.length !== strings.length) return bad(400, 'invalid', `${label}: choose from the list.`);
    if (field.required && !ticked.length) return bad(400, 'required', `${label}: choose at least one.`);
    return { field, text: ticked.join(', '), files: [] };
  }
  if (field.type === 'checkbox') {
    if (field.required && !strings.length) return bad(400, 'required', `${label} is needed.`);
    return { field, text: strings.length ? 'Yes' : '', files: [] };
  }
  const value = (strings[0] ?? '').trim();
  if (field.required && !value) return bad(400, 'required', `${label} is needed.`);
  if (value && (field.type === 'select' || field.type === 'radio') && !field.options?.includes(value)) {
    return bad(400, 'invalid', `${label}: choose from the list.`);
  }
  const most = field.type === 'textarea' ? LIMITS.text : LIMITS.line;
  if (value.length > most) return bad(400, 'too_long', `${label} can be up to ${most} characters.`);
  if (value && field.type === 'email' && !EMAIL.test(value)) return bad(400, 'invalid', `${label} doesn't look like an email address.`);
  return { field, text: value, files: [] };
}

function sender(answers: Answer[]): string {
  const by = (test: (field: EnquiryField) => boolean) => answers.find((answer) => answer.text && test(answer.field))?.text ?? '';
  const whole = by((field) => field.autoComplete === 'name' || /^(full[-_ ]?)?name$/i.test(field.name));
  const parts = [by((field) => field.autoComplete === 'given-name'), by((field) => field.autoComplete === 'family-name')].filter(Boolean).join(' ');
  return headerText(whole || parts || by((field) => field.type === 'email'));
}

/** A browser posting the form names the page's site in Origin, or at least Referer. A script that sends neither: refused. */
function fromThisSite(request: Request): boolean {
  const own = new URL(request.url).origin;
  const origin = request.headers.get('origin');
  if (origin) return origin === own;
  const referer = request.headers.get('referer');
  if (!referer) return false;
  try {
    return new URL(referer).origin === own;
  } catch {
    return false;
  }
}

type Verdict = 'passed' | 'failed' | 'unreachable';

/** Siteverify, with the visitor's address; a token is good once, for five minutes. */
async function checkTurnstile(token: string, secret: string, ip: string | null): Promise<Verdict> {
  try {
    const answer = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!answer.ok) {
      console.error(`enquiry: Turnstile answered ${answer.status}`);
      return 'unreachable';
    }
    const verdict = (await answer.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (verdict.success === true) return 'passed';
    console.error(`enquiry: Turnstile refused the token: ${(verdict['error-codes'] ?? []).join(', ') || 'no reason given'}`);
    return 'failed';
  } catch (error) {
    console.error(`enquiry: Turnstile could not be reached: ${error instanceof Error ? error.message : String(error)}`);
    return 'unreachable';
  }
}

/** The sends go out with a plain `fetch` (Resend, Siteverify), so a test replaces `globalThis.fetch`. */
export async function handleEnquiry(request: Request, env: Env, site: EnquirySite): Promise<Response> {
  if (request.method !== 'POST') {
    return json(405, { ok: false, error: 'method', message: 'Send the form with POST.' }, { allow: 'POST' });
  }
  if (!fromThisSite(request)) {
    return failed({ status: 403, error: 'origin', message: 'The form can only be sent from this site.' });
  }
  const ip = request.headers.get('cf-connecting-ip');
  if (env.ENQUIRY_LIMIT) {
    let allowed = true;
    try {
      allowed = (await env.ENQUIRY_LIMIT.limit({ key: `enquiry:${ip ?? 'unknown'}` })).success;
    } catch (error) {
      // The limit is a guard, not the gate: the other checks still run.
      console.error(`enquiry: the rate limit could not be checked: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (!allowed) {
      return json(
        429,
        { ok: false, error: 'rate_limited', message: 'Several messages have just been sent from here. Wait a minute, then send it again.' },
        { 'retry-after': '60' },
      );
    }
  }
  const form = site.form;
  const forms = site.forms;
  const key = env.RESEND_API_KEY;
  if (!form || !forms?.to || !forms.from || !key) {
    // A preview, a site whose `live.forms` is not set, or a host without the key.
    return failed({ status: 503, error: 'not_configured', message: 'This form is not set up to send yet.' });
  }
  if (site.turnstile && !env.TURNSTILE_SECRET_KEY) {
    // The widget is on the page but nothing can check its token: refuse rather than let every send through.
    console.error('enquiry: business.ts sets live.turnstileSiteKey, but the host has no TURNSTILE_SECRET_KEY');
    return failed({ status: 503, error: 'not_configured', message: 'This form is not set up to send yet.' });
  }
  const type = request.headers.get('content-type') ?? '';
  if (!/^(multipart\/form-data|application\/x-www-form-urlencoded)\b/i.test(type)) {
    return failed({ status: 415, error: 'content_type', message: 'Send the form as form data.' });
  }
  const most = form.fields.some((field) => field.type === 'file') ? MAX_BODY.files : MAX_BODY.plain;
  if (Number(request.headers.get('content-length') ?? 0) > most) {
    return failed({ status: 413, error: 'too_large', message: 'The form is too large to send.' });
  }

  let data: FormData;
  try {
    data = await request.formData();
  } catch {
    return failed({ status: 400, error: 'bad_request', message: 'The form could not be read.' });
  }

  // The trap (always sent, empty) filled in or missing: a bot. Answered as sent, so it doesn't try another way.
  const trap = data.get(TRAP_FIELD);
  if (typeof trap !== 'string' || trap !== '') return json(200, { ok: true });
  const elapsed = Number(data.get(ELAPSED_FIELD));
  if (!Number.isFinite(elapsed) || elapsed < MIN_ELAPSED_MS) {
    return failed({ status: 400, error: 'too_fast', message: 'That was sent very quickly. Wait a few seconds, then send it again.' });
  }
  if (site.turnstile && env.TURNSTILE_SECRET_KEY) {
    const token = data.get(TURNSTILE_FIELD);
    if (typeof token !== 'string' || !token || token.length > 2048) {
      return failed({ status: 400, error: 'challenge', message: "Wait for the check that you're a person to finish, then send it again." });
    }
    const verdict = await checkTurnstile(token, env.TURNSTILE_SECRET_KEY, ip);
    if (verdict === 'unreachable') {
      return failed({ status: 502, error: 'challenge_unreachable', message: "The check that you're a person couldn't be finished. Try again in a minute." });
    }
    if (verdict === 'failed') {
      return failed({ status: 400, error: 'challenge', message: "The check that you're a person didn't pass, or ran out. Let it run again, then send it." });
    }
  }

  const answers: Answer[] = [];
  for (const field of form.fields) {
    const answer = readField(data, field);
    if ('status' in answer) return failed(answer);
    answers.push(answer);
  }
  const given = answers.filter((answer) => answer.text);
  if (!given.length) return failed({ status: 400, error: 'empty', message: 'The form is empty.' });
  const files = answers.flatMap((answer) => answer.files);
  if (files.reduce((sum, file) => sum + file.size, 0) > LIMITS.filesBytes) {
    return failed({ status: 413, error: 'too_large', message: 'The files come to more than 10 MB together.' });
  }
  const links = given.reduce((sum, answer) => sum + (answer.files.length ? 0 : (answer.text.match(LINK)?.length ?? 0)), 0);
  if (links > LIMITS.links) {
    return failed({ status: 400, error: 'too_many_links', message: `An enquiry can have up to ${LIMITS.links} links.` });
  }

  const replyTo = answers.find((answer) => answer.field.type === 'email' && answer.text)?.text;
  const who = sender(answers);
  const page = data.get(PAGE_FIELD);
  const from = typeof page === 'string' && page.startsWith('/') && !page.startsWith('//') ? new URL(page, site.url).href : site.url;
  const text = [
    ...given.map((answer) => `${plainLabel(answer.field.label)}:\n${answer.text}`),
    `Sent from ${from}`,
    replyTo ? `Reply to this email to answer ${who || replyTo}.` : 'No email address was given: reply by phone if one is above.',
  ].join('\n\n');

  const body = {
    from: `"${headerText(`${site.name} website`)}" <${forms.from}>`,
    to: [forms.to],
    ...(replyTo ? { reply_to: replyTo } : {}),
    subject: headerText(`Website enquiry${who ? ` from ${who}` : ''}`).slice(0, 200),
    text,
    ...(files.length
      ? { attachments: await Promise.all(files.map(async (file) => ({ filename: headerText(file.name) || 'file', content: toBase64(new Uint8Array(await file.arrayBuffer())) }))) }
      : {}),
  };

  try {
    const sent = await fetch(RESEND_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!sent.ok) {
      // Resend's words only, never what the visitor wrote.
      console.error(`enquiry: Resend answered ${sent.status}: ${(await sent.text()).slice(0, 300)}`);
      return failed({ status: 502, error: 'send_failed', message: 'The enquiry could not be sent.' });
    }
  } catch (error) {
    console.error(`enquiry: Resend could not be reached: ${error instanceof Error ? error.message : String(error)}`);
    return failed({ status: 502, error: 'send_failed', message: 'The enquiry could not be sent.' });
  }
  return json(200, { ok: true });
}
