/**
 * The facts a site states about its business, in one object (`src/content/business.ts`). Every
 * library component reads its phone, hours, address and booking link from here, so a fact cannot differ between
 * two places on one site. Every value comes from the business's own site, as captured by the pipeline.
 */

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
  /**
   * Open by appointment, with no set times ("Saturday: By Appointment Only"): no `opens`/`closes`, and OpenNow never
   * calls the day closed. Absent: a row with no times is a closed day.
   */
  appointment?: boolean;
}

export interface Review {
  author: string;
  /** As Google shows it: "a month ago". */
  date: string;
  text: string;
  /**
   * The pages this review is about, by path: the service or the product category it names. Decided by reading the
   * review, never by a keyword. A review about the business or its people in general has none.
   */
  about?: string[];
}

/** Real five-star Google reviews, verbatim. Only the rating and count the display rules allow are ever shown. */
export interface Reviews {
  rating: number;
  count: number;
  /** All the business's reviews on Google: every carousel links here. */
  url: string;
  /** Newest first, as collected. More than one carousel holds: each page shows its own twelve (lib/reviews.ts). */
  fiveStar: Review[];
}

export interface Business {
  slug: string;
  name: string;
  /** The live site, for the canonical URL and structured data. */
  url: string;
  phone: string;
  phoneHref: string;
  /**
   * A business with more than one line, each labelled as its site labels it ("Sales", "Service"): the footer and the
   * enquiry band list them all. `phone` stays the one number the single call buttons use (hero, call panel). A line
   * with `header: true` is one the original shows in its header: with two or more, the header shows each with its
   * label on a desktop, and on a phone Call (in the header and the bottom bar) opens a list of them (`CallMenu`).
   * Absent: `phone` alone, unlabelled.
   */
  phones?: PhoneLine[];
  email?: string;
  /**
   * The licence and registration numbers the original shows ("EC1234", "PL 5678", "BRN: 4321"), each as it writes
   * it: the footer lists them under the contact details, and the trust line (`services.kicker`) may name one. A
   * number the capture lacks is left out, never guessed. Absent: none.
   */
  licences?: Licence[];
  /**
   * The business's own booking system, linked and never copied; or, with no booking system, a page of the site
   * (`/contact/`), written as the live site's path. Components read it through `bookingLink`.
   */
  bookingUrl?: string;
  /**
   * What the booking link is called and which button leads, when not "Book online" first: a trade's enquiry form is
   * "Get a Free Quote" (icon `quote`), and with `callFirst` Call is the filled button and the form the outlined one.
   * Absent: "Book online" with a calendar, booking first. A business customers walk into without
   * arranging anything, and that takes no bookings, leads with its address ("Visit the store", directions, the map
   * pin `pin`, `barLabel: 'Directions'`). `barLabel` is a shorter label for the phone's bottom bar alone, where half a
   * phone's width takes about 14 characters beside the icon ("Book a design consultation" runs off the screen;
   * "Consultation" fits); absent, the bar says `label`.
   */
  bookingAction?: { label: string; icon: 'calendar' | 'quote' | 'pin'; callFirst?: boolean; barLabel?: string };
  /** The main location's address: the info bar, the footer and the map block show it. */
  address: Address;
  /**
   * Every location, the main one included, where the business has more than one (`Location`): the contact block
   * lists them all, and the business markup gives one entry for each. Absent: the one `address`.
   */
  locations?: Location[];
  geo?: { lat: number; lng: number };
  mapEmbed?: string;
  mapLink?: string;
  hours: OpeningHours[];
  timeZone: string;
  social?: { facebook?: string; instagram?: string; youtube?: string; x?: string; linkedin?: string; tiktok?: string };
  logo: { src: string; width: number; height: number };
  /** schema.org type for the business: `Physiotherapy`, `AutoRepair`, `Plumber`, or `LocalBusiness`. */
  schemaType: string;
  /**
   * An AHPRA-registered health profession (physio, chiro, osteo, dental, medical, psychology, podiatry, optometry,
   * OT, pharmacy, Chinese medicine, nursing). National Law s133 bans testimonials in its advertising, its own site
   * included, so a regulated site shows no reviews and no rating.
   */
  regulatedHealth: boolean;
  reviews?: Reviews;
  /**
   * The live site's own enquiry form, field for field (labels as it has them, capitalisation tidied), which the site
   * shows at the foot of its service pages and on its contact page (`EnquiryBand`, `EnquiryCard`). It sends nothing:
   * a submit says it could not send. Absent: no form.
   */
  enquiryForm?: EnquiryFormSettings;
  /**
   * The original site's chat, kept (`ChatButton`): `provider` names its service as the inventory's `addons` does
   * ("Shopify Inbox"), `label` is the original button's words (default "Chat with us"), `greeting` the original's
   * opening message, word for word, where the capture has it, and `script` the address the original loads it from,
   * for going live. Until then the window works but sends nothing: a message is marked "Not sent", with the phone and
   * email. Absent: no chat.
   */
  chat?: { provider: string; label?: string; greeting?: string; script?: string };
  /**
   * The switches for the real site. Absent: a preview that measures nothing. Nothing secret goes here: every value
   * ends up in the pages.
   */
  live?: {
    /**
     * The GA4 measurement ID ("G-XXXXXXXXXX"), a public value. Set: every page loads Google's tag and sends the
     * events in docs/components.md, "Measuring". It is its own switch: a preview may measure, to test the events.
     */
    analyticsId?: string;
  };
}

export interface Address {
  street: string;
  suburb: string;
  state: string;
  postcode: string;
  note?: string;
}

/** One of a business's locations, as its site gives it. Its phone and hours, where absent, are the business's own. */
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
   * What the line is for, where a business has a call line and a text-only line (an `sms:` href): the enquiry band
   * then says "Call 0491 570 158" and "Text 0491 570 159" rather than "Call <label> <number>". Absent: a call line
   * named by its label, as before.
   */
  kind?: 'call' | 'text';
}

/** Every number to list where there is room: the labelled lines when the business has them, else its one phone. */
export function phoneLines(business: Business): { label?: string; number: string; href: string }[] {
  return business.phones?.length ? business.phones : [{ number: business.phone, href: business.phoneHref }];
}

/** The numbers the header shows, each labelled, where the original shows two or more there; else none (Call alone). */
export function headerLines(business: Business): PhoneLine[] {
  const lines = business.phones?.filter((line) => line.header) ?? [];
  return lines.length > 1 ? lines : [];
}

/**
 * One field of an enquiry form. A `half` field sits beside the next `half` field on a wide screen. `radio` is a group
 * of one choice and `checkboxes` a group of any number, each drawn as a fieldset with the label as its legend; a
 * required `checkboxes` group needs at least one ticked.
 */
export interface EnquiryField {
  name: string;
  /** A `checkbox`'s label may link a page, as Markdown: `I agree to the [terms](/terms/)`. */
  label: string;
  /**
   * `datetime`: a date and a time in one native picker (`datetime-local`), for a live form that asks for both.
   * `file`: a native file picker, for a live form that takes plans or photos; the preview uploads nothing (its submit
   * note already says nothing was sent). `date` and `time`: the native pickers, for a live form that asks for one
   * alone (EnquiryForm passes the type straight to the input).
   */
  type: 'text' | 'email' | 'tel' | 'textarea' | 'checkbox' | 'select' | 'radio' | 'checkboxes' | 'datetime' | 'file' | 'date' | 'time';
  /** A `file` field's accepted types, as the input's `accept` ("image/*,.pdf"). */
  accept?: string;
  /** A `file` field's most files, where the live form takes several ("up to five photos"). Default 1. */
  max?: number;
  /**
   * One line under the field, in the live form's own words where it has them ("Plans or photos"). It may link a page,
   * as Markdown. Not the place for a paragraph the live form shows only when asked: that goes on the page it links.
   */
  hint?: string;
  required?: boolean;
  /**
   * The choices of a `select`, `radio` or `checkboxes` field, in the order shown, each its own value. A select opens on
   * a blank "Choose one"; a radio group starts with none picked.
   */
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
  /**
   * The note shown after a submit, in place of the default "On the live site this message goes straight to <name>":
   * for a business whose live site has no form, so the note does not claim one. Absent: the default.
   */
  sentNote?: string;
}

/**
 * Where the booking link goes and how it opens: the business's own system (`https://...`) in a new tab; a page of the
 * site itself (`/contact/`, for a business with no booking system) in the same tab.
 */
export function bookingLink(business: Business): { href: string; external: boolean } | undefined {
  const url = business.bookingUrl;
  if (!url) return undefined;
  return url.startsWith('/') ? { href: siteHref(business.slug, url), external: false } : { href: url, external: true };
}

/** The booking link's words, icon and place: "Book online" with a calendar, first, unless the business names its own. */
export function bookingAction(business: Business): { label: string; icon: 'calendar' | 'quote' | 'pin'; callFirst: boolean } {
  return {
    label: business.bookingAction?.label ?? 'Book online',
    icon: business.bookingAction?.icon ?? 'calendar',
    callFirst: business.bookingAction?.callFirst ?? false,
  };
}
