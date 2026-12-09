import { BUTTON } from '@/components/site/buttons';
import { CallMenu } from '@/components/site/CallMenu';
import { Glyph } from '@/components/site/Glyph';
import { bookingAction, bookingLink, headerLines, type Business } from '@/lib/business';

/**
 * Call and book, fixed to the bottom of a phone screen on every page, so the two things most visitors came for are
 * one tap away wherever they are. Hidden at `lg` and up, where the header carries both. Where the header shows two or
 * more numbers, Call opens the same list of them as the header's Call (CallMenu).
 */
export function MobileActionBar({ business }: { business: Business }) {
  const action = bookingAction(business);
  const book = bookingLink(business);
  const lines = headerLines(business);
  // The icons never shrink: a long label in half a phone's width ("Send an enquiry") squeezed the icon to a dot.
  return (
    <>
      <div aria-hidden="true" className="h-20 lg:hidden" />
      <div data-area="bar" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 gap-s border-t border-border-default bg-surface-page p-s shadow-l lg:hidden">
        {lines.length ? (
          <CallMenu lines={lines} place="bar" button={action.callFirst ? BUTTON.primary : BUTTON.secondary} />
        ) : (
          <a href={business.phoneHref} className={action.callFirst ? BUTTON.primary : BUTTON.secondary}>
            <Glyph name="phone" className="size-4 shrink-0" />
            Call
          </a>
        )}
        {book ? (
          <a
            href={book.href}
            {...(book.external ? { target: '_blank', rel: 'nofollow noopener' } : {})}
            className={action.callFirst ? BUTTON.secondary : BUTTON.primary}
          >
            <Glyph name={action.icon} className="size-4 shrink-0" />
            {/* A site whose label is too long for half a phone's width gives a short one for the bar alone. */}
            {business.bookingAction?.barLabel ?? action.label}
          </a>
        ) : (
          business.email && (
            <a href={`mailto:${business.email}`} className={BUTTON.primary}>
              <Glyph name="mail" className="size-4 shrink-0" />
              Email
            </a>
          )
        )}
      </div>
    </>
  );
}
