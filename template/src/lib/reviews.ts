import type { Business, Review } from '@/lib/business';

export const REVIEW_RULES = {
  /** The rating is shown only at or above this. */
  minRatingShown: 4.7,
  /** The review count is shown only at or above this. */
  minCountShown: 30,
  /** Fewer usable five-star reviews than this and there is no carousel: a carousel of two or three reads as thin. */
  minReviews: 5,
  maxReviews: 12,
} as const;

/** The label above a carousel: "Recent" only where no review shown is a year old or more, as Google dates them. */
export function reviewsLabel(reviews: Review[]): string {
  return reviews.some((r) => /\byears?\b/i.test(r.date)) ? 'A selection of our 5-star Google reviews' : 'Recent 5-star Google reviews';
}

const bare = (path: string) => path.split('#')[0].replace(/(.)\/$/, '$1');

/**
 * Home, or no page: newest first. Any other page: reviews about it, then general ones, then other pages', newest first
 * within each.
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

/** Null for no carousel. A regulated health practice (AHPRA, National Law s133) shows none. */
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
