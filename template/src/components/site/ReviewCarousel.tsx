import { Kicker } from '@/components/site/Kicker';
import type { Business, Review } from '@/lib/business';
import { reviewDisplay, reviewsLabel } from '@/lib/reviews';

/**
 * The display rules are in lib/reviews.ts. Always labelled a selection, with a link to every review on Google (ACCC: a
 * selection must not pass as the whole picture).
 */

/** Google's mark, 18px or 32px, drawn by CSS (`review-google` in styles/layout.css) so no card carries its SVG. */
function GoogleG({ large = false }: { large?: boolean }) {
  return <span role="img" aria-label="Google" className={large ? 'review-google size-8' : 'review-google'} />;
}

/** Longest text a card shows; the card links to Google for the rest. */
const CHAR_LIMIT = 220;

function truncate(text: string) {
  if (text.length <= CHAR_LIMIT) return text;
  const cut = text.slice(0, CHAR_LIMIT);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > CHAR_LIMIT * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Five stars as one CSS image (`review-stars` in styles/layout.css): an SVG for each made up a third of a home page. */
function Stars() {
  return <span role="img" aria-label="5 out of 5 stars" className="review-stars" />;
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
 * `heading={false}`: the rating line as a label, for a carousel on every page. The label never says the reviews are
 * about the page, since the ones that fill it out are not. `kicker` replaces the label, which then sits under the
 * title, so a selection always says it is one.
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
            <GoogleG large />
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
