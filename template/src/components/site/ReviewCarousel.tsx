import { Star } from 'lucide-react';

import { Kicker } from '@/components/site/Kicker';
import type { Business, Review } from '@/lib/business';
import { reviewDisplay, reviewsLabel } from '@/lib/reviews';

/**
 * The business's real five-star Google reviews, scrolling,
 * with the reviews as data and the display rules in `lib/reviews.ts`: no carousel for a regulated health practice
 * or with fewer than three usable reviews, the rating only at 4.7 or above, the count only at 30 or more, and always
 * labelled a selection with a link to every review on Google (ACCC: a selection must not pass as the whole picture).
 */

/* eslint-disable no-restricted-syntax -- Google's own brand colours, not ours to tokenise */
const GOOGLE_BLUE = '#4285F4';
const GOOGLE_GREEN = '#34A853';
const GOOGLE_YELLOW = '#FBBC05';
const GOOGLE_RED = '#EA4335';
/* eslint-enable no-restricted-syntax */

function GoogleG({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-label="Google" role="img">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill={GOOGLE_BLUE} />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill={GOOGLE_GREEN} />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill={GOOGLE_YELLOW} />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill={GOOGLE_RED} />
    </svg>
  );
}

/** Longest text a card shows; the card links to Google for the rest. */
const CHAR_LIMIT = 220;

function truncate(text: string) {
  if (text.length <= CHAR_LIMIT) return text;
  const cut = text.slice(0, CHAR_LIMIT);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > CHAR_LIMIT * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

function Stars() {
  return (
    <span className="flex gap-4xs" aria-label="5 out of 5 stars">
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} aria-hidden="true" className="size-4 fill-rating-star text-rating-star" />
      ))}
    </span>
  );
}

function ReviewCard({ review, url }: { review: Review; url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="nofollow noopener noreferrer"
      className="mr-m flex w-72 shrink-0 flex-col gap-s rounded-lg border border-border-default bg-surface-page p-l shadow-xs transition-shadow duration-200 hover:shadow-s"
    >
      <span className="flex items-center justify-between gap-s">
        <span className="flex items-center gap-xs">
          <span className="grid size-9 shrink-0 place-items-center rounded-circle bg-surface-dark text-body font-heavy text-text-on-dark">
            {review.author.charAt(0).toUpperCase()}
          </span>
          <span>
            <span className="block text-body font-strong text-text-primary">{review.author}</span>
            <span className="block text-caption text-text-muted">{review.date}</span>
          </span>
        </span>
        <GoogleG />
      </span>
      <Stars />
      <span className="text-body text-text-secondary">{truncate(review.text)}</span>
    </a>
  );
}

/**
 * `heading={false}` makes the rating line a label rather than an h2, for a site that shows the carousel on every page
 * (a heading repeated on every page blurs what each is about). `path` is the page the carousel is on: a page
 * other than home shows the reviews about it first, then the general ones (`reviewsFor`, lib/reviews.ts). The label
 * never says the reviews are about the page, since the ones that fill it out are not. `title` words the heading in the page's own terms where the rules show no rating, in place of
 * "What our customers say" (a heading names its subject); a rating line, where shown, still wins.
 * `kicker` replaces the label, which says "Recent" only where no review shown is a year old or more; the label then
 * sits under the title ("Shown here: ..."), so a selection always says it is one.
 * All additive: without them the carousel renders as before.
 */
export function ReviewCarousel({
  business,
  heading = true,
  path,
  band = 'muted',
  title,
  kicker,
}: {
  business: Business;
  heading?: boolean;
  path?: string;
  /** The ground it sits on: the page's blocks alternate, and two muted bands in a row read as one. Default muted. */
  band?: 'muted' | 'page';
  title?: string;
  kicker?: string;
}) {
  const display = reviewDisplay(business, path);
  if (!display) return null;
  const { reviews, url, rating, count } = display;
  const Title = heading ? 'h2' : 'p';
  const shown = reviewsLabel(reviews).replace(/^[A-Z]/, (c) => c.toLowerCase());
  // "Rated" only when a rating shows: with the rating held back (under the display threshold), "Rated from 30
  // reviews" reads as a rating the business does not have, so the count stands on its own.
  const summary = rating
    ? `Rated ${[`${rating.toFixed(1)} stars on Google`, count && `from ${count} reviews`].filter(Boolean).join(' ')}`
    : count
      ? `${count} reviews on Google`
      : '';

  return (
    <section className={band === 'page' ? 'bg-surface-page py-section' : 'bg-surface-muted py-section'} aria-labelledby={heading ? 'reviews-heading' : undefined} aria-label={heading ? undefined : 'Google reviews'}>
      <div className="site-shell">
        <div className="mb-l flex flex-wrap items-end justify-between gap-m">
          <div className="flex items-center gap-s">
            <GoogleG size={32} />
            <div>
              <Kicker>{kicker ?? reviewsLabel(reviews)}</Kicker>
              <Title id={heading ? 'reviews-heading' : undefined} className="mt-2xs mb-0 text-title-sm font-heavy text-text-primary">
                {summary || (title ?? 'What our customers say')}
              </Title>
              {kicker && <p className="mt-3xs mb-0 text-body-sm text-text-muted">Shown here: {shown}</p>}
            </div>
          </div>
          <a href={url} target="_blank" rel="nofollow noopener noreferrer" className="text-body font-strong text-text-action hover:underline">
            Read all our reviews on Google <span aria-hidden="true">&rarr;</span>
          </a>
        </div>
        <div className="review-carousel overflow-hidden pb-xs">
          {/* Twice over for a seamless -50% loop; the copy is hidden from assistive tech and cannot take focus. */}
          <div className="review-carousel-track flex w-max">
            <div className="flex">
              {reviews.map((r) => (
                <ReviewCard key={`${r.author}-${r.date}`} review={r} url={url} />
              ))}
            </div>
            <div className="flex" aria-hidden="true" inert>
              {reviews.map((r) => (
                <ReviewCard key={`copy-${r.author}-${r.date}`} review={r} url={url} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
