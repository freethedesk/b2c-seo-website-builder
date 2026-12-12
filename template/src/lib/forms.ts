/** The enquiry form's endpoint, and the spam-check fields the form adds and the worker reads (worker/enquiry.ts). */
import type { Business } from '@/lib/business';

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
