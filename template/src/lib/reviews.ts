import type { Business, Review } from '@/lib/business';

/** The display rules for a business's Google reviews. */
export const REVIEW_RULES = {
  /** The rating is shown only at or above this. */
  minRatingShown: 4.7,
  /** The review count is shown only at or above this. */
  minCountShown: 30,
  /** Fewer usable five-star reviews than this and there is no carousel: a carousel of two or three reads as thin. */
  minReviews: 5,
  /** Most reviews a carousel carries. */
  maxReviews: 12,
} as const;

/** The label above a carousel: "Recent" only where no review shown is a year old or more, as Google dates them. */
export function reviewsLabel(reviews: Review[]): string {
  return reviews.some((r) => /\byears?\b/i.test(r.date)) ? 'A selection of our 5-star Google reviews' : 'Recent 5-star Google reviews';
}

/** A path without its trailing slash, to compare a review's page with the page it is shown on. */
const bare = (path: string) => path.split('#')[0].replace(/(.)\/$/, '$1');

/**
 * The order a page shows the reviews in. The home page, and a carousel told no page: newest first, as collected.
 * Any other page: the reviews about that page, then the ones about no page in particular, then the ones about
 * another page, newest first within each. So a service page leads with the reviews of that service however old,
 * is filled out with general ones, and shows a review of another service only when nothing else is left.
 */
export function reviewsFor(reviews: Review[], path?: string): Review[] {
  if (!path || bare(path) === '/') return reviews;
  const here = bare(path);
  const rank = (review: Review) => (review.about?.some((page) => bare(page) === here) ? 0 : review.about?.length ? 2 : 1);
  return [0, 1, 2].flatMap((group) => reviews.filter((review) => rank(review) === group));
}

export interface ReviewDisplay {
  reviews: Review[];
  url: string;
  rating: number | null;
  count: number | null;
}

/**
 * What a site may show of a business's reviews, or null for no carousel at all. A regulated health practice
 * (AHPRA, National Law s133) shows none: testimonials are banned in its advertising, its own site included.
 * `path` is the page the carousel is on: it decides the order, and so which twelve show (`reviewsFor`).
 */
export function reviewDisplay(business: Business, path?: string): ReviewDisplay | null {
  const source = business.reviews;
  if (business.regulatedHealth || !source) return null;
  const usable = source.fiveStar.filter((r) => r.text.trim().length > 0);
  if (usable.length < REVIEW_RULES.minReviews) return null;
  const reviews = reviewsFor(usable, path).slice(0, REVIEW_RULES.maxReviews);
  return {
    reviews,
    url: source.url,
    rating: source.rating >= REVIEW_RULES.minRatingShown ? source.rating : null,
    count: source.count >= REVIEW_RULES.minCountShown ? source.count : null,
  };
}
