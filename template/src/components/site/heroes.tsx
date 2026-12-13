import Image from 'next/image';
import Link from '@/components/common/Link';
import type { ReactNode } from 'react';

import { Breadcrumbs, type BreadcrumbItem } from '@/components/layout/Breadcrumbs';
import { BadgeRow, type Badge } from '@/components/site/blocks';
import { Kicker } from '@/components/site/Kicker';
import { ButtonRow, type ButtonLink } from '@/components/site/sections';
import { heroTitleSize } from '@/lib/hero-title';
import { ASPECT, focusStyle, isLandscape, phoneShape, type Focus, type Shape } from '@/lib/photo-shape';
import type { Picture } from '@/lib/site-helpers';
import { cn } from '@/lib/utils';

/** A small photo (both sides under 640px) is drawn whole at its own size, never stretched. */

function isSmall(image: Picture): boolean {
  return Math.max(image.width, image.height) < 640;
}

/**
 * The home hero's photo is drawn twice, full width above the words on a phone and in its column from lg. Both copies
 * share one `sizes`, so at any width both pick the same file and it is fetched once, early (the page's largest paint).
 */
const HOME_HERO_SIZES = '(min-width: 1024px) 55vw, 100vw';

/** The home hero's credential: one of the business's badges and its own words for it, read as the badge's alt text. */
export interface HeroBadge {
  badge: Badge;
  caption: string;
}

/** The side the badge card keeps to: away from the photo's focus, so it never sits on the subject. */
function cardSide(focus: Focus): 'left' | 'right' {
  const x = focus === 'left' ? 0 : focus === 'right' ? 100 : focus.includes('%') ? parseFloat(focus) : 50;
  return x < 50 ? 'right' : 'left';
}

/** A small white card with the badge alone, its caption the badge's alt text; smaller on a phone, where it sits on the photo. */
function CredentialCard({ credential, className }: { credential: HeroBadge; className?: string }) {
  return (
    <div className={cn('w-fit rounded-lg border border-border-default bg-surface-page p-2xs shadow-m lg:p-s', className)}>
      <BadgeRow badges={[{ ...credential.badge, alt: credential.caption }]} tight />
    </div>
  );
}

/**
 * On a phone, a 2:1 strip of the photo, then the kicker, h1, buttons and lead, so the first screen says what the
 * business does, where, and how to call. `visual` takes the photo's place with a component of the site's own.
 * `credential`: a card with one badge, over the photo's bottom edge on a desktop and on the strip's
 * bottom corner on a phone, on the side away from `focus`; under the `visual` where there is one.
 */
export function HomeHero({
  crumbs,
  eyebrow,
  title,
  lead,
  buttons,
  image,
  visual,
  note,
  textLink,
  credential,
  aspect = '4/3',
  focus = 'lower',
}: {
  /** A service page's trail, above the hero. */
  crumbs?: BreadcrumbItem[];
  eyebrow?: string;
  title: string;
  lead: string;
  buttons: ButtonLink[];
  image?: Picture;
  visual?: ReactNode;
  note?: { text: string; href?: string; stars?: boolean };
  textLink?: { href: string; label: string };
  /** The business's best badge (a licence, a membership, an award) and its own words for it. */
  credential?: HeroBadge;
  aspect?: Shape;
  /** Which part of the photo the phone's strip and the frame keep. Default: a little below the middle. */
  focus?: Focus;
}) {
  const small = !!image && isSmall(image);
  const side = cardSide(focus);
  return (
    <>
      {crumbs && <Breadcrumbs items={crumbs} />}
      <section data-area="hero" className={cn('hero-bg bg-surface-muted', visual && 'overflow-hidden')}>
        {image && !visual && !small && (
          <div className="relative lg:hidden">
            <Image
              src={image.src}
              alt={image.alt}
              width={image.width}
              height={image.height}
              priority
              fetchPriority="high"
              sizes={HOME_HERO_SIZES}
              style={focusStyle(focus)}
              className="aspect-[2/1] w-full object-cover sm:aspect-[5/2]"
            />
            {credential && <CredentialCard credential={credential} className={cn('absolute bottom-xs', side === 'left' ? 'left-xs' : 'right-xs')} />}
          </div>
        )}
        <div
          className={cn(
            'site-shell grid items-center gap-2xl pt-l pb-section lg:pt-section-half lg:pb-section-half',
            visual ? 'lg:grid-cols-[minmax(0,1.36fr)_minmax(0,0.87fr)]' : image && 'lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]',
          )}
        >
          <div className="flex flex-col">
            {eyebrow && (
              <div className="mb-s lg:mb-m">
                <Kicker>{eyebrow}</Kicker>
              </div>
            )}
            <h1
              style={{ fontSize: heroTitleSize(title) }}
              className="m-0 text-(length:--site-hero-size) leading-[1.1] font-heavy tracking-(--site-heading-tracking) text-text-primary"
            >
              {title}
            </h1>
            <div aria-hidden="true" className="mt-l hidden h-[3px] w-16 bg-accent lg:block" />
            <p className="order-last mt-l mb-0 text-lead text-text-muted lg:order-none lg:mb-l">{lead}</p>
            <div className="mt-m lg:mt-0">
              <ButtonRow buttons={buttons} />
            </div>
            {note && (
              <p className="mt-m mb-0 text-body font-strong text-text-secondary">
                {note.href ? (
                  <a
                    href={note.href}
                    target="_blank"
                    rel="nofollow noopener noreferrer"
                    className="inline-flex min-h-[var(--tap-min)] items-center gap-xs text-text-action underline-offset-4 hover:underline"
                  >
                    {/* One star beside the figure: five full stars would overstate any rating under 5. */}
                    {note.stars && (
                      <span aria-hidden="true" className="text-accent">
                        &#9733;
                      </span>
                    )}
                    {note.text}&nbsp;<span aria-hidden="true">&#8599;</span>
                  </a>
                ) : (
                  note.text
                )}
              </p>
            )}
            {textLink && (
              <p className="mt-m mb-0">
                <Link href={textLink.href} className="text-body font-strong text-text-action underline underline-offset-4 hover:no-underline">
                  {textLink.label}&nbsp;<span aria-hidden="true">&rarr;</span>
                </Link>
              </p>
            )}
          </div>
          {(visual || image) && (
            <div className={cn('min-w-0', visual ? undefined : small ? 'justify-self-center lg:justify-self-end' : 'hidden lg:block')}>
              {visual}
              {visual && credential && <CredentialCard credential={credential} className="mt-l" />}
              {image && !visual && (
                <div className="relative">
                  <div aria-hidden="true" className="absolute -top-m -right-m h-2/5 w-2/5 rounded-lg bg-accent" />
                  {small ? (
                    <Image
                      src={image.src}
                      alt={image.alt}
                      width={image.width}
                      height={image.height}
                      priority
                      fetchPriority="high"
                      sizes={`${image.width}px`}
                      className="relative h-auto w-auto max-w-full rounded-lg"
                    />
                  ) : (
                    <Image
                      src={image.src}
                      alt={image.alt}
                      width={image.width}
                      height={image.height}
                      loading="eager"
                      fetchPriority="high"
                      sizes={HOME_HERO_SIZES}
                      style={focusStyle(focus)}
                      className={cn('relative w-full rounded-lg object-cover', ASPECT.base[aspect])}
                    />
                  )}
                  {credential && (
                    <CredentialCard
                      credential={credential}
                      className={cn('absolute bottom-0 z-10 translate-y-1/2', side === 'left' ? (small ? 'left-s' : '-left-xl') : small ? 'right-s' : '-right-m')}
                    />
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </>
  );
}

/**
 * The photo follows the buttons, so h1 and Call come first. A page with no photo of its own is words across the width,
 * never a borrowed photo.
 */
export function InnerHero({
  crumbs,
  eyebrow,
  title,
  lead,
  buttons,
  image,
  shape,
  focus,
  children,
}: {
  crumbs: BreadcrumbItem[];
  eyebrow?: string;
  title: string;
  lead?: string;
  buttons?: ButtonLink[];
  image?: Picture;
  shape?: Shape;
  focus?: Focus;
  children?: ReactNode;
}) {
  const thumb = image && isSmall(image);
  const frame: Shape = shape ?? (image && isLandscape(image) ? 'own' : '1/1');
  return (
    <>
      <Breadcrumbs items={crumbs} />
      {/* eslint-disable-next-line no-restricted-syntax -- the 4px is the accent border's own, so the room below matches the room above */}
      <section data-area="hero" className="border-b-4 border-b-accent bg-surface-muted pt-section-half pb-[calc(var(--spacing-section-half)-4px)]">
        <div className={cn('site-shell grid items-center gap-xl', image && 'lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-2xl')}>
          <div>
            {eyebrow && (
              <div className="mb-s">
                <Kicker>{eyebrow}</Kicker>
              </div>
            )}
            <h1 className="m-0 max-w-[26ch] text-(length:--site-title-size) leading-tight font-heavy tracking-(--site-heading-tracking) text-text-primary">{title}</h1>
            {lead && <p className="mt-m mb-0 max-w-measure-wide text-lead text-text-muted">{lead}</p>}
            {buttons && buttons.length > 0 && (
              <div className="mt-l">
                <ButtonRow buttons={buttons} />
              </div>
            )}
            {children}
          </div>
          {image &&
            (thumb ? (
              <Image
                src={image.src}
                alt={image.alt}
                width={image.width}
                height={image.height}
                priority
                fetchPriority="high"
                sizes={`${image.width}px`}
                className="h-auto w-auto max-w-full rounded-lg lg:justify-self-center"
              />
            ) : (
              <Image
                src={image.src}
                alt={image.alt}
                width={image.width}
                height={image.height}
                priority
                fetchPriority="high"
                sizes="(min-width: 1024px) 36vw, 100vw"
                style={focusStyle(focus)}
                className={cn('w-full rounded-lg object-cover', ASPECT.base[phoneShape(frame, '16/9')], ASPECT.lg[frame])}
              />
            ))}
        </div>
      </section>
    </>
  );
}
