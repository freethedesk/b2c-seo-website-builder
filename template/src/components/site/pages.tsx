import Image from 'next/image';
import type { ReactNode } from 'react';

import { Breadcrumbs, type BreadcrumbItem } from '@/components/layout/Breadcrumbs';
import { Kicker } from '@/components/site/Kicker';
import { ButtonRow, TickList, type ButtonLink } from '@/components/site/sections';
import { Icon } from '@/components/site/icons';
import { OpenNow } from '@/components/site/OpenNow';
import { bookingAction, bookingLink, type Business } from '@/lib/business';
import { cn } from '@/lib/utils';

export function PageHero({
  crumbs,
  eyebrow,
  title,
  lead,
  buttons,
  image,
  imageFit = 'cover',
  children,
}: {
  crumbs: BreadcrumbItem[];
  eyebrow?: string;
  title: string;
  lead?: string;
  buttons?: ButtonLink[];
  image?: { src: string; alt: string };
  imageFit?: 'cover' | 'contain';
  children?: ReactNode;
}) {
  return (
    <>
      <Breadcrumbs items={crumbs} />
      <section className="bg-surface-muted py-section">
        <div className={cn('site-shell grid items-center gap-2xl', image && 'lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]')}>
          <div>
            {eyebrow && (
              <div className="mb-s">
                <Kicker>{eyebrow}</Kicker>
              </div>
            )}
            <h1 className="m-0 text-(length:--site-title-size) leading-tight font-heavy tracking-(--site-heading-tracking) text-text-primary">{title}</h1>
            {lead && <p className="mt-m mb-0 max-w-measure-wide text-lead text-text-muted">{lead}</p>}
            {buttons && (
              <div className="mt-l">
                <ButtonRow buttons={buttons} />
              </div>
            )}
            {children}
          </div>
          {image && (
            <Image
              src={image.src}
              alt={image.alt}
              width={480}
              height={480}
              priority
              fetchPriority="high"
              sizes="(min-width: 1024px) 40vw, 100vw"
              className={cn(
                'aspect-[4/3] w-full rounded-lg bg-surface-page shadow-m lg:aspect-square',
                imageFit === 'cover' ? 'object-cover object-top' : 'object-contain',
              )}
            />
          )}
        </div>
      </section>
    </>
  );
}

/** With no `aside` the body keeps the same column, for the rest of a body a band broke. */
export function ArticleLayout({ children, aside, band = 'page' }: { children: ReactNode; aside?: ReactNode; band?: 'page' | 'muted' }) {
  return (
    <section className={cn('py-section', band === 'muted' ? 'bg-surface-muted' : 'bg-surface-page')}>
      <div className="site-shell grid items-start gap-2xl lg:grid-cols-[minmax(0,1fr)_minmax(0,0.42fr)]">
        <div className="min-w-0">{children}</div>
        {aside && <aside className="grid gap-l lg:sticky lg:top-[calc(var(--header-height-lg)+var(--space-l))]">{aside}</aside>}
      </div>
    </section>
  );
}

export function Prose({ html }: { html: string }) {
  return <div className="prose-article" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** `heading={false}`: the title as a label, for a panel repeated on every page of a template. */
export function Panel({
  title,
  tone = 'light',
  heading = true,
  children,
}: {
  title: string;
  tone?: 'light' | 'dark';
  heading?: boolean;
  children: ReactNode;
}) {
  const Title = heading ? 'h2' : 'p';
  return (
    <div
      className={cn(
        'rounded-lg p-l',
        tone === 'dark' ? 'bg-surface-dark text-text-on-dark' : 'border border-border-default bg-surface-page shadow-xs',
      )}
    >
      <Title className={cn('mt-0 mb-s text-lead font-heavy', tone === 'dark' ? 'text-text-on-dark' : 'text-text-primary')}>{title}</Title>
      {children}
    </div>
  );
}

/** `book: false` leaves Call alone, for the booking page itself. */
export function BookPanel({
  business,
  title = 'Book an appointment',
  points,
  book: withBook = true,
}: {
  business: Business;
  title?: string;
  points: string[];
  book?: boolean;
}) {
  const action = bookingAction(business);
  const link = withBook ? bookingLink(business) : undefined;
  const book: ButtonLink[] = link ? [{ href: link.href, label: action.label, icon: action.icon, kind: action.callFirst ? 'onDark' : 'onDarkPrimary' }] : [];
  const call: ButtonLink = {
    href: business.phoneHref,
    label: business.phone,
    spoken: 'Call',
    icon: 'phone',
    kind: link && !action.callFirst ? 'onDark' : 'onDarkPrimary',
  };
  const buttons = action.callFirst ? [call, ...book] : [...book, call];
  return (
    <Panel title={title} tone="dark">
      <TickList items={points} onDark />
      <div className="mt-l">
        <ButtonRow buttons={buttons} />
      </div>
    </Panel>
  );
}

export function HoursTable({ business }: { business: Business }) {
  if (business.hours.length === 0) return null;
  return (
    <table className="w-full border-collapse text-body">
      <caption className="sr-only">Opening hours</caption>
      <tbody>
        {business.hours.map((h) => (
          <tr key={h.days} className="border-b border-dashed border-border-default">
            <td className="py-xs text-text-secondary">{h.days}</td>
            <td className="py-xs text-right font-strong text-text-primary">{h.label}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A business with no published street shows its locality alone, under "Where we work". */
export function LocationBlock({ business, title }: { business: Business; title: string }) {
  const { street, suburb, state, postcode, note } = business.address;
  const place = street ? `${street}, ${suburb} ${state} ${postcode}` : `${suburb} ${state}`;
  const book = bookingLink(business);
  return (
    <div data-area="contact" className={cn('grid overflow-hidden rounded-lg bg-surface-page shadow-m', business.mapEmbed && 'lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]')}>
      {business.mapEmbed && (
        <iframe
          src={business.mapEmbed}
          title={`Map showing ${business.name}`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="block aspect-[4/3] h-full w-full border-0 lg:aspect-auto"
        />
      )}
      <div className="p-xl">
        <div className="mb-s">
          <Kicker>{street ? 'Find us' : 'Where we work'}</Kicker>
        </div>
        <h2 className="mt-0 mb-m text-title-sm font-heavy text-text-primary">{title}</h2>
        <ul className="m-0 mb-l grid list-none gap-s p-0 text-body">
          <li className="flex gap-s">
            <Icon.pin className="mt-3xs size-5 shrink-0 text-text-action" aria-hidden="true" />
            <span>
              {business.mapLink ? (
                <a href={business.mapLink} target="_blank" rel="nofollow noopener" className="font-strong text-text-primary hover:text-text-action">
                  {place}
                </a>
              ) : (
                <span className="font-strong text-text-primary">{place}</span>
              )}
              {note && <span className="block text-body-sm text-text-muted">{note}</span>}
            </span>
          </li>
          <li className="flex gap-s">
            <Icon.phone className="mt-3xs size-5 shrink-0 text-text-action" aria-hidden="true" />
            <a href={business.phoneHref} className="font-strong text-text-primary hover:text-text-action">
              {business.phone}
            </a>
          </li>
          {business.email && (
            <li className="flex gap-s">
              <Icon.mail className="mt-3xs size-5 shrink-0 text-text-action" aria-hidden="true" />
              <a href={`mailto:${business.email}`} className="[overflow-wrap:anywhere] font-strong text-text-primary hover:text-text-action">
                {business.email}
              </a>
            </li>
          )}
          {business.hours.length > 0 && (
            <li className="flex gap-s">
              <Icon.clock className="mt-3xs size-5 shrink-0 text-text-action" aria-hidden="true" />
              <span className="font-strong">
                <OpenNow hours={business.hours} timeZone={business.timeZone} fallback="Opening hours" />
              </span>
            </li>
          )}
        </ul>
        <HoursTable business={business} />
        <div className="mt-l">
          <ButtonRow
            buttons={[
              ...(book ? [{ href: book.href, label: bookingAction(business).label, icon: bookingAction(business).icon }] : []),
              ...(business.mapLink ? [{ href: business.mapLink, label: 'Directions', kind: 'secondary' as const }] : []),
            ]}
          />
        </div>
      </div>
    </div>
  );
}

export function CtaBand({ business, title, text, note }: { business: Business; title: string; text: string; note?: string }) {
  return (
    <section className="bg-surface-page py-section">
      <div className="site-shell">
        {/* A photo set into the band's right side, faded under the text, when the theme names one (--site-cta-image). */}
        <div className="relative overflow-hidden rounded-lg bg-surface-dark bg-(image:--site-cta-image) bg-contain bg-right bg-no-repeat p-2xl">
          <div aria-hidden="true" className="absolute inset-0 bg-linear-to-r from-surface-dark from-45% via-surface-dark/80 via-65% to-surface-dark/10" />
          <div className="relative max-w-measure-tight">
            <h2 className="mt-0 mb-s text-title font-heavy text-text-on-dark">{title}</h2>
            <p className="mt-0 mb-l text-lead text-text-on-dark-muted">{text}</p>
            <ButtonRow buttons={ctaButtons(business)} />
            {note && <p className="mt-l mb-0 text-body-sm text-text-on-dark-muted">{note}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

function ctaButtons(business: Business): ButtonLink[] {
  const action = bookingAction(business);
  const link = bookingLink(business);
  const book: ButtonLink[] = link
    ? [{ href: link.href, label: action.label, icon: action.icon, kind: action.callFirst ? 'onDark' : 'onDarkPrimary' }]
    : [];
  const call: ButtonLink = { href: business.phoneHref, label: business.phone, spoken: 'Call', icon: 'phone', kind: action.callFirst ? 'onDarkPrimary' : 'onDark' };
  return action.callFirst ? [call, ...book] : [...book, call];
}

export function Timetable({ days }: { days: { day: string; classes: { time: string; with: string }[] }[] }) {
  return (
    <div className="grid grid-cols-2 gap-s sm:grid-cols-3 lg:grid-cols-6">
      {days.map((d) => (
        <div key={d.day} className="overflow-hidden rounded-md border border-border-default bg-surface-page">
          <h3 className="m-0 bg-surface-dark px-s py-xs text-center text-body-sm font-heavy text-text-on-dark">{d.day}</h3>
          <ul className="m-0 grid list-none gap-xs p-xs">
            {d.classes.map((c) => (
              <li key={c.time} className="rounded-sm bg-surface-muted p-xs text-body-sm text-text-secondary">
                <strong className="block text-text-primary">{c.time}</strong>
                with {c.with}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function ProductGrid({ products }: { products: { name: string; image: string; text: string }[] }) {
  return (
    <div data-area="products" className="grid gap-m sm:grid-cols-2 lg:grid-cols-3">
      {products.map((p) => (
        <div key={p.name} className="grid grid-cols-[88px_minmax(0,1fr)] gap-m rounded-md border border-border-default bg-surface-page p-m">
          <Image src={p.image} alt={p.name} width={88} height={88} sizes="88px" className="size-22 rounded-sm object-contain" />
          <div>
            <h3 className="mt-0 mb-2xs text-body font-heavy text-text-primary">{p.name}</h3>
            <p className="m-0 text-body-sm text-text-muted">{p.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
