import Image from 'next/image';
import Link from '@/components/common/Link';
import type { ReactNode } from 'react';

import { Glyph } from '@/components/site/Glyph';
import { Icon, SocialIcon } from '@/components/site/icons';
import { Panel } from '@/components/site/pages';
import { ButtonRow, HEADING_FACE, type ButtonLink } from '@/components/site/sections';
import type { PhotoTile, Picture } from '@/lib/site-helpers';
import { focusRingClassName } from '@/lib/controlState';
import { cn } from '@/lib/utils';

/**
 * The page blocks, made once for every site. Each takes values already resolved (links as the site serves them,
 * pictures with their sizes: `lib/site-helpers.ts`), reads semantic tokens only (docs/token-contract.md), and takes no
 * className: props choose layout and parts, a site's theme.css the look. Card, step and tile titles default to `p`
 * labels in the heading face, as each repeats a heading found elsewhere (each card names a page whose h1 says the
 * same); `title="h3"` makes them headings.
 */

/* ---------------------------------------------------------------- links */

const TEXT_LINK = 'text-body font-strong text-text-action underline underline-offset-4 hover:no-underline';

/** A text link with an arrow: to a page of the site (an href as the site serves it) or outside it (a new tab, ↗). */
export function MoreLink({ href, label }: { href: string; label: string }) {
  if (/^https?:/.test(href)) {
    return (
      <a href={href} target="_blank" rel="nofollow noopener" className={TEXT_LINK}>
        {label}&nbsp;<span aria-hidden="true">&#8599;</span>
      </a>
    );
  }
  return (
    <Link href={href} className={TEXT_LINK}>
      {label}&nbsp;<span aria-hidden="true">&rarr;</span>
    </Link>
  );
}

/** An email address as a mailto link, breakable at the @ on a phone. `tone` picks its colour for the surface it sits on. */
export function Email({ address, tone = 'action' }: { address: string; tone?: 'action' | 'onDark' }) {
  const [user, domain] = address.split('@');
  return (
    <a
      href={`mailto:${address}`}
      className={cn('min-w-0 font-strong break-words underline-offset-4 hover:underline', tone === 'onDark' ? 'text-text-on-dark' : 'text-text-action')}
    >
      {user}@<wbr />
      {domain}
    </a>
  );
}

/* ---------------------------------------------------------------- photos */

/* Static class strings per breakpoint, so Tailwind sees each one. */
const COLS: Record<'base' | 'sm' | 'lg', Record<number, string>> = {
  base: { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' },
  sm: { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-4' },
  lg: { 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6' },
};
/* The wide first tile at 8:3, as tall as the 4:3 tiles beside it (two columns wide, one row high). */
const WIDE: Record<'base' | 'sm' | 'lg', [string, string]> = {
  base: ['col-span-2 [&_img]:aspect-[8/3]', 'col-span-1 [&_img]:aspect-[4/3]'],
  sm: ['sm:col-span-2 sm:[&_img]:aspect-[8/3]', 'sm:col-span-1 sm:[&_img]:aspect-[4/3]'],
  lg: ['lg:col-span-2 lg:[&_img]:aspect-[8/3]', 'lg:col-span-1 lg:[&_img]:aspect-[4/3]'],
};

/** Columns at each width that leave no hole in the last row: an exact fit, else the first tile two columns wide. */
function gridFor(n: number, options: Record<'base' | 'sm' | 'lg', number[]>): { cols: string; first: string } {
  const cols: string[] = [];
  const first: string[] = [];
  for (const bp of ['base', 'sm', 'lg'] as const) {
    const fits = options[bp].filter((c) => c <= Math.max(n, 2));
    const exact = fits.find((c) => n % c === 0);
    const wide = fits.find((c) => (n + 1) % c === 0);
    const c = exact ?? wide ?? fits[0] ?? 2;
    cols.push(COLS[bp][c]);
    first.push(WIDE[bp][exact === undefined && wide !== undefined ? 0 : 1]);
  }
  return { cols: cols.join(' '), first: first.join(' ') };
}

/**
 * The business's own photos as 4:3 tiles, two across on a phone, the count per row picked so the last row has no hole.
 * A tile opens its full file in a new tab, or a page of the site when it has `href` (a captioned tile: home's project
 * preview). One photo alone is drawn whole at a fixed width. `narrow` for a grid inside an article column.
 */
export function PhotoGrid({ photos, narrow = false }: { photos: PhotoTile[]; narrow?: boolean }) {
  if (photos.length === 1 && !photos[0].caption) {
    const p = photos[0];
    return (
      <a
        href={p.href ?? p.full}
        {...(p.href ? {} : { target: '_blank', rel: 'noopener' })}
        className={cn('block overflow-hidden rounded-md', p.height > p.width ? 'max-w-[20rem]' : 'max-w-[32rem]', focusRingClassName)}
      >
        <Image src={p.src} alt={p.alt} width={p.width} height={p.height} sizes="32rem" loading="lazy" className="h-auto w-full" />
      </a>
    );
  }
  const { cols, first } = gridFor(photos.length, { base: [2], sm: [2, 3], lg: narrow ? [2, 3] : [3, 4, 5] });
  const sizes = narrow ? '(min-width: 1024px) 22vw, 50vw' : '(min-width: 1024px) 25vw, 50vw';
  return (
    <ul className={cn('m-0 grid list-none gap-xs p-0 sm:gap-s', cols)}>
      {photos.map((photo, i) => (
        <li key={photo.src + (photo.caption ?? '')} className={cn(i === 0 ? first : '[&_img]:aspect-[4/3]')}>
          <a
            href={photo.href ?? photo.full}
            {...(photo.href ? {} : { target: '_blank', rel: 'noopener' })}
            className={cn('group block overflow-hidden rounded-md bg-surface-tint-strong', focusRingClassName)}
          >
            <Image
              src={photo.src}
              alt={photo.alt}
              width={photo.width}
              height={photo.height}
              sizes={sizes}
              loading="lazy"
              className="w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            {photo.caption && <span className="block bg-surface-page px-xs pt-xs pb-2xs text-body font-strong text-text-primary">{photo.caption}</span>}
          </a>
        </li>
      ))}
    </ul>
  );
}

/* ---------------------------------------------------------------- picker, cards, steps */

export interface TileLink {
  label: string;
  /** As the site serves it (`helpers.href`). */
  href: string;
}

/**
 * Needs in the customer's words, each to the page that answers it ("What does your garden need?"): two across on a
 * phone, four from lg when the tiles fill rows of four, else three. `closing` adds a dark last tile (to the services
 * hub), to make the count fill the rows.
 */
export function PickerTiles({ items, closing }: { items: TileLink[]; closing?: TileLink }) {
  const total = items.length + (closing ? 1 : 0);
  const tile =
    'group flex min-h-[var(--tap-min)] h-full w-full items-start justify-between gap-s rounded-md border border-l-[3px] p-s transition-[border-color,box-shadow] duration-200 hover:shadow-s sm:p-m';
  return (
    <ul className={cn('m-0 grid list-none grid-cols-2 gap-s p-0', total % 4 === 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
      {items.map((item) => (
        <li key={item.label} className="flex">
          <Link href={item.href} className={cn(tile, 'border-border-default border-l-accent bg-surface-page hover:border-border-strong', focusRingClassName)}>
            <span className="min-w-0 text-body-sm leading-snug font-strong text-text-primary sm:text-body">{item.label}</span>
            <span aria-hidden="true" className="text-text-action transition-transform group-hover:translate-x-3xs">
              &rarr;
            </span>
          </Link>
        </li>
      ))}
      {closing && (
        <li className="flex">
          <Link href={closing.href} className={cn(tile, 'border-surface-dark border-l-accent bg-surface-dark', focusRingClassName)}>
            <span className="min-w-0 text-body-sm leading-snug font-strong text-text-on-dark sm:text-body">{closing.label}</span>
            <span aria-hidden="true" className="text-accent-on-dark transition-transform group-hover:translate-x-3xs">
              &rarr;
            </span>
          </Link>
        </li>
      )}
    </ul>
  );
}

/** A card to a page of the site: its title, one line and its own photo (none: the `fallback` mark in its place). */
export interface PageCard {
  title: string;
  /** As the site serves it (`helpers.href`). */
  href: string;
  text: string;
  image?: Picture;
}

/**
 * Photo cards to pages (services): a row each on a phone (a 7rem photo strip beside the words), photo on top from sm;
 * 2, 3 or 4 across from lg. A page with no photo of its own shows `fallback` (the business's logo) on the muted
 * surface in the picture area, never another page's photo. Where fewer than half the cards have a photo the cards are
 * words alone, with no picture area: the logo on most cards says nothing. `closing` adds a dark last card (to the hub).
 */
export function ServiceCards({
  cards,
  columns = 4,
  title = 'p',
  fallback,
  closing,
}: {
  cards: PageCard[];
  columns?: 2 | 3 | 4;
  title?: 'h3' | 'p';
  fallback?: { src: string; width: number; height: number };
  closing?: { label: string; href: string; text: string };
}) {
  const Title = title;
  const plain = cards.filter((card) => card.image).length * 2 < cards.length;
  return (
    <ul className={cn('m-0 grid list-none gap-s p-0 sm:grid-cols-2 sm:gap-l', { 2: '', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4' }[columns])}>
      {cards.map((card) => (
        <li key={card.href} className="flex">
          <Link
            href={card.href}
            className={cn(
              'group w-full overflow-hidden rounded-lg border border-border-default bg-surface-page transition-shadow duration-200 hover:shadow-m',
              plain ? 'flex flex-col' : 'grid grid-cols-[7rem_minmax(0,1fr)] sm:flex sm:flex-col',
              focusRingClassName,
            )}
          >
            {!plain && (
              <span className={cn('relative block min-h-24 sm:aspect-[4/3] sm:min-h-0', !card.image && 'bg-surface-muted')}>
                {card.image ? (
                  <Image
                    src={card.image.src}
                    alt={card.image.alt}
                    width={card.image.width}
                    height={card.image.height}
                    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 7rem"
                    className="absolute inset-0 h-full w-full bg-surface-muted object-cover"
                  />
                ) : (
                  fallback && (
                    <span className="absolute inset-0 grid place-items-center p-xs">
                      <Image src={fallback.src} alt="" width={fallback.width} height={fallback.height} sizes="12rem" className="h-auto w-full sm:w-3/5" />
                    </span>
                  )
                )}
              </span>
            )}
            <span className="grid content-start gap-2xs p-m sm:flex sm:flex-1 sm:flex-col sm:gap-xs sm:p-l">
              <Title
                className={cn(
                  'm-0 text-lead leading-snug font-heavy text-text-primary group-hover:text-text-action',
                  HEADING_FACE,
                  plain && 'flex items-start justify-between gap-s',
                )}
              >
                {card.title}
                {plain && (
                  <span aria-hidden="true" className="text-text-action">
                    &rarr;
                  </span>
                )}
              </Title>
              <span className="text-body-sm text-text-muted sm:text-body">{card.text}</span>
            </span>
          </Link>
        </li>
      ))}
      {closing && (
        <li className="flex">
          <Link
            href={closing.href}
            className={cn('group flex w-full flex-col justify-center gap-xs rounded-lg bg-surface-dark p-l transition-shadow duration-200 hover:shadow-m', focusRingClassName)}
          >
            <span className={cn('text-lead leading-snug font-heavy text-text-on-dark', HEADING_FACE)}>
              {closing.label}&nbsp;<span aria-hidden="true">&rarr;</span>
            </span>
            <span className="text-body-sm text-text-on-dark-muted sm:text-body">{closing.text}</span>
          </Link>
        </li>
      )}
    </ul>
  );
}

/**
 * Numbered steps ("How does a quote work?"): the number beside each title, on a card with an accent top edge; three or
 * four across from lg as the count divides.
 */
export function Steps({ steps, title = 'p' }: { steps: { title: string; text: string }[]; title?: 'h3' | 'p' }) {
  const Title = title;
  const grid = steps.length % 3 === 0 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-4';
  return (
    <ol className={cn('m-0 grid list-none gap-s p-0 sm:gap-m', grid)}>
      {steps.map((step, i) => (
        <li key={step.title} className="rounded-lg border border-border-default border-t-[3px] border-t-accent bg-surface-page p-m sm:p-l">
          <div className="mb-xs flex items-start gap-s">
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-circle bg-action-primary text-body font-heavy text-text-on-brand">
              {i + 1}
            </span>
            <Title className={cn('m-0 pt-3xs text-lead leading-snug font-heavy text-text-primary', HEADING_FACE)}>{step.title}</Title>
          </div>
          <p className="m-0 text-body text-text-muted">{step.text}</p>
        </li>
      ))}
    </ol>
  );
}

/* ---------------------------------------------------------------- contact */

/** One contact line: its label, then the words, linked where `href` is given (tel:, mailto:, a social page). */
export interface ContactLine {
  label: string;
  value: string;
  href?: string;
}

/** Labelled contact lines (a home page's area block, the contact page): label over value on a phone, beside it from sm. */
export function ContactLines({ items }: { items: ContactLine[] }) {
  const link = 'font-strong text-text-action underline-offset-4 hover:underline';
  return (
    <dl className="m-0 grid gap-s text-body">
      {items.map((d) => (
        <div key={d.label} className="grid items-baseline gap-x-s sm:grid-cols-[5.5rem_minmax(0,1fr)]">
          <dt className="font-strong text-text-primary">{d.label}</dt>
          <dd className="m-0 min-w-0 text-text-secondary">
            {!d.href ? (
              <span>{d.value}</span>
            ) : d.href.startsWith('mailto:') ? (
              <Email address={d.href.slice(7)} />
            ) : /^https?:/.test(d.href) ? (
              <a href={d.href} target="_blank" rel="nofollow noopener" className={link}>
                {d.value}&nbsp;<span aria-hidden="true">&#8599;</span>
              </a>
            ) : (
              <a href={d.href} className={cn(link, 'whitespace-nowrap')}>
                {d.value}
              </a>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The dark side panel beside an article (every service page, About): a label (repeated on every page of the template,
 * so not a heading), one line, the page's buttons stacked, then the email.
 */
export function CallPanel({ title, line, buttons, email }: { title: string; line?: string; buttons: ButtonLink[]; email?: string }) {
  return (
    <Panel title={title} tone="dark" heading={false}>
      {line && <p className="mt-0 mb-m text-body text-text-on-dark-muted">{line}</p>}
      <div className="[&>div]:flex-col [&>div]:items-stretch">
        <ButtonRow buttons={buttons} />
      </div>
      {email && (
        <p className="mt-m mb-0 flex items-start gap-xs text-body-sm text-text-on-dark-muted">
          <Icon.mail className="mt-3xs size-4 shrink-0 text-accent-on-dark" aria-hidden="true" />
          <Email address={email} tone="onDark" />
        </p>
      )}
    </Panel>
  );
}

/**
 * The business's social pages as a row of the networks' marks (under a footer's blurb): each opens the page in a new
 * tab and is named for a screen reader. A network with no mark in SocialIcon stays a worded link.
 */
export function SocialLinks({ links }: { links: { label: string; href: string }[] }) {
  if (!links.length) return null;
  return (
    <ul className="m-0 -ml-2.5 flex list-none flex-wrap items-center gap-2xs p-0 text-body-sm">
      {links.map((l) => {
        const mark = l.label.toLowerCase();
        return (
          <li key={l.href}>
            {Object.hasOwn(SocialIcon, mark) ? (
              <a
                href={l.href}
                target="_blank"
                rel="nofollow noopener"
                aria-label={l.label}
                title={l.label}
                className={cn('grid size-[var(--tap-min)] place-items-center rounded-md text-text-action transition-opacity duration-200 hover:opacity-70', focusRingClassName)}
              >
                <Glyph name={mark as keyof typeof SocialIcon} className="size-6" />
              </a>
            ) : (
              <a href={l.href} target="_blank" rel="nofollow noopener" className="ml-2.5 inline-flex min-h-[var(--tap-min)] items-center font-strong text-text-action underline-offset-4 hover:underline">
                {l.label}&nbsp;<span aria-hidden="true">&#8599;</span>
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------------------------------------------------------- split blocks */

const H2_SMALL = 'mt-0 mb-s text-title-sm leading-tight font-heavy tracking-(--site-heading-tracking) text-text-primary';
const ANCHOR = 'scroll-mt-[calc(var(--header-height)+var(--space-m))] lg:scroll-mt-[calc(var(--header-height-lg)+var(--space-l))]';

/**
 * A contact page's first row: the form (its h2 and line over `form`, an EnquiryCard) beside the contact details on
 * the muted surface (their h2 over ContactLines); stacked on a phone, the form first.
 */
export function ContactSplit({
  id,
  title,
  text,
  form,
  details,
}: {
  id: string;
  title: string;
  text: string;
  form: ReactNode;
  details: { id: string; title: string; lines: ContactLine[] };
}) {
  return (
    <div className="grid items-start gap-xl lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-2xl">
      <div id={id} className={cn('grid min-w-0 gap-m', ANCHOR)}>
        <div>
          <h2 className={H2_SMALL}>{title}</h2>
          <p className="m-0 text-body text-text-muted">{text}</p>
        </div>
        {form}
      </div>
      <div id={details.id} className={cn('min-w-0 rounded-lg bg-surface-muted p-l sm:p-xl', ANCHOR)}>
        <h2 className={H2_SMALL}>{details.title}</h2>
        <div className="mt-m">
          <ContactLines items={details.lines} />
        </div>
      </div>
    </div>
  );
}

/** The map beside a short h2 and line, with a link to open it in Google Maps. */
export function MapSplit({ title, text, embed, link, mapTitle }: { title: string; text: string; embed: string; link?: string; mapTitle: string }) {
  return (
    <div className="grid items-start gap-xl lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-2xl">
      <div className="max-w-measure-wide">
        <h2 className={H2_SMALL}>{title}</h2>
        <p className="m-0 text-lead text-text-secondary">{text}</p>
        {link && (
          <p className="mt-l mb-0">
            <MoreLink href={link} label="Open in Google Maps" />
          </p>
        )}
      </div>
      <iframe src={embed} title={mapTitle} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="block aspect-[4/3] w-full rounded-lg border-0 shadow-m" />
    </div>
  );
}

/**
 * Words beside a photo (home's "about" block): the heading, paragraphs and a link on the left, the photo on the right,
 * 3:2 on a phone and 4:5 beside the words.
 */
export function SplitText({ heading, paragraphs, link, image }: { heading: ReactNode; paragraphs: string[]; link?: TileLink; image: Picture }) {
  return (
    <div className="grid items-center gap-xl md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] md:gap-2xl">
      <div className="max-w-measure-wide">
        {heading}
        <div className="grid gap-m text-lead text-text-secondary">
          {paragraphs.map((p) => (
            <p key={p} className="m-0">
              {p}
            </p>
          ))}
        </div>
        {link && (
          <p className="mt-l mb-0">
            <MoreLink href={link.href} label={link.label} />
          </p>
        )}
      </div>
      <Image
        src={image.src}
        alt={image.alt}
        width={image.width}
        height={image.height}
        sizes="(min-width: 768px) 35vw, 100vw"
        className="aspect-[3/2] w-full rounded-lg object-cover shadow-m md:aspect-[4/5] md:max-w-[26rem] md:justify-self-end"
      />
    </div>
  );
}
