/** The enquiry form's endpoint, and the spam-check fields the form adds and the worker reads (worker/enquiry.ts). */
import type { Business, EnquiryField } from '@/lib/business';

/** The worker's address on the host (wrangler.jsonc sends `/api/*` to it). */
export const ENQUIRY_PATH = '/api/enquiry';

/** A field no person sees or reaches. Only a bot fills it in; the worker drops the enquiry but answers as if sent. */
export const TRAP_FIELD = '_website';

/** The time the form was open, not a clock time, so a visitor's wrong clock can't fail a real enquiry. */
export const ELAPSED_FIELD = '_elapsed';

export const PAGE_FIELD = '_page';

/** Sent sooner than this after the form opened: a bot. */
export const MIN_ELAPSED_MS = 3000;

/** None unless live with `live.forms`. Plain code only: the worker imports this file. */
export function enquiryEndpoint(business: Pick<Business, 'live'>): string | undefined {
  return business.live?.mode === 'live' && business.live.forms ? ENQUIRY_PATH : undefined;
}

/** Where Turnstile's widget loads from; the site's CSP must allow it as a script and a frame. */
export const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';
export const TURNSTILE_SCRIPT = `${TURNSTILE_ORIGIN}/turnstile/v0/api.js?render=explicit`;

/** The token's field: Turnstile adds it inside the form by itself. */
export const TURNSTILE_FIELD = 'cf-turnstile-response';

/** The Turnstile site key, only where the form posts (a preview loads nothing). */
export function turnstileSiteKey(business: Pick<Business, 'live'>): string | undefined {
  return enquiryEndpoint(business) ? business.live?.turnstileSiteKey?.trim() || undefined : undefined;
}

/**
 * Most characters a typed answer takes, by kind: the form's `maxLength` and the worker's check both read these, so the
 * two ends never disagree. A select's or a choice's answer is bounded by its options instead.
 */
export const FIELD_MAX = { name: 120, email: 150, phone: 40, postcode: 16, password: 128, line: 255, note: 5000 } as const;

/** The kind of answer a field takes, by its type, then its autofill hint or name. */
export function fieldMax(field: Pick<EnquiryField, 'type' | 'name' | 'autoComplete'>): number {
  if (field.type === 'textarea') return FIELD_MAX.note;
  if (field.type === 'email') return FIELD_MAX.email;
  if (field.type === 'tel') return FIELD_MAX.phone;
  if (/^(name|given-name|family-name)$/.test(field.autoComplete ?? '') || /name$/i.test(field.name)) return FIELD_MAX.name;
  return FIELD_MAX.line;
}

/** Each file's most bytes, and all of an enquiry's together. */
export const FILE_MAX_BYTES = 10 * 1024 * 1024;

const EMAIL = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[^\s@<>()[\],;:"]+$/;

/** A label as plain words: a checkbox's may link a page, as Markdown. */
export const plainLabel = (label: string) => label.replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1');

export interface FieldProblem {
  status: number;
  error: string;
  /** Names the field, so it reads alone in the form's list of problems. */
  message: string;
}

/**
 * What is wrong with one field's answer, or null: what it says as typed (`strings`) and the files chosen. The form
 * checks with this before sending and the worker checks again, so a visitor sees the worker's words before the send.
 */
export function fieldProblem(field: EnquiryField, strings: string[], files: { size: number }[] = []): FieldProblem | null {
  const label = plainLabel(field.label);
  const bad = (status: number, error: string, message: string): FieldProblem => ({ status, error, message });
  if (field.type === 'file') {
    if (field.required && !files.length) return bad(400, 'required', `${label} is needed.`);
    if (files.length > (field.max ?? 1)) return bad(400, 'too_many_files', `${label}: send up to ${field.max ?? 1} files.`);
    if (files.some((file) => file.size > FILE_MAX_BYTES)) return bad(413, 'too_large', `${label}: each file can be up to 10 MB.`);
    return null;
  }
  if (field.type === 'checkboxes') {
    const ticked = strings.filter((value) => field.options?.includes(value));
    if (ticked.length !== strings.length) return bad(400, 'invalid', `${label}: choose from the list.`);
    if (field.required && !ticked.length) return bad(400, 'required', `${label}: choose at least one.`);
    return null;
  }
  if (field.type === 'checkbox') return field.required && !strings.length ? bad(400, 'required', `${label} is needed.`) : null;
  const value = (strings[0] ?? '').trim();
  if (field.required && !value) return bad(400, 'required', `${label} is needed.`);
  if (value && (field.type === 'select' || field.type === 'radio') && !field.options?.includes(value)) {
    return bad(400, 'invalid', `${label}: choose from the list.`);
  }
  const most = fieldMax(field);
  if (value.length > most) return bad(400, 'too_long', `${label} can be up to ${most} characters.`);
  if (value && field.type === 'email' && !EMAIL.test(value)) return bad(400, 'invalid', `${label} doesn't look like an email address.`);
  return null;
}
