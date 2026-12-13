import Image from 'next/image';
import { Fragment, type ReactNode } from 'react';

import { SiteFooter, type FooterColumn } from '@/components/layout/SiteFooter';
import { phoneLines, type Business } from '@/lib/business';
import { outside } from '@/lib/outside';
import { siteHref } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { drawnWidth } from '@/lib/photo-shape';

interface FooterLinks {
  label: string;
  links: { href: string; label: string }[];
}

/** A tap's height on a phone, as the footer's links are, so a finger on one doesn't catch the next. */
const CONTACT_LINE = 'flex min-h-[var(--tap-min)] items-center gap-3xs lg:block lg:min-h-0';
/** Its link at least 24px tall on a desktop too, where the lines sit closer (WCAG 2.2 target size). */
const CONTACT_LINK = 'inline-block min-h-6';

const pathKey = (path: string) => path.split('#')[0].replace(/\/+$/, '') || '/';

/** The last line links the privacy page (`business.privacy`) where no column does. */
export function BusinessFooter({
  business,
  blurb,
  columns,
  extra,
  badges,
  lead,
  addressLabel,
}: {
  business: Business;
  blurb: string;
  columns: FooterLinks[];
  extra?: ReactNode;
  /** The business's badges, in a row across the footer's whole width. */
  badges?: ReactNode;
  lead?: ReactNode;
  /** The address column's heading: "Visit" by default, which a business with no shop or showroom overrides. */
  addressLabel?: string;
}) {
  const linkColumns: FooterColumn[] = columns.map((col) => ({
    label: col.label,
    links: col.links.map((l) => ({ href: siteHref(business.slug, l.href), label: l.label })),
  }));
  const { street, suburb, state, postcode } = business.address;
  const privacyListed = columns.some((col) => col.links.some((l) => pathKey(l.href) === pathKey(business.privacy)));
  // A business with no published street (a service-area business) gives its locality alone, under "Contact".
  const place = street ? (
    <>
      {street}
      <br />
      {suburb} {state} {postcode}
    </>
  ) : (
    <>
      {suburb} {state}
      {/* A locality with its postcode ("Baldivis 6171") keeps it; with none, nothing is added. */}
      {postcode && ` ${postcode}`}
    </>
  );
  const visit: FooterColumn = {
    label: addressLabel ?? (street ? 'Visit' : 'Contact'),
    children: (
      <div className="grid gap-s text-text-muted">
        <p className="m-0">
          {business.mapLink ? (
            <a href={business.mapLink} {...outside(business.mapLink)} className="block font-strong text-text-primary hover:text-text-action">
              {place}
            </a>
          ) : (
            place
          )}
        </p>
        {business.hours.length > 0 && (
          <p className="m-0">
            {business.hours.map((h) => (
              <span key={h.days} className="block">
                {h.days}: {h.label}
              </span>
            ))}
          </p>
        )}
        <p className="m-0">
          {phoneLines(business).map((line) => (
            <span key={line.href} className={CONTACT_LINE}>
              {line.label && `${line.label}: `}
              <a href={line.href} className={cn(CONTACT_LINK, 'font-strong text-text-primary hover:text-text-action')}>
                {line.number}
              </a>
            </span>
          ))}
          {business.email && (
            <span className={CONTACT_LINE}>
              <a href={`mailto:${business.email}`} className={cn(CONTACT_LINK, '[overflow-wrap:anywhere] hover:text-text-action')}>
                {/* A long address wraps after the @ or before a dot, before it is cut mid-word ("…com.a" / "u"). */}
                {business.email.split(/(?<=@)|(?=\.)/).map((part, i) => (
                  <Fragment key={i}>
                    {i > 0 && <wbr />}
                    {part}
                  </Fragment>
                ))}
              </a>
            </span>
          )}
        </p>
        {business.licences?.length ? (
          <p className="m-0">
            {business.licences.map((licence) => (
              <span key={licence.number} className="block">
                {licence.label && `${licence.label}: `}
                {licence.number}
              </span>
            ))}
          </p>
        ) : null}
      </div>
    ),
  };

  return (
    <SiteFooter
      brand={
        <div className="grid gap-m">
          <Image
            src={business.logo.src}
            alt={business.name}
            width={business.logo.width}
            height={business.logo.height}
            sizes={drawnWidth(business.logo, 48)}
            className="h-12 w-auto max-w-full object-contain object-left"
          />
          <p className="m-0 max-w-copy text-body text-text-muted">{blurb}</p>
          {extra}
        </div>
      }
      columns={[...linkColumns, visit]}
      lead={lead}
      band={badges}
      legal={
        <>
          <span>
            © {new Date().getFullYear()} {business.name.replace(/\.$/, '')}.
          </span>
          {!privacyListed && (
            <a href={siteHref(business.slug, business.privacy)} className="flex min-h-[var(--tap-min)] items-center hover:text-text-action lg:min-h-0">
              Privacy policy
            </a>
          )}
        </>
      }
    />
  );
}
