/**
 * What the site measures, and how an event is sent. Nothing here loads Google's tag: `Measure` does, and only for a
 * site whose `business.live.analyticsId` is set. With no tag every call below does nothing.
 */

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/** A GA4 measurement ID: "G-" then capitals and digits. Checked before it is written into a page. */
export const MEASUREMENT_ID = /^G-[A-Z0-9]{4,20}$/;

/** The events a pressed link sends. A sent enquiry is GA4's own `generate_lead`; the sign-up box is `newsletter_signup`. */
export type LinkEvent = 'call_click' | 'email_click' | 'directions_click' | 'booking_click';

const MAPS = /^https?:\/\/(?:(?:www\.|maps\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.apple\.com)/i;

/**
 * The event for a link, by where it goes: a phone number, an email address, a map, or the site's main action where
 * that leaves the site for a booking system (`booking`, its address as the page writes it). Every other link: none.
 * A main action that is the map ("Visit the store") is a directions press, not a booking.
 */
export function eventForLink(href: string, booking?: string): LinkEvent | null {
  if (href.startsWith('tel:')) return 'call_click';
  if (href.startsWith('mailto:')) return 'email_click';
  if (MAPS.test(href)) return 'directions_click';
  if (booking && href === booking) return 'booking_click';
  return null;
}

/** Sends one event. Never pass what a visitor typed: an event says that something happened and where. */
export function sendEvent(name: LinkEvent | 'generate_lead' | 'newsletter_signup' | 'chat_open', params: Record<string, string> = {}) {
  if (typeof window === 'undefined') return;
  window.gtag?.('event', name, params);
}
