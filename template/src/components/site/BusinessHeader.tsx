import Image from 'next/image';
import Link from '@/components/common/Link';

import { cn } from '@/lib/utils';

import { SiteHeader } from '@/components/layout/SiteHeader';
import { mobileNavRowClassName, type NavItem } from '@/components/layout/navigation';
import { buttonVariants } from '@/components/common/button';
import { CallMenu } from '@/components/site/CallMenu';
import { Glyph } from '@/components/site/Glyph';
import { bookingAction, bookingLink, headerLines, type Business } from '@/lib/business';
import { siteHref } from '@/lib/paths';
import { drawnWidth } from '@/lib/photo-shape';
import { focusRingClassName } from '@/lib/controlState';

/**
 * The buttons are the library's own (`buttonVariants`), not the shell's navCtaClassName: a site's button wears its brand.
 * SiteHeader takes the button as an element, so the shell needs no change.
 */
const mobileCtaClassName = `${buttonVariants({ variant: 'primary' })} mt-m w-full justify-between rounded-md text-lead`;

export function BusinessHeader({
  business,
  nav,
  logoSize = 'default',
}: {
  business: Business;
  nav: NavItem[];
  /** `tall`: a stacked logo of three short lines, 56px on a phone and 64px from lg. Default 40px, 48px from lg. */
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
            sizes={drawnWidth(business.logo, logoSize === 'tall' ? 64 : 48)}
            className={cn('max-w-full object-contain object-left', logoSize === 'tall' ? 'h-14 w-auto lg:h-16' : 'h-10 w-auto lg:h-12')}
          />
        </Link>
      }
      cta={
        book.external ? (
          <a href={book.href} target="_blank" rel="nofollow noopener" className={buttonVariants({ variant: 'primary' })}>
            {book.label}
          </a>
        ) : (
          <Link href={book.href} className={buttonVariants({ variant: 'primary' })}>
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
      // Call always sits in the phone's nav bar: the one tap most phone visitors came for.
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

/** Written out, not cn(buttonVariants(...), ...): tailwind-merge doesn't know `px-l`, so it would keep both paddings. */
const mobileCallClassName = `inline-flex size-[var(--tap-min)] shrink-0 items-center justify-center rounded-pill bg-action-primary
  text-text-on-brand shadow-s transition-[background,transform] duration-200 hover:-translate-y-px hover:brightness-105 ${focusRingClassName}`;
