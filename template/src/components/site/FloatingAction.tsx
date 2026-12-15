'use client';

import { useEffect, useRef } from 'react';

import { Glyph } from '@/components/site/Glyph';
import type { GlyphName } from '@/components/site/icons';
import { focusRingClassName } from '@/lib/controlState';

/** What hides the button while any of it is on screen: the hero, the enquiry band, the contact block. */
export const FLOATING_HIDES = '[data-area="hero"], [data-area="enquiry"], [data-area="contact"]';

/**
 * The page's main action, one button in the bottom-right corner of a phone, below `lg`: the site's main button
 * (`mainAction`), or the page's own action. It hides while the hero, the enquiry form or the contact block is on
 * screen, where the same button is already in view; a page with none of them shows it once the script runs.
 * `SiteLayout` keeps room under the footer so the footer's last line scrolls clear of it. A site with a chat draws
 * none: its chat button (`ChatButton`) is the floating button, in the same place, with the same look and hiding.
 */
export function FloatingAction({ href, label, external, icon }: { href: string; label: string; external?: boolean; icon?: GlyphName }) {
  const button = useRef<HTMLAnchorElement>(null);

  useEffect(() => (button.current ? hideOver(button.current) : undefined), []);

  return (
    // Hidden until the observer has looked, so it never flashes over the hero as the page loads. Invisible, not just
    // faded: a keyboard skips it and a tap goes to the page under it.
    <a
      ref={button}
      href={href}
      data-area="floating-action"
      data-hidden=""
      {...(external ? { target: '_blank', rel: 'nofollow noopener' } : {})}
      className={floatingClassName}
    >
      {icon && <Glyph name={icon} className="size-4 shrink-0" />}
      {label}
    </a>
  );
}

/**
 * Sets `data-hidden` on the button while any `FLOATING_HIDES` area is on screen, and clears it when none is; with none on
 * the page, or no IntersectionObserver, clears it at once. On the element itself, no re-render. Returns the cleanup.
 */
export function hideOver(el: HTMLElement): (() => void) | undefined {
  const hide = (hidden: boolean) => el.toggleAttribute('data-hidden', hidden);
  const areas = [...document.querySelectorAll(FLOATING_HIDES)];
  if (!areas.length || typeof IntersectionObserver === 'undefined') {
    hide(false);
    return undefined;
  }
  const inView = new Set<Element>();
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) inView.add(entry.target);
      else inView.delete(entry.target);
    }
    hide(inView.size > 0);
  });
  for (const area of areas) observer.observe(area);
  return () => observer.disconnect();
}

/**
 * The primary button's look, written out rather than `buttonVariants`: its hover lift would fight the hiding slide, and
 * its `whitespace-nowrap` would push a long label off a narrow screen. Hidden by `data-hidden` below `lg` only, and
 * never while it holds something open (`aria-expanded`): the chat's button wears it too, on every screen.
 */
export const floatingLook = `inline-flex min-h-[var(--tap-min)] max-w-[calc(100vw-2*var(--spacing-m))] items-center
  justify-center gap-xs rounded-pill bg-action-primary px-l py-xs text-center text-body font-strong text-text-on-brand
  shadow-l transition-[opacity,transform,visibility] duration-200 hover:brightness-105
  max-lg:data-hidden:not-aria-expanded:invisible max-lg:data-hidden:not-aria-expanded:translate-y-s
  max-lg:data-hidden:not-aria-expanded:opacity-0 motion-reduce:transition-none ${focusRingClassName}`;

const floatingClassName = `fixed right-m bottom-m z-40 lg:hidden ${floatingLook}`;
