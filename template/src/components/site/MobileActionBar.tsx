import { Icon } from '@/components/site/icons';
import { BUTTON } from '@/components/site/buttons';
import { bookingAction, bookingLink, type Business } from '@/lib/business';

/**
 * Call and book, fixed to the bottom of a phone screen on every page, so the two things most visitors came for are
 * one tap away wherever they are. Hidden at `lg` and up, where the header carries both.
 */
export function MobileActionBar({ business }: { business: Business }) {
  const action = bookingAction(business);
  const BookIcon = Icon[action.icon];
  const book = bookingLink(business);
  // The icons never shrink: a long label in half a phone's width ("Send an enquiry") squeezed the icon to a dot.
  return (
    <>
      <div aria-hidden="true" className="h-20 lg:hidden" />
      <div data-area="bar" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 gap-s border-t border-border-default bg-surface-page p-s shadow-l lg:hidden">
        <a href={business.phoneHref} className={action.callFirst ? BUTTON.primary : BUTTON.secondary}>
          <Icon.phone className="size-4 shrink-0" aria-hidden="true" />
          Call
        </a>
        {book ? (
          <a
            href={book.href}
            {...(book.external ? { target: '_blank', rel: 'nofollow noopener' } : {})}
            className={action.callFirst ? BUTTON.secondary : BUTTON.primary}
          >
            <BookIcon className="size-4 shrink-0" aria-hidden="true" />
            {/* A site whose label is too long for half a phone's width gives a short one for the bar alone. */}
            {business.bookingAction?.barLabel ?? action.label}
          </a>
        ) : (
          business.email && (
            <a href={`mailto:${business.email}`} className={BUTTON.primary}>
              <Icon.mail className="size-4 shrink-0" aria-hidden="true" />
              Email
            </a>
          )
        )}
      </div>
    </>
  );
}
