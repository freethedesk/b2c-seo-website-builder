/**
 * What the site measures. `Measure` loads Google's tag, only where `business.live.analyticsId` is set; without it every
 * call here does nothing.
 */

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export const MEASUREMENT_ID = /^G-[A-Z0-9]{4,20}$/;

/** The events a pressed link sends. A sent enquiry is GA4's own `generate_lead`; the sign-up box is `newsletter_signup`. */
export type LinkEvent = 'call_click' | 'email_click' | 'directions_click' | 'booking_click';

const MAPS = /^https?:\/\/(?:(?:www\.|maps\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.apple\.com)/i;

/** A main action that is the map ("Visit the store") is a directions press, not a booking. Other links: none. */
export function eventForLink(href: string, booking?: string): LinkEvent | null {
  if (href.startsWith('tel:')) return 'call_click';
  if (href.startsWith('mailto:')) return 'email_click';
  if (MAPS.test(href)) return 'directions_click';
  if (booking && href === booking) return 'booking_click';
  return null;
}

/** Never pass what a visitor typed: an event says only that something happened, and where. */
export function sendEvent(name: LinkEvent | 'generate_lead' | 'newsletter_signup' | 'chat_open', params: Record<string, string> = {}) {
  if (typeof window === 'undefined') return;
  window.gtag?.('event', name, params);
}
