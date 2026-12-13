import Image from 'next/image';
import Link from '@/components/common/Link';
import type { ReactNode } from 'react';

import { Glyph } from '@/components/site/Glyph';
import { Icon, SocialIcon } from '@/components/site/icons';
import { Panel, Prose } from '@/components/site/pages';
import { VideoFacade } from '@/components/site/VideoFacade';
import { ButtonRow, HEADING_FACE, type ButtonLink } from '@/components/site/sections';
import type { PhotoTile, Picture } from '@/lib/site-helpers';
import { ASPECT, drawnWidth, focusStyle, isLandscape, phoneShape, ratioOf, type CutShape, type Focus, type Shape } from '@/lib/photo-shape';
import { focusRingClassName } from '@/lib/controlState';
import { outside } from '@/lib/outside';
import { cn } from '@/lib/utils';

/**
 * The page blocks, for every site. They take values already resolved (lib/site-helpers.ts), read semantic tokens only
 * and take no className: props choose layout, a site's theme.css the look. Card, step and tile titles are `p` labels
 * by default, as each repeats a heading found elsewhere; `title="h3"` makes them headings.
 */

const TEXT_LINK = 'text-body font-strong text-text-action underline underline-offset-4 hover:no-underline';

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

/** Breakable at the @ on a phone. */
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

/* Static class strings per breakpoint, so Tailwind sees each one. */
const COLS: Record<'base' | 'sm' | 'lg', Record<number, string>> = {
  base: { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' },
  sm: { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-4' },
  lg: { 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6' },
};
/*
 * The wide first tile spans two columns and one row: twice the frame's width over the same height (8:3 beside 4:3).
 * Whole class names per breakpoint, so Tailwind sees each one.
 */
const TILE: Record<'base' | 'sm' | 'lg', Record<CutShape, [wide: string, one: string]>> = {
  base: {
    '4/3': ['col-span-2 [&_img]:aspect-[8/3]', 'col-span-1 [&_img]:aspect-[4/3]'],
    '3/2': ['col-span-2 [&_img]:aspect-[3/1]', 'col-span-1 [&_img]:aspect-[3/2]'],
    '16/9': ['col-span-2 [&_img]:aspect-[32/9]', 'col-span-1 [&_img]:aspect-[16/9]'],
    '1/1': ['col-span-2 [&_img]:aspect-[2/1]', 'col-span-1 [&_img]:aspect-square'],
    '4/5': ['col-span-2 [&_img]:aspect-[8/5]', 'col-span-1 [&_img]:aspect-[4/5]'],
    '3/4': ['col-span-2 [&_img]:aspect-[3/2]', 'col-span-1 [&_img]:aspect-[3/4]'],
  },
  sm: {
    '4/3': ['sm:col-span-2 sm:[&_img]:aspect-[8/3]', 'sm:col-span-1 sm:[&_img]:aspect-[4/3]'],
    '3/2': ['sm:col-span-2 sm:[&_img]:aspect-[3/1]', 'sm:col-span-1 sm:[&_img]:aspect-[3/2]'],
    '16/9': ['sm:col-span-2 sm:[&_img]:aspect-[32/9]', 'sm:col-span-1 sm:[&_img]:aspect-[16/9]'],
    '1/1': ['sm:col-span-2 sm:[&_img]:aspect-[2/1]', 'sm:col-span-1 sm:[&_img]:aspect-square'],
    '4/5': ['sm:col-span-2 sm:[&_img]:aspect-[8/5]', 'sm:col-span-1 sm:[&_img]:aspect-[4/5]'],
    '3/4': ['sm:col-span-2 sm:[&_img]:aspect-[3/2]', 'sm:col-span-1 sm:[&_img]:aspect-[3/4]'],
  },
  lg: {
    '4/3': ['lg:col-span-2 lg:[&_img]:aspect-[8/3]', 'lg:col-span-1 lg:[&_img]:aspect-[4/3]'],
    '3/2': ['lg:col-span-2 lg:[&_img]:aspect-[3/1]', 'lg:col-span-1 lg:[&_img]:aspect-[3/2]'],
    '16/9': ['lg:col-span-2 lg:[&_img]:aspect-[32/9]', 'lg:col-span-1 lg:[&_img]:aspect-[16/9]'],
    '1/1': ['lg:col-span-2 lg:[&_img]:aspect-[2/1]', 'lg:col-span-1 lg:[&_img]:aspect-square'],
    '4/5': ['lg:col-span-2 lg:[&_img]:aspect-[8/5]', 'lg:col-span-1 lg:[&_img]:aspect-[4/5]'],
    '3/4': ['lg:col-span-2 lg:[&_img]:aspect-[3/2]', 'lg:col-span-1 lg:[&_img]:aspect-[3/4]'],
  },
};

/** Columns at each width that leave no hole in the last row: an exact fit, else the first tile two columns wide. */
function gridFor(n: number, options: Record<'base' | 'sm' | 'lg', number[]>, shape: CutShape): { cols: string; first: string; rest: string } {
  const cols: string[] = [];
  const first: string[] = [];
  for (const bp of ['base', 'sm', 'lg'] as const) {
    const fits = options[bp].filter((c) => c <= Math.max(n, 2));
    const exact = fits.find((c) => n % c === 0);
    const wide = fits.find((c) => (n + 1) % c === 0);
    const c = exact ?? wide ?? fits[0] ?? 2;
    cols.push(COLS[bp][c]);
    first.push(TILE[bp][shape][exact === undefined && wide !== undefined ? 0 : 1]);
  }
  return { cols: cols.join(' '), first: first.join(' '), rest: TILE.base[shape][1] };
}

/**
 * Tiles two across on a phone, the count per row picked so the last row has no hole. `own` keeps each photo's shape. A
 * tile opens its full file in a new tab, or `href`. One photo alone is drawn whole at a fixed width.
 */
export function PhotoGrid({ photos, narrow = false, shape = '4/3' }: { photos: PhotoTile[]; narrow?: boolean; shape?: Shape }) {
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
  const sizes = narrow ? '(min-width: 1024px) 22vw, 50vw' : '(min-width: 1024px) 25vw, 50vw';
  const own = shape === 'own';
  const { cols, first, rest } = own
    ? { cols: narrow ? 'columns-2 lg:columns-3' : 'columns-2 sm:columns-3 lg:columns-4', first: '', rest: '' }
    : gridFor(photos.length, { base: [2], sm: [2, 3], lg: narrow ? [2, 3] : [3, 4, 5] }, shape);
  return (
    <ul className={cn('m-0 list-none gap-xs p-0 sm:gap-s', own ? '' : 'grid', cols)}>
      {photos.map((photo, i) => (
        <li key={photo.src + (photo.caption ?? '')} className={cn(own ? 'mb-xs break-inside-avoid sm:mb-s' : i === 0 ? first : rest)}>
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
              style={focusStyle(photo.focus)}
              className={cn('w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]', own && 'h-auto')}
            />
            {photo.caption && <span className="block bg-surface-page px-xs pt-xs pb-2xs text-body font-strong text-text-primary">{photo.caption}</span>}
          </a>
        </li>
      ))}
    </ul>
  );
}

export interface TileLink {
  label: string;
  /** As the site serves it (`helpers.href`). */
  href: string;
}

/** `closing` adds a dark last tile to fill the rows. A tile to another site opens in a new tab, nofollow, with ↗. */
export function PickerTiles({ items, closing }: { items: TileLink[]; closing?: TileLink }) {
  const total = items.length + (closing ? 1 : 0);
  const arrow = (href: string) => (outside(href).rel ? '\u2197' : '\u2192');
  const tile =
    'group flex min-h-[var(--tap-min)] h-full w-full items-start justify-between gap-s rounded-md border border-l-[3px] p-s transition-[border-color,box-shadow] duration-200 hover:shadow-s sm:p-m';
  return (
    <ul className={cn('m-0 grid list-none grid-cols-2 gap-s p-0', total % 4 === 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
      {items.map((item) => (
        <li key={item.label} className="flex">
          <Link href={item.href} {...outside(item.href)} className={cn(tile, 'border-border-default border-l-accent bg-surface-page hover:border-border-strong', focusRingClassName)}>
            <span className="min-w-0 text-body-sm leading-snug font-strong text-text-primary sm:text-body">{item.label}</span>
            <span aria-hidden="true" className="text-text-action transition-transform group-hover:translate-x-3xs">
              {arrow(item.href)}
            </span>
          </Link>
        </li>
      ))}
      {closing && (
        <li className="flex">
          <Link href={closing.href} {...outside(closing.href)} className={cn(tile, 'border-surface-dark border-l-accent bg-surface-dark', focusRingClassName)}>
            <span className="min-w-0 text-body-sm leading-snug font-strong text-text-on-dark sm:text-body">{closing.label}</span>
            <span aria-hidden="true" className="text-accent-on-dark transition-transform group-hover:translate-x-3xs">
              {arrow(closing.href)}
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
  /** The part of the photo the card's frame keeps (the page's own `imageFocus`). */
  focus?: Focus;
}

/**
 * A page with no photo shows `fallback` (the logo), never another page's photo. Where fewer than half the cards have a
 * photo, the cards are words alone: the logo on most cards says nothing.
 */
export function ServiceCards({
  cards,
  columns = 4,
  title = 'p',
  fallback,
  closing,
  shape = '4/3',
}: {
  cards: PageCard[];
  columns?: 2 | 3 | 4;
  shape?: Shape;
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
              <span className={cn('relative block min-h-24 sm:min-h-0', ASPECT.sm[shape === 'own' && !card.image ? '4/3' : shape], !card.image && 'bg-surface-muted')}>
                {card.image ? (
                  <Image
                    src={card.image.src}
                    alt={card.image.alt}
                    width={card.image.width}
                    height={card.image.height}
                    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 7rem"
                    style={focusStyle(card.focus)}
                    className={cn('absolute inset-0 h-full w-full bg-surface-muted object-cover', shape === 'own' && 'sm:static sm:h-auto')}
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

/** Steps' columns by count, so no row is left with one card alone: 3 and 9 are rows of three from md, 5 is 3 + 2 from md and one row from xl. */
const STEP_COLUMNS: Record<number, string> = {
  2: 'sm:grid-cols-2',
  3: 'md:grid-cols-3',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
  5: 'md:grid-cols-3 xl:grid-cols-5',
  6: 'sm:grid-cols-2 lg:grid-cols-3',
  9: 'md:grid-cols-3',
};

export function Steps({ steps, title = 'p' }: { steps: { title: string; text: string }[]; title?: 'h3' | 'p' }) {
  const Title = title;
  const grid = steps.length === 1 ? '' : (STEP_COLUMNS[steps.length] ?? 'sm:grid-cols-2 lg:grid-cols-4');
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

/** Three selling points, each an icon on a disc, a bold title and one line: across from a tablet, stacked on a phone. */
export function KeyFacts({ facts, title }: { facts: { icon?: keyof typeof Icon; title: string; text: string }[]; title?: string }) {
  return (
    <>
      {title && <h2 className="m-0 mb-l text-lead leading-snug font-heavy text-text-primary">{title}</h2>}
      <ul className="m-0 grid list-none gap-x-l gap-y-m p-0 md:grid-cols-3">
        {facts.map((fact) => (
          <li key={fact.title} className="flex items-start gap-s">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-circle bg-surface-tint-strong text-accent">
              <Glyph name={fact.icon ?? 'check'} className="size-5" />
            </span>
            <div className="min-w-0">
              <p className={cn('m-0 text-body leading-snug font-heavy text-text-primary', HEADING_FACE)}>{fact.title}</p>
              <p className="m-0 mt-3xs text-body text-text-muted">{fact.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** One contact line: its label, then the words, linked where `href` is given (tel:, mailto:, a social page). */
export interface ContactLine {
  label: string;
  value: string;
  href?: string;
}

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

/** The label repeats on every page of the template, so it is not a heading. */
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

/** A network with no mark in SocialIcon stays a worded link. */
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

const H2_SMALL = 'mt-0 mb-s text-title-sm leading-tight font-heavy tracking-(--site-heading-tracking) text-text-primary';
const ANCHOR = 'scroll-mt-[calc(var(--header-height)+var(--space-m))] lg:scroll-mt-[calc(var(--header-height-lg)+var(--space-l))]';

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
  /** `extra` sits under the lines: the business's locations, the logos beside the form. */
  details: { id: string; title: string; lines: ContactLine[]; extra?: ReactNode };
}) {
  return (
    <div data-area="contact" className="grid items-start gap-xl lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-2xl">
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
        {details.extra && <div className="mt-xl grid gap-xl">{details.extra}</div>}
      </div>
    </div>
  );
}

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
 * A landscape photo keeps its own shape; any other is 4:5 beside the words, 3:2 on a phone, unless `shape` says.
 * `children` go under the words (a badges block's logos). `center`: the words are centred in their column.
 */
export function SplitText({
  heading,
  paragraphs = [],
  link,
  image,
  shape,
  focus,
  children,
  center = false,
  side = 'right',
}: {
  heading: ReactNode;
  paragraphs?: string[];
  link?: TileLink;
  image: Picture;
  shape?: Shape;
  focus?: Focus;
  children?: ReactNode;
  center?: boolean;
  /** The photo's side on a desktop; on a phone it follows the words. */
  side?: 'left' | 'right';
}) {
  const frame: Shape = shape ?? (isLandscape(image) ? 'own' : '4/5');
  const tall = frame !== 'own' && ratioOf(frame) < 1;
  return (
    <div className={cn('grid items-center gap-xl md:gap-2xl', side === 'left' ? 'md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]' : 'md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]')}>
      <div className={cn('max-w-measure-wide', center && 'mx-auto w-full text-center')}>
        {heading}
        {paragraphs.length > 0 && (
          <div className="grid gap-m text-lead text-text-secondary">
            {paragraphs.map((p) => (
              <p key={p} className="m-0">
                {p}
              </p>
            ))}
          </div>
        )}
        {children && <div className={cn(paragraphs.length > 0 && 'mt-l')}>{children}</div>}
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
        style={focusStyle(focus)}
        className={cn(
          'w-full rounded-lg object-cover shadow-m',
          side === 'left' ? 'md:order-first md:justify-self-start' : 'md:justify-self-end',
          ASPECT.base[phoneShape(frame, '3/2')],
          ASPECT.md[frame],
          tall && 'md:max-w-[26rem]',
        )}
      />
    </div>
  );
}

/**
 * A service page's section beside its picture: the section's words (its h2 among them) on one side, the picture
 * filling a 4:3 frame on the other, `side` its side on a desktop. On a phone the words come first.
 */
export function ProseSplit({
  html,
  picture,
  focus,
  side = 'left',
  pair,
  children,
}: {
  html: string;
  picture: Picture;
  focus?: Focus;
  side?: 'left' | 'right';
  /** Two captioned pictures (a before and an after), one above the other, in place of the one. */
  pair?: { picture: Picture; caption: string }[];
  children?: ReactNode;
}) {
  return (
    <div className="grid items-center gap-xl md:grid-cols-2 md:gap-2xl">
      <div className="max-w-measure-wide">
        <Prose html={html} />
        {children}
      </div>
      {pair ? (
        <div className={cn('grid gap-m', side === 'left' && 'md:order-first')}>
          {pair.map(({ picture: p, caption }) => (
            <figure key={p.src} className="m-0">
              <Image src={p.src} alt={p.alt} width={p.width} height={p.height} sizes="(min-width: 768px) 45vw, 100vw" className="aspect-4/3 w-full rounded-lg object-cover shadow-m" />
              <figcaption className="mt-2xs text-body-sm text-text-muted">{caption}</figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <Image
          src={picture.src}
          alt={picture.alt}
          width={picture.width}
          height={picture.height}
          sizes="(min-width: 768px) 45vw, 100vw"
          style={focusStyle(focus)}
          className={cn('aspect-4/3 w-full rounded-lg object-cover shadow-m', side === 'left' && 'md:order-first')}
        />
      )}
    </div>
  );
}

/**
 * A video beside its words: the heading, a lead, a quote from the video where there is one, a button. The video plays
 * only when tapped; `side` puts it left or right on a desktop. On a phone the words come first, then the video.
 */
export function VideoSplit({
  heading,
  paragraphs,
  quote,
  cite,
  button,
  video,
  side = 'right',
}: {
  heading: ReactNode;
  paragraphs: string[];
  quote?: string;
  cite?: string;
  button?: ButtonLink;
  video: { id: string; title: string; poster?: Picture; portrait?: boolean };
  side?: 'left' | 'right';
}) {
  const watch = `https://www.youtube.com/watch?v=${video.id}`;
  return (
    <div className="grid items-center gap-xl md:grid-cols-2 md:gap-2xl">
      <div className="max-w-measure-wide">
        {heading}
        <div className="grid gap-m text-lead text-text-secondary">
          {paragraphs.map((p) => (
            <p key={p} className="m-0">
              {p}
            </p>
          ))}
        </div>
        {quote && (
          <figure className="mt-l border-l-4 border-border-strong pl-m">
            <blockquote className="m-0 text-lead text-text-primary italic">“{quote}”</blockquote>
            {cite && <figcaption className="mt-2xs text-body text-text-muted">{cite}</figcaption>}
          </figure>
        )}
        {button && (
          <div className="mt-l">
            <ButtonRow buttons={[button]} />
          </div>
        )}
      </div>
      <div className={cn(side === 'left' && 'md:order-first')}>
        <VideoFacade {...video} />
        <p className="mt-xs mb-0 text-body-sm">
          <a href={watch} {...outside(watch)} className={TEXT_LINK}>
            Watch on YouTube
          </a>
        </p>
      </div>
    </div>
  );
}

/** A person ready to draw: their photo resolved, their bio rendered (Markdown, `helpers.md`). */
export interface PersonCard {
  name: string;
  role?: string;
  image?: Picture;
  focus?: Focus;
  line?: string;
  bio?: string;
}

/** Cards (`PeopleCards`) unless anyone has a bio; then each photo beside name, role and bio. */
export function People({
  people,
  shape,
  name = 'h3',
  narrow = false,
  side = 'left',
}: {
  people: PersonCard[];
  shape?: Shape;
  name?: 'h2' | 'h3';
  narrow?: boolean;
  /** One person's photo side on a desktop, beside their bio. */
  side?: 'left' | 'right';
}) {
  if (!people.some((person) => person.bio)) return <PeopleCards people={people} shape={shape} name={name} narrow={narrow} />;
  const Name = name;
  const one = people.length === 1 || narrow;
  return (
    <ul className={cn('m-0 grid list-none gap-2xl p-0', !one && 'lg:grid-cols-2 lg:gap-x-2xl')}>
      {people.map((person) => {
        const frame: Shape = shape ?? (person.image && isLandscape(person.image) ? 'own' : '4/5');
        return (
          <li
            key={person.name}
            className={cn(
              'grid items-start gap-m',
              person.image &&
                (people.length === 1 && !narrow
                  ? cn('md:gap-2xl', side === 'right' ? 'md:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]' : 'md:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]')
                  : 'sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-l'),
            )}
          >
            {person.image && (
              <Image
                src={person.image.src}
                alt={person.image.alt}
                width={person.image.width}
                height={person.image.height}
                sizes={people.length === 1 ? '(min-width: 768px) 30vw, 20rem' : '(min-width: 640px) 20vw, 16rem'}
                style={focusStyle(person.focus)}
                className={cn(
                  'w-full rounded-lg bg-surface-muted object-cover shadow-s',
                  ASPECT.base[frame],
                  frame === 'own' ? 'max-w-[32rem]' : 'max-w-[20rem]',
                  side === 'right' && people.length === 1 && !narrow && 'md:order-last md:justify-self-end',
                )}
              />
            )}
            <div className="min-w-0">
              <Name className="m-0 text-title-sm leading-tight font-heavy tracking-(--site-heading-tracking) text-text-primary">{person.name}</Name>
              {person.role && <p className="mt-2xs mb-0 text-label font-strong tracking-label-eyebrow text-text-action uppercase">{person.role}</p>}
              {person.line && <p className="mt-s mb-0 text-body text-text-secondary">{person.line}</p>}
              {person.bio && (
                <div className="mt-m">
                  <Prose html={person.bio} />
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** People cards' columns by count. One or two keep about the size of a card four across, then as many across as fit. */
const PEOPLE_COLUMNS: Record<number, string> = {
  1: 'grid-cols-2 sm:max-w-2xs sm:grid-cols-1',
  2: 'grid-cols-2 max-w-xl',
  3: 'grid-cols-2 sm:grid-cols-3',
  4: 'grid-cols-2 md:grid-cols-4',
  5: 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-5',
  6: 'grid-cols-2 sm:grid-cols-3',
  8: 'grid-cols-2 md:grid-cols-4',
};

/**
 * The columns follow the count, so no row has an empty place (`PEOPLE_COLUMNS`). A person with no photo is a tinted
 * card of words, as tall as the others in its row: never a stand-in face.
 */
export function PeopleCards({ people, shape = '4/5', name = 'h3', narrow = false }: { people: PersonCard[]; shape?: Shape; name?: 'h2' | 'h3'; narrow?: boolean }) {
  const Name = name;
  const count = people.length;
  const columns =
    narrow && count > 3
      ? count === 4
        ? 'grid-cols-2'
        : 'grid-cols-2 sm:grid-cols-3'
      : (PEOPLE_COLUMNS[count] ?? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4');
  return (
    <ul className={cn('m-0 grid list-none gap-s p-0 sm:gap-l', columns)}>
      {people.map((person) => (
        <li
          key={person.name}
          className={cn(
            'overflow-hidden rounded-lg border border-border-default',
            person.image ? 'bg-surface-page' : 'flex flex-col justify-end border-t-[3px] border-t-accent bg-surface-tint',
          )}
        >
          {person.image && (
            <Image
              src={person.image.src}
              alt={person.image.alt}
              width={person.image.width}
              height={person.image.height}
              sizes={narrow ? '(min-width: 640px) 14rem, 45vw' : '(min-width: 1024px) 18rem, (min-width: 640px) 30vw, 45vw'}
              style={focusStyle(person.focus)}
              className={cn('block w-full bg-surface-muted object-cover', ASPECT.base[shape])}
            />
          )}
          <div className="grid gap-3xs p-s sm:p-m">
            <Name className="m-0 text-lead leading-snug font-heavy tracking-(--site-heading-tracking) text-text-primary">{person.name}</Name>
            {person.role && <p className="m-0 text-body-sm font-strong text-text-action">{person.role}</p>}
            {person.line && <p className="mt-2xs mb-0 text-body-sm text-text-muted">{person.line}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A small logo ready to draw: its file's true size, its alt, and the issuer's page it may link. */
export interface Badge extends Picture {
  href?: string;
}

/**
 * Each drawn at its own size, never larger, at most 80px tall (48px `small`; `tight`: on a slimmer plate, 32px on a
 * phone and 64px from lg), on a light plate so it shows on any band.
 * `end`: the row lines up on the right; `center`: the label and the row are centred. The list is marked `data-badges`: npm run check:photos counts no logo in it.
 */
export function BadgeRow({
  badges,
  label,
  onDark = false,
  small = false,
  tight = false,
  end = false,
  center = false,
  className,
}: {
  badges: Badge[];
  label?: string;
  onDark?: boolean;
  small?: boolean;
  tight?: boolean;
  end?: boolean;
  center?: boolean;
  className?: string;
}) {
  if (!badges.length) return null;
  return (
    <div className={cn('grid gap-s', center && 'text-center', className)}>
      {label && <p className={cn('m-0 text-label font-strong tracking-label uppercase', onDark ? 'text-text-on-dark-muted' : 'text-text-muted')}>{label}</p>}
      <ul data-badges="" className={cn('m-0 flex list-none flex-wrap items-center p-0', small || tight ? 'gap-xs' : 'gap-s', end && 'justify-end', center && 'justify-center')}>
        {badges.map((badge) => {
          const logo = (
            <Image
              src={badge.src}
              alt={badge.alt}
              width={badge.width}
              height={badge.height}
              sizes={drawnWidth(badge, tight ? 64 : small ? 48 : 80)}
              loading="lazy"
              className={cn('block h-auto w-auto max-w-full', tight ? 'max-h-8 lg:max-h-16' : small ? 'max-h-12' : 'max-h-20')}
            />
          );
          // At least 24px whether or not the logo has loaded yet (a lazy one far down the page draws nothing until then): WCAG 2.2's target size.
          const plate = cn('flex min-h-6 min-w-6 items-center rounded-md bg-surface-page', tight ? 'p-3xs' : small ? 'p-2xs' : 'p-xs', !onDark && 'border border-border-default');
          return (
            <li key={badge.src} className="max-w-full">
              {badge.href ? (
                <a href={badge.href} target="_blank" rel="nofollow noopener" className={cn(plate, 'transition-shadow duration-200 hover:shadow-s', focusRingClassName)}>
                  {logo}
                </a>
              ) : (
                <span className={plate}>{logo}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A place the business serves, with the page of the site about it where there is one (as served). */
export interface AreaPlace {
  name: string;
  href?: string;
}

/** On a phone a linked list's rows are a tap high and touch, so a finger on one suburb doesn't catch the next. */
const TAP_ROW = 'flex min-h-[var(--tap-min)] items-center lg:min-h-0 lg:items-start';

function PlaceList({ places, columns }: { places: AreaPlace[]; columns: string }) {
  const linked = places.some((place) => place.href);
  return (
    <ul className={cn('m-0 grid list-none gap-x-l p-0', linked ? 'lg:gap-y-xs' : 'gap-y-xs', columns)}>
      {places.map((place) => {
        const pin = <Icon.pin className={cn('size-4 shrink-0 text-text-action', linked ? 'lg:mt-3xs' : 'mt-3xs')} aria-hidden="true" />;
        return (
          <li key={place.name} className={cn('flex items-start gap-xs text-body text-text-secondary', linked && TAP_ROW)}>
            {place.href ? (
              <Link href={place.href} className={cn('gap-xs font-strong text-text-action underline-offset-4 hover:underline', TAP_ROW)}>
                {pin}
                {place.name}
              </Link>
            ) : (
              <>
                {pin}
                <span>{place.name}</span>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ServiceArea({
  places,
  groups,
  map,
  note,
  group = 'h3',
  narrow = false,
}: {
  places?: AreaPlace[];
  groups?: { title: string; places: AreaPlace[] }[];
  map?: { embed: string; title: string };
  note?: string;
  group?: 'h2' | 'h3';
  narrow?: boolean;
}) {
  const Group = group;
  const beside = map && !narrow;
  const columns = beside || narrow ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4';
  return (
    <div className={cn('grid items-start gap-xl', beside && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-2xl')}>
      <div className="grid gap-l">
        {places && <PlaceList places={places} columns={columns} />}
        {groups?.map((g) => (
          <div key={g.title}>
            <Group className="mt-0 mb-s text-lead leading-snug font-heavy text-text-primary">{g.title}</Group>
            <PlaceList places={g.places} columns={columns} />
          </div>
        ))}
        {note && <p className="m-0 text-body-sm text-text-muted">{note}</p>}
      </div>
      {map && (
        <iframe src={map.embed} title={map.title} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="block aspect-[4/3] w-full rounded-lg border-0 shadow-m" />
      )}
    </div>
  );
}

export interface LocationCard {
  name: string;
  address: string;
  note?: string;
  phone?: { number: string; href: string };
  hours: { days: string; label: string }[];
  mapLink?: string;
}

export function LocationList({ locations }: { locations: LocationCard[] }) {
  return (
    <ul className="m-0 grid list-none gap-l p-0">
      {locations.map((place) => (
        <li key={place.name} className="grid gap-xs border-t border-border-strong pt-l text-body first:border-t-0 first:pt-0">
          <h3 className="m-0 text-lead leading-snug font-heavy text-text-primary">{place.name}</h3>
          <p className="m-0 text-text-secondary">
            {place.address}
            {place.note && <span className="block text-body-sm text-text-muted">{place.note}</span>}
          </p>
          {place.phone && (
            <p className="m-0">
              <a href={place.phone.href} className="font-strong whitespace-nowrap text-text-action underline-offset-4 hover:underline">
                {place.phone.number}
              </a>
            </p>
          )}
          {place.hours.length > 0 && (
            <ul className="m-0 list-none p-0 text-text-secondary">
              {place.hours.map((h) => (
                <li key={h.days}>
                  {h.days}: <span className="font-strong text-text-primary">{h.label}</span>
                </li>
              ))}
            </ul>
          )}
          {place.mapLink && (
            <p className="m-0">
              <MoreLink href={place.mapLink} label="Directions" />
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
