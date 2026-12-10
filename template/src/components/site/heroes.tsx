import Image from 'next/image';
import Link from '@/components/common/Link';
import type { ReactNode } from 'react';

import { Breadcrumbs, type BreadcrumbItem } from '@/components/layout/Breadcrumbs';
import { Kicker } from '@/components/site/Kicker';
import { ButtonRow, type ButtonLink } from '@/components/site/sections';
import { ASPECT, focusStyle, isLandscape, phoneShape, type Focus, type Shape } from '@/lib/photo-shape';
import type { Picture } from '@/lib/site-helpers';
import { cn } from '@/lib/utils';

/** A small photo (both sides under 640px) is drawn whole at its own size, never stretched. */

function isSmall(image: Picture): boolean {
  return Math.max(image.width, image.height) < 640;
}

/**
 * On a phone, a 2:1 strip of the photo, then the kicker, h1, buttons and lead, so the first screen says what the
 * business does, where, and how to call. `visual` takes the photo's place with a component of the site's own.
 */
export function HomeHero({
  eyebrow,
  title,
  lead,
  buttons,
  image,
  visual,
  note,
  textLink,
  aspect = '4/3',
  focus = 'lower',
}: {
  eyebrow: string;
  title: string;
  lead: string;
  buttons: ButtonLink[];
  image?: Picture;
  visual?: ReactNode;
  note?: { text: string; href?: string; stars?: boolean };
  textLink?: { href: string; label: string };
  aspect?: Shape;
  /** Which part of the photo the phone's strip and the frame keep. Default: a little below the middle. */
  focus?: Focus;
}) {
  const small = !!image && isSmall(image);
  return (
    <section data-area="hero" className={cn('hero-bg bg-surface-muted', visual && 'overflow-hidden')}>
      {image && !visual && !small && (
        <Image
          src={image.src}
          alt={image.alt}
          width={image.width}
          height={image.height}
          priority
          sizes="100vw"
          style={focusStyle(focus)}
          className="aspect-[2/1] w-full object-cover sm:aspect-[5/2] lg:hidden"
        />
      )}
      <div
        className={cn(
          'site-shell grid items-center gap-2xl pt-l pb-section lg:pt-section-half lg:pb-section-tall',
          visual ? 'lg:grid-cols-[minmax(0,1.36fr)_minmax(0,0.87fr)]' : 'lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]',
        )}
      >
        <div className="flex flex-col">
          <div className="mb-s lg:mb-m">
            <Kicker>{eyebrow}</Kicker>
          </div>
          <h1 className="m-0 text-(length:--site-hero-size) leading-[1.1] font-heavy tracking-(--site-heading-tracking) text-text-primary">{title}</h1>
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
        {visual && <div className="min-w-0">{visual}</div>}
        {image && !visual && (
        <div className={cn('relative', small ? 'justify-self-center lg:justify-self-end' : 'hidden lg:block')}>
          <div aria-hidden="true" className="absolute -top-m -right-m h-2/5 w-2/5 rounded-lg bg-accent" />
          {small ? (
            <Image
              src={image.src}
              alt={image.alt}
              width={image.width}
              height={image.height}
              priority
              sizes={`${image.width}px`}
              className="relative h-auto w-auto max-w-full rounded-lg shadow-l"
            />
          ) : (
            <Image
              src={image.src}
              alt={image.alt}
              width={image.width}
              height={image.height}
              sizes="55vw"
              style={focusStyle(focus)}
              className={cn('relative w-full rounded-lg object-cover shadow-l', ASPECT.base[aspect])}
            />
          )}
        </div>
        )}
      </div>
    </section>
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
      <section data-area="hero" className="border-b-4 border-b-accent bg-surface-muted pt-section-half pb-section-half">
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
                sizes={`${image.width}px`}
                className="h-auto w-auto max-w-full rounded-lg shadow-m lg:justify-self-center"
              />
            ) : (
              <Image
                src={image.src}
                alt={image.alt}
                width={image.width}
                height={image.height}
                priority
                sizes="(min-width: 1024px) 36vw, 100vw"
                style={focusStyle(focus)}
                className={cn('w-full rounded-lg object-cover shadow-m', ASPECT.base[phoneShape(frame, '16/9')], ASPECT.lg[frame])}
              />
            ))}
        </div>
      </section>
    </>
  );
}
