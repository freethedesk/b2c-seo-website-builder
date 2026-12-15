/**
 * A site's facts about its business, in one object (src/content/business.ts): every component reads them here, so a
 * fact can't differ between two places. Every value comes from the business's own words.
 */

import type { GlyphName } from '@/components/site/icons';
import { siteHref } from '@/lib/paths';

export type DayCode = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface OpeningHours {
  /** As a person reads it: "Monday to Friday". */
  days: string;
  dayCodes: DayCode[];
  /** 24-hour "HH:MM"; absent when closed. */
  opens?: string;
  closes?: string;
  /** As a person reads it: "7am – 7pm", or "Closed". */
  label: string;
  /** By appointment, no set times: OpenNow never calls the day closed. Absent: a row with no times is a closed day. */
  appointment?: boolean;
}

export interface Review {
  author: string;
  /** As Google shows it: "a month ago". */
  date: string;
  text: string;
  /** The pages it is about, by path, decided by reading the review, never by keyword. None for a general review. */
  about?: string[];
}

/** Real five-star Google reviews, verbatim. The rating and count show only where the display rules allow. */
export interface Reviews {
  rating: number;
  count: number;
  /** All its reviews on Google: every carousel links here. */
  url: string;
  /** Newest first. Each page shows its own twelve (lib/reviews.ts). */
  fiveStar: Review[];
}

export interface Business {
  slug: string;
  name: string;
  /** The live site: canonical URL and structured data. */
  url: string;
  phone: string;
  phoneHref: string;
  /**
   * Labelled lines ("Sales", "Service"), all listed in the footer and the enquiry band; `phone` stays the one the
   * single call buttons use. With two or more `header: true` lines, a desktop header shows each and a phone's Call
   * opens a list (`CallMenu`). Absent: `phone` alone.
   */
  phones?: PhoneLine[];
  email?: string;
  /**
   * Licence numbers as the original writes them ("EC1234", "BRN: 4321"): listed in the footer, and the trust line
   * (`services.kicker`) may name one. Never guessed.
   */
  licences?: Licence[];
  /**
   * The business's own booking system, linked, never copied; with none, a page of the site (`/contact/`). Read it
   * through `bookingLink`.
   */
  bookingUrl?: string;
  /**
   * The booking link's words and which button leads. Absent: "Book online" (calendar), booking first. A trade's form is
   * "Get a Free Quote" (`quote`); `callFirst` fills Call and outlines the form. A walk-in business with no bookings
   * leads with its address (`pin`, "Visit the store").
   */
  bookingAction?: { label: string; icon: 'calendar' | 'quote' | 'pin'; callFirst?: boolean };
  /** The main location's address: the info bar, the footer and the map block show it. */
  address: Address;
  /**
   * Every location, the main one included, where there are several: the contact block lists them all, and the business
   * markup gives each an entry. Absent: `address` alone.
   */
  locations?: Location[];
  geo?: { lat: number; lng: number };
  /** Google Maps' embed address, as its Share > Embed a map gives it, or a My Maps embed (`isMapEmbed`). */
  mapEmbed?: string;
  /**
   * The address on Google Maps (the original's own link where it has one): the info bar, the footer, the contact panel
   * and a contact line `{ key: 'address' }` link the address to it, in a new tab, nofollow.
   */
  mapLink?: string;
  hours: OpeningHours[];
  timeZone: string;
  social?: { facebook?: string; instagram?: string; youtube?: string; x?: string; linkedin?: string; tiktok?: string };
  logo: { src: string; width: number; height: number };
  /** schema.org type for the business: `Physiotherapy`, `AutoRepair`, `Plumber`, or `LocalBusiness`. */
  schemaType: string;
  /**
   * An AHPRA-registered health profession (physio, chiro, osteo, dental, medical, psychology, podiatry, optometry, OT,
   * pharmacy, Chinese medicine, nursing): National Law s133 bans testimonials in its advertising, so no reviews or
   * rating.
   */
  regulatedHealth: boolean;
  reviews?: Reviews;
  /**
   * The live site's enquiry form, field for field (`EnquiryBand`, `EnquiryCard`), on the service pages and the contact
   * page. It sends only in live mode with `live.forms`. Absent: no form.
   */
  enquiryForm?: EnquiryFormSettings;
  /**
   * The privacy page's path: the plan's page marked `privacy` (a stub in a preview). Every form asking for a visitor's
   * details links it (`PrivacyLine`), and the footer does where its columns don't.
   */
  privacy: string;
  /**
   * The original's chat, kept (`ChatButton`): `provider` as the inventory's `addons` names it, `label` the button's
   * words (default "Chat with us"), `greeting` its opening message word for word, `script` where it loads from.
   * Until live, a message is marked "Not sent", with the phone and email. Absent: no chat.
   */
  chat?: { provider: string; label?: string; greeting?: string; script?: string };
  /** The switches for the real site. Absent: a preview that measures nothing. Nothing secret: every value is public. */
  live?: {
    /**
     * The GA4 ID ("G-XXXXXXXXXX"): every page loads Google's tag and sends the events in docs/components.md,
     * "Measuring". Its own switch: a preview may measure, to test the events.
     */
    analyticsId?: string;
    /**
     * `'live'` (lib/live.ts): noindex comes off all but private pages, the Search Console tag goes in, and robots.txt
     * allows crawling. The build refuses it while `url` isn't the real address, a form lacks `forms`, a sign-up box
     * lacks `footer.signup.send`, or a page is still "not built yet". Absent or `'preview'`: noindex everywhere,
     * robots.txt blocks all. It changes what is built, not where it is published.
     */
    mode?: 'preview' | 'live';
    /** The `content` of Google's site-verification meta tag (Search Console's HTML-tag method). Live mode only. */
    searchConsole?: string;
    /**
     * Where the enquiry form sends in live mode (worker/enquiry.ts): `to` the business's inbox; `from` an address on a
     * domain verified in the Resend account whose key is on the host (`RESEND_API_KEY`). Replies go to the visitor. The
     * sign-up box needs nothing here (`footer.signup.send`).
     */
    forms?: { to: string; from: string };
    /**
     * The site key of a Cloudflare Turnstile widget (public, "0x4AAAA..."): the live form then shows Cloudflare's check
     * that a person is sending, and the worker refuses an enquiry without a good token. Its secret goes on the host only
     * (`TURNSTILE_SECRET_KEY`), never here. Absent: no check, and the form sends as before.
     */
    turnstileSiteKey?: string;
  };
}

export interface Address {
  street: string;
  suburb: string;
  state: string;
  postcode: string;
  note?: string;
}

/** One location as its site gives it. Its phone and hours, where absent, are the business's. */
export interface Location {
  /** What the business calls it: "Fremantle", "Head office". */
  name: string;
  address: Address;
  phone?: string;
  phoneHref?: string;
  hours?: OpeningHours[];
  geo?: { lat: number; lng: number };
  mapLink?: string;
}

/** A licence or registration: "Electrical contractor licence", "EC1234". */
export interface Licence {
  /** The business's own words for it. Absent where the original gives the number alone. */
  label?: string;
  /** As the original writes it: "PL 5678". */
  number: string;
}

/** One of a business's labelled numbers: "Sales", "0491 570 157", "tel:+61491570157". */
export interface PhoneLine {
  /** Short, as the original labels it: "Office", "Mobile", a person's name. */
  label: string;
  number: string;
  href: string;
  /** The original shows this number in its header. */
  header?: boolean;
  /**
   * Where there's a call line and a text-only line (an `sms:` href): the enquiry band then says "Call …" and "Text …"
   * rather than "Call <label> <number>". Absent: a call line named by its label.
   */
  kind?: 'call' | 'text';
}

export function phoneLines(business: Business): { label?: string; number: string; href: string }[] {
  return business.phones?.length ? business.phones : [{ number: business.phone, href: business.phoneHref }];
}

export function headerLines(business: Business): PhoneLine[] {
  const lines = business.phones?.filter((line) => line.header) ?? [];
  return lines.length > 1 ? lines : [];
}

/**
 * A `half` field sits beside the next `half` on a wide screen. `radio` and `checkboxes` are fieldsets with the label as
 * legend; a required `checkboxes` group needs one ticked.
 */
export interface EnquiryField {
  name: string;
  /** A `checkbox`'s label may link a page, as Markdown: `I agree to the [terms](/terms/)`. */
  label: string;
  /**
   * `datetime`, `date`, `time` and `file` are native pickers (`datetime-local` for both), for a live form that asks for
   * them; a preview uploads nothing.
   */
  type: 'text' | 'email' | 'tel' | 'textarea' | 'checkbox' | 'select' | 'radio' | 'checkboxes' | 'datetime' | 'file' | 'date' | 'time';
  /** A `file` field's accepted types, as the input's `accept` ("image/*,.pdf"). */
  accept?: string;
  /** A `file` field's most files, where the live form takes several ("up to five photos"). Default 1. */
  max?: number;
  /** One line under the field, in the live form's words; may link a page, as Markdown. Never a paragraph. */
  hint?: string;
  required?: boolean;
  /** For `select`, `radio` and `checkboxes`, in order, each its own value. A select opens on a blank "Choose one". */
  options?: string[];
  /** The browser's autofill hint: `name`, `given-name`, `family-name`, `email`, `tel`. */
  autoComplete?: string;
  /** The live form's prompt inside the box, word for word, where it has one; never instead of the label. */
  placeholder?: string;
  half?: boolean;
}

export interface EnquiryFormSettings {
  fields: EnquiryField[];
  /** The live form's button, as it words it: "Send", "Contact now". */
  submitLabel: string;
  /** Replaces the default "On the live site this message goes straight to <name>" where the live site has no form. */
  sentNote?: string;
}

/** Google's own hosts, the global one or a country's (google.com.au). */
const GOOGLE_HOST = /^(www\.|maps\.)?google\.(com|com?\.[a-z]{2}|[a-z]{2})$/;

/**
 * Whether `url` is a Google Maps embed: https on a Google host, and `/maps/embed` (Share > Embed a map), `/maps/d/embed`
 * (My Maps) or `/maps` with `output=embed`. Nothing else may fill the map's frame, so a captured address can't frame
 * another site in the page.
 */
export function isMapEmbed(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port || !GOOGLE_HOST.test(parsed.hostname)) return false;
  if (/^\/maps(\/d)?\/embed\/?$/.test(parsed.pathname)) return true;
  return /^\/maps\/?$/.test(parsed.pathname) && parsed.searchParams.get('output') === 'embed';
}

/** An outside system opens in a new tab; a page of the site in the same tab. */
export function bookingLink(business: Business): { href: string; external: boolean } | undefined {
  const url = business.bookingUrl;
  if (!url) return undefined;
  return url.startsWith('/') ? { href: siteHref(business.slug, url), external: false } : { href: url, external: true };
}

/**
 * The site's main button, as the header draws it: the booking link with its words and icon, else "Contact us", to
 * `/contact-us/`. The phone's floating button is the same, unless the page has an action of its own. `form`: the id of
 * the enquiry form the page draws, where it draws one: the button then jumps to it, a page of the site's link
 * (`/contact/#enquiry`) becoming `#<form>`. An outside booking system stays as it is.
 */
export function mainAction(business: Business, form?: string): { href: string; label: string; external: boolean; icon: GlyphName } {
  const link = bookingLink(business);
  const { label, icon } = bookingAction(business);
  const main = link ? { ...link, label, icon } : { href: siteHref(business.slug, '/contact-us/'), label: 'Contact us', external: false, icon: 'mail' as const };
  return form && !main.external ? { ...main, href: `#${form}` } : main;
}

export function bookingAction(business: Business): { label: string; icon: 'calendar' | 'quote' | 'pin'; callFirst: boolean } {
  return {
    label: business.bookingAction?.label ?? 'Book online',
    icon: business.bookingAction?.icon ?? 'calendar',
    callFirst: business.bookingAction?.callFirst ?? false,
  };
}
