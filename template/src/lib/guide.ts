/**
 * The article layout's data (`components/guides`): types, reading time, section anchors and the date as it is shown.
 * `lib/guideView.ts` reads it from a site's articles.
 */

/** A picture ready to draw, as served (`helpers.asset`). `null` shows the plain card. */
export type GuideImage = { src: string; alt: string } | null;

/**
 * Who wrote an article, as its byline and the box at its end show it, and its markup names. `person`: false where the
 * business itself is the author. `photo` null shows the initial on a disc, as a Google profile without a picture does.
 */
export interface GuideAuthor {
  name: string;
  person: boolean;
  role: string | null;
  bio: string | null;
  photo: string | null;
}

/** One `h2` of an article, for the contents list: its anchor and its text. */
export interface GuideSection {
  id: string;
  text: string;
}

/** What a card shows for an article, on the index and in the related block. Dates are `YYYY-MM-DD`, or null. */
export interface GuideCard {
  href: string;
  title: string;
  excerpt: string;
  date: string | null;
  readMinutes: number;
  image: GuideImage;
}

/** What the article page shows beyond its body. Dates are `YYYY-MM-DD`; null where the post states none. */
export interface GuidePage {
  /** The page's h1, in the hero. */
  heading: string;
  /** The standfirst under the hero. */
  excerpt: string;
  published: string | null;
  updated: string | null;
  readMinutes: number;
  image: GuideImage;
  sections: readonly GuideSection[];
  /** "The short answer"; none, and the box does not render. */
  takeaways: readonly string[];
}

/** A link in the related block. An article among them is drawn as that article's card. */
export interface GuideLink {
  href: string;
  label: string;
  /** One line on what the reader finds there. */
  line: string;
  /** The card's picture for a page that is not an article; none, and the card shows the plain mark. */
  image?: GuideImage;
}

export interface GuideRelated {
  kicker: string;
  title: string;
  links: readonly GuideLink[];
}

const WORDS_A_MINUTE = 220;

/** Reading time in whole minutes, never under one. */
export function readMinutes(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_A_MINUTE));
}

const anchor = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** A section's anchor: its text as letters and dashes, numbered when the article already has it. Records it in `used`. */
export function sectionId(text: string, used: Set<string>): string {
  const base = anchor(text);
  let id = base || 'section';
  for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`;
  used.add(id);
  return id;
}

/** The date shown, and the one markup dates by: the update where there is one, else the publication. */
export function shownDate(page: { published: string | null; updated: string | null }): string | null {
  return page.updated ?? page.published;
}

/**
 * `20 September 2026`. A date-only value is a calendar date, not an instant: read and written in UTC, so the build's
 * own timezone never moves it a day.
 */
export function formatDateLong(value: string): string {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
