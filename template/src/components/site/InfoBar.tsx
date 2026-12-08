import { Clock, MapPin } from 'lucide-react';

import type { Business } from '@/lib/business';

/**
 * The strip above the header on a desktop: the hours on the left, the address on the right, and nothing else. Hidden
 * on a phone, where it would be too much above a small screen; the footer and the contact page carry both there.
 * A day the business is closed is left out. A business that publishes no hours shows its address alone, and one with
 * neither has no strip.
 */
export function InfoBar({ business }: { business: Business }) {
  const { street, suburb } = business.address;
  const open = business.hours.filter((row) => row.appointment || (row.opens && row.closes));
  const place = street ? `${street}, ${suburb}` : suburb;
  if (!open.length && !place) return null;
  return (
    <div data-area="strip" className="hidden bg-surface-dark text-body-sm text-text-on-dark-muted lg:block">
      {/* The header's own width and gutter, not the content shell: the strip is chrome, and lines up with the logo and the phone. */}
      <div className="flex w-full items-center justify-between gap-l px-(--gutter) py-xs">
        <p className="m-0 flex flex-wrap items-center gap-x-s gap-y-3xs">
          {open.length > 0 && (
            <>
              <Clock aria-hidden="true" className="size-4 shrink-0" />
              <span className="sr-only">Opening hours:</span>
            </>
          )}
          {open.map((row, i) => (
            <span key={row.days} className="flex items-center gap-s">
              {i > 0 && (
                <span aria-hidden="true" className="text-text-on-dark-subtle">
                  ·
                </span>
              )}
              <span>
                {row.days} <span className="text-text-on-dark">{row.label}</span>
              </span>
            </span>
          ))}
        </p>
        {place && (
          <p className="m-0 flex shrink-0 items-center gap-xs">
            <MapPin aria-hidden="true" className="size-4 shrink-0" />
            {business.mapLink ? (
              <a href={business.mapLink} target="_blank" rel="nofollow noopener" className="text-text-on-dark hover:underline">
                {place}
              </a>
            ) : (
              <span className="text-text-on-dark">{place}</span>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
