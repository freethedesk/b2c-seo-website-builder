import Image from 'next/image';
import Link from '@/components/common/Link';

import { cn } from '@/lib/utils';

import { SiteHeader } from '@/components/layout/SiteHeader';
import { mobileNavRowClassName, type NavItem } from '@/components/layout/navigation';
import { BUTTON } from '@/components/site/buttons';
import { CallMenu } from '@/components/site/CallMenu';
import { Glyph } from '@/components/site/Glyph';
import { bookingAction, bookingLink, headerLines, type Business } from '@/lib/business';
import { siteHref } from '@/lib/paths';
import { focusRingClassName } from '@/lib/controlState';

/**
 * The shell's SiteHeader, composed for a business: its logo, its nav, its phone number, and "Book online" when it
 * has a booking system (else "Contact us"). Nav hrefs are the live site's paths. Where the original's header shows
 * two or more numbers (`phones[].header`), a desktop shows each under its label, and a phone's Call opens a list of
 * them (CallMenu).
 *
 * The buttons are the library's own (BUTTON.primary), not the shell's navCtaClassName: that one is a square
 * uppercase label in white on the action colour, and a site's button wears its brand (an orange pill with navy
 * text, say). SiteHeader takes the button as an element, so the shell needs no change.
 */
const mobileCtaClassName = `${BUTTON.primary} mt-m w-full justify-between rounded-md text-lead`;

export function BusinessHeader({
  business,
  nav,
  logoSize = 'default',
}: {
  business: Business;
  nav: NavItem[];
  /**
   * `tall` for a stacked logo of three short lines, unreadable at the default height: 64px on a phone, 80px on a desktop
   * (the theme raises --header-height to suit). Default: 40px, 48px from lg.
   */
  logoSize?: 'default' | 'tall';
}) {
  const items = nav.map((item) => ({
    ...item,
    href: siteHref(business.slug, item.href),
    items: item.items?.map((sub) => ({ ...sub, href: siteHref(business.slug, sub.href) })),
  }));
  const lines = headerLines(business);
  const link = bookingLink(business);
  const book = link
    ? { ...link, label: bookingAction(business).label }
    : { href: siteHref(business.slug, '/contact-us/'), label: 'Contact us', external: false };

  return (
    <SiteHeader
      linkStyle="body"
      items={items}
      logo={
        <Link href={siteHref(business.slug, '/')} aria-label={`${business.name} home`} className="flex items-center">
          <Image
            src={business.logo.src}
            alt={business.name}
            width={business.logo.width}
            height={business.logo.height}
            priority
            className={cn('max-w-full object-contain object-left', logoSize === 'tall' ? 'h-16 w-auto lg:h-20' : 'h-10 w-auto lg:h-12')}
          />
        </Link>
      }
      cta={
        book.external ? (
          <a href={book.href} target="_blank" rel="nofollow noopener" className={BUTTON.primary}>
            {book.label}
          </a>
        ) : (
          <Link href={book.href} className={BUTTON.primary}>
            {book.label}
          </Link>
        )
      }
      mobileCta={
        <a href={book.href} target={book.external ? '_blank' : undefined} rel={book.external ? 'nofollow noopener' : undefined} className={mobileCtaClassName}>
          {book.label}
          <span aria-hidden="true">&rarr;</span>
        </a>
      }
      actions={
        lines.length ? (
          <span className="flex items-center gap-l">
            {lines.map((line) => (
              <a key={line.href} href={line.href} className="grid leading-tight whitespace-nowrap">
                <span className="text-label font-strong tracking-label text-text-muted uppercase">{line.label}</span>
                <span className="text-body font-strong text-text-action">{line.number}</span>
              </a>
            ))}
          </span>
        ) : (
          <a href={business.phoneHref} className="flex items-center gap-xs text-body font-strong whitespace-nowrap text-text-action">
            <Glyph name="phone" className="size-4" />
            {business.phone}
          </a>
        )
      }
      // A business you can phone always has Call in the phone's nav bar, beside the menu: the
      // one tap most visitors on a phone came for, with no menu to open first.
      mobileActions={
        lines.length ? (
          <CallMenu lines={lines} place="header" />
        ) : business.phoneHref ? (
          <a href={business.phoneHref} aria-label={`Call ${business.name} on ${business.phone}`} className={mobileCallClassName}>
            <Glyph name="phone" className="size-5" />
          </a>
        ) : undefined
      }
      mobileExtra={(lines.length ? lines : [{ label: '', number: business.phone, href: business.phoneHref }]).map((line) => (
        <a key={line.href} href={line.href} className={mobileNavRowClassName}>
          <span className="flex items-center gap-xs">
            <Glyph name="phone" className="size-5 text-text-action" />
            {line.number}
          </span>
          {line.label && <span className="text-body font-strong text-text-muted">{line.label}</span>}
        </a>
      ))}
    />
  );
}

/** The nav bar's call button on a phone: the phone icon alone in the brand's filled button, a round full-size tap
 * target, so it never crowds a long logo. Its accessible name is on the link. Written out rather
 * than cn(BUTTON.primary, ...): tailwind-merge does not know the custom `px-l` step, so it would keep both paddings
 * and leave the icon no room. */
const mobileCallClassName = `inline-flex size-[var(--tap-min)] shrink-0 items-center justify-center rounded-pill bg-action-primary
  text-text-on-brand shadow-s transition-[background,transform] duration-200 hover:-translate-y-px hover:brightness-105 ${focusRingClassName}`;
