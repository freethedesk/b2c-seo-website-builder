import Image from 'next/image';
import Link from '@/components/common/Link';
import type { ReactNode } from 'react';

import { BUTTON } from '@/components/site/buttons';
import { Kicker } from '@/components/site/Kicker';
import { Icon } from '@/components/site/icons';
import { cn } from '@/lib/utils';

/**
 * The page sections every site builds from. Each is plain layout over semantic tokens, so a site's theme.css
 * re-colours it and no section takes a className.
 */

export type Band = 'page' | 'muted' | 'tint' | 'dark';

/**
 * The heading face for a label set in a heading's style (a `p`, not an h2 or h3): base.css gives h1 to h4 the
 * `--font-heading` face, so a label that looks like a heading takes it here.
 */
export const HEADING_FACE = '[font-family:var(--font-heading)]';

const BAND: Record<Band, string> = {
  page: 'bg-surface-page',
  muted: 'bg-surface-muted',
  tint: 'bg-surface-tint-strong',
  dark: 'bg-surface-dark text-text-on-dark',
};

/** A full-width band with the page rail inside. */
export function Section({ band = 'page', id, children }: { band?: Band; id?: string; children: ReactNode }) {
  return (
    <section id={id} className={cn('py-section', BAND[band])}>
      <div className="site-shell">{children}</div>
    </section>
  );
}

/** Eyebrow, heading and standfirst at the top of a section. */
export function SectionHeading({
  eyebrow,
  title,
  lead,
  onDark = false,
  center = false,
  action,
  heading = true,
}: {
  eyebrow?: string;
  title: string;
  lead?: ReactNode;
  onDark?: boolean;
  center?: boolean;
  action?: ReactNode;
  /**
   * False sets the title as a label (a `p` in the h2's look and face) rather than an h2: for a block repeated on every
   * page of a template (the related block), whose title as a heading would blur what the page is about. Default: h2.
   */
  heading?: boolean;
}) {
  const Title = heading ? 'h2' : 'p';
  return (
    <div className={cn('mb-xl flex flex-wrap items-end justify-between gap-m', center && 'justify-center text-center')}>
      <div className={cn('max-w-measure-wide', center && 'mx-auto')}>
        {eyebrow && (
          <div className={cn('mb-s', center && 'flex justify-center')}>
            <Kicker onDark={onDark}>{eyebrow}</Kicker>
          </div>
        )}
        <Title
          className={cn(
            'm-0 text-title leading-tight font-heavy tracking-(--site-heading-tracking)',
            !heading && HEADING_FACE,
            onDark ? 'text-text-on-dark' : 'text-text-primary',
          )}
        >
          {title}
        </Title>
        {lead && (
          <p className={cn('mt-s mb-0 text-lead', onDark ? 'text-text-on-dark-muted' : 'text-text-muted')}>{lead}</p>
        )}
      </div>
      {action}
    </div>
  );
}

export interface ButtonLink {
  href: string;
  label: string;
  kind?: keyof typeof BUTTON;
  icon?: 'phone' | 'calendar' | 'quote' | 'pin';
  external?: boolean;
}

/** A row of buttons; an external link (a booking system, `tel:`) is an `<a>`, a page of the site is a `Link`. */
export function ButtonRow({ buttons, center = false }: { buttons: ButtonLink[]; center?: boolean }) {
  return (
    <div className={cn('flex flex-wrap gap-s', center && 'justify-center')}>
      {buttons.map((b) => {
        const IconTag = b.icon ? Icon[b.icon] : null;
        const inner = (
          <>
            {IconTag && <IconTag className="size-4" aria-hidden="true" />}
            {b.label}
          </>
        );
        const className = BUTTON[b.kind ?? 'primary'];
        return b.external || /^(tel:|mailto:|https?:)/.test(b.href) ? (
          <a key={b.label} href={b.href} className={className} {...(b.href.startsWith('http') ? { target: '_blank', rel: 'nofollow noopener' } : {})}>
            {inner}
          </a>
        ) : (
          <Link key={b.label} href={b.href} className={className}>
            {inner}
          </Link>
        );
      })}
    </div>
  );
}

/** A list of short reassurances, each with a tick. */
export function TickList({ items, onDark = false }: { items: string[]; onDark?: boolean }) {
  return (
    <ul className="m-0 grid list-none gap-xs p-0">
      {items.map((item) => (
        <li key={item} className={cn('flex items-start gap-xs text-body', onDark ? 'text-text-on-dark' : 'text-text-secondary')}>
          <Icon.check className={cn('mt-3xs size-4 shrink-0', onDark ? 'text-accent-on-dark' : 'text-text-success')} aria-hidden="true" />
          {item}
        </li>
      ))}
    </ul>
  );
}

/** The home page's opening: copy and buttons beside the business's own best photo. */
export function Hero({
  eyebrow,
  title,
  lead,
  buttons,
  ticks,
  image,
  badge,
}: {
  eyebrow: string;
  title: ReactNode;
  lead: string;
  buttons: ButtonLink[];
  ticks: string[];
  image: { src: string; alt: string; width: number; height: number };
  badge?: ReactNode;
}) {
  return (
    <section className="bg-(image:--site-hero-bg) bg-surface-muted pt-section-half pb-section-tall">
      <div className="site-shell grid items-center gap-2xl lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div className="order-2 lg:order-1">
          <div className="mb-m">
            <Kicker>{eyebrow}</Kicker>
          </div>
          <h1 className="m-0 text-(length:--site-hero-size) leading-tight font-heavy tracking-(--site-heading-tracking) text-text-primary">{title}</h1>
          <p className="mt-l mb-xl max-w-copy text-lead text-text-muted">{lead}</p>
          <ButtonRow buttons={buttons} />
          <div className="mt-l">
            <TickList items={ticks} />
          </div>
        </div>
        <div className="relative order-1 lg:order-2">
          <div aria-hidden="true" className="absolute -top-m -right-m hidden h-2/5 w-2/5 rounded-lg bg-accent lg:block" />
          <Image
            src={image.src}
            alt={image.alt}
            width={image.width}
            height={image.height}
            priority
            className="relative aspect-[4/3] w-full rounded-lg object-cover shadow-l"
          />
          {badge && (
            <div className="absolute bottom-m left-m rounded-md bg-surface-page px-m py-s text-body-sm text-text-muted shadow-m lg:-left-m">
              {badge}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** "What brings you in?": a grid of plain-language problems, each linking to the page that treats it. */
export function LinkTiles({ items }: { items: { label: string; note: string; href: string }[] }) {
  return (
    <div className="grid gap-s sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          className="group flex items-center justify-between gap-s rounded-md border border-border-default bg-surface-page p-m transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-px hover:border-border-strong hover:shadow-s"
        >
          <span>
            <span className="block text-body font-strong text-text-primary">{item.label}</span>
            <span className="block text-body-sm text-text-muted">{item.note}</span>
          </span>
          <span aria-hidden="true" className="text-text-action transition-transform group-hover:translate-x-3xs">
            &rarr;
          </span>
        </Link>
      ))}
    </div>
  );
}

export interface Card {
  href: string;
  title: string;
  text: string;
  image: string;
  imageAlt: string;
}

/** Photo cards linking to pages: services, articles. */
export function CardGrid({ cards, linkLabel = 'Learn more', fit = 'cover' }: { cards: Card[]; linkLabel?: string; fit?: 'cover' | 'contain' }) {
  return (
    <div className="grid gap-l sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card) => (
        <Link
          key={card.href}
          href={card.href}
          className="group flex flex-col overflow-hidden rounded-lg bg-surface-page shadow-s transition-[box-shadow,transform] duration-200 hover:-translate-y-3xs hover:shadow-m"
        >
          <Image
            src={card.image}
            alt={card.imageAlt}
            width={480}
            height={360}
            className={cn('aspect-[4/3] w-full bg-surface-muted', fit === 'cover' ? 'object-cover' : 'object-contain')}
          />
          <div className="flex flex-1 flex-col gap-xs p-l">
            <h3 className="m-0 text-lead leading-snug font-heavy text-text-primary">{card.title}</h3>
            <p className="m-0 flex-1 text-body text-text-muted">{card.text}</p>
            <span className="mt-s text-body font-strong text-text-action">
              {linkLabel} <span aria-hidden="true">&rarr;</span>
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}

/** Dark-band tiles: the equipment, the specialist kit. */
export function DarkTiles({ tiles }: { tiles: Card[] }) {
  return (
    <div className="grid gap-m sm:grid-cols-2 lg:grid-cols-4">
      {tiles.map((tile) => (
        <Link
          key={tile.href}
          href={tile.href}
          className="flex flex-col overflow-hidden rounded-lg border border-border-on-dark bg-surface-dark-soft transition-[background,transform] duration-200 hover:-translate-y-3xs hover:bg-surface-dark-hover"
        >
          <Image src={tile.image} alt={tile.imageAlt} width={360} height={360} className="aspect-square w-full bg-surface-page object-cover" />
          <div className="grid gap-2xs p-m">
            <h3 className="m-0 text-lead font-heavy text-text-on-dark">{tile.title}</h3>
            <p className="m-0 text-body-sm text-text-on-dark-muted">{tile.text}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}

/** A photo beside copy; `reverse` puts the photo on the right. */
export function SplitFeature({
  image,
  children,
  reverse = false,
  badge,
}: {
  image: { src: string; alt: string; width: number; height: number };
  children: ReactNode;
  reverse?: boolean;
  badge?: ReactNode;
}) {
  return (
    <div className="grid items-center gap-2xl lg:grid-cols-2">
      <div className={cn('relative', reverse && 'lg:order-2')}>
        <Image src={image.src} alt={image.alt} width={image.width} height={image.height} className="w-full rounded-lg object-cover shadow-m" />
        {badge && <div className="absolute -bottom-m left-m w-64 rounded-md bg-surface-page p-m shadow-m">{badge}</div>}
      </div>
      <div className="grid content-start gap-m">{children}</div>
    </div>
  );
}

/** Numbered steps: "your first visit". Three across on a desktop, or `columns={4}` for four steps in one row. */
export function StepList({ steps, columns = 3 }: { steps: { title: string; text: string }[]; columns?: 3 | 4 }) {
  return (
    <ol className={cn('m-0 grid list-none gap-l p-0', columns === 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'lg:grid-cols-3')}>
      {steps.map((step, i) => (
        <li key={step.title} className="rounded-lg bg-surface-page p-xl shadow-s">
          <span className="mb-m grid size-10 place-items-center rounded-circle bg-action-primary text-body font-heavy text-text-on-brand">
            {i + 1}
          </span>
          <h3 className="mt-0 mb-xs text-lead font-heavy text-text-primary">{step.title}</h3>
          <p className="m-0 text-body text-text-muted">{step.text}</p>
        </li>
      ))}
    </ol>
  );
}

/** Prices as cards; `feature` outlines the one to look at first. */
export function PriceCards({ prices }: { prices: { name: string; price: string; note?: string; saving?: string; feature?: boolean }[] }) {
  return (
    <div className="grid gap-s sm:grid-cols-3">
      {prices.map((p) => (
        <div
          key={p.name}
          className={cn(
            'rounded-md border bg-surface-page p-m text-center',
            p.feature ? 'border-action-primary shadow-s' : 'border-border-default',
          )}
        >
          <p className="m-0 text-body-sm text-text-muted">{p.name}</p>
          <p className="my-2xs text-title-sm font-heavy text-text-primary">{p.price}</p>
          {p.note && <p className="m-0 text-body-sm text-text-muted">{p.note}</p>}
          {p.saving && <p className="m-0 text-body-sm font-strong text-text-success">{p.saving}</p>}
        </div>
      ))}
    </div>
  );
}

export interface Person {
  name: string;
  role: string;
  image: string;
  href?: string;
  note?: string;
}

/** Portraits with names and roles; a person with an `href` links to their page. */
export function PersonGrid({ people, size = 'm' }: { people: Person[]; size?: 's' | 'm' }) {
  return (
    <div className={cn('grid gap-l', size === 'm' ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5' : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-6')}>
      {people.map((person) => {
        const body = (
          <>
            <Image
              src={person.image}
              alt={`${person.name}, ${person.role}`}
              width={300}
              height={300}
              className="aspect-square w-full rounded-lg bg-surface-muted object-cover object-top"
            />
            <p className="mt-s mb-0 text-body font-heavy text-text-primary">{person.name}</p>
            <p className="m-0 text-body-sm text-text-muted">{person.role}</p>
            {person.note && <p className="mt-2xs mb-0 text-caption text-text-subtle">{person.note}</p>}
          </>
        );
        return person.href ? (
          <Link key={person.name} href={person.href} className="group block transition-transform duration-200 hover:-translate-y-3xs">
            {body}
          </Link>
        ) : (
          <div key={person.name}>{body}</div>
        );
      })}
    </div>
  );
}
