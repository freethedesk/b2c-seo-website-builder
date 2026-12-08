import { focusRingClassName } from '@/lib/controlState';

/**
 * The library's button family, a closed set: `primary` fills with --action-primary (the one interactive
 * colour, with --text-on-brand on it) and `secondary` outlines in the text-action colour, on light surfaces; on a
 * dark band, `onDarkPrimary` fills with --site-cta-on-dark and `onDark` outlines. A site changes how they look through its theme's tokens, never by adding another.
 */
const BASE = `inline-flex min-h-[var(--tap-min)] items-center justify-center gap-xs rounded-pill px-l text-body font-strong whitespace-nowrap transition-[background,color,transform] duration-200 hover:-translate-y-px ${focusRingClassName}`;

export const BUTTON = {
  primary: `${BASE} bg-action-primary text-text-on-brand shadow-s hover:brightness-105`,
  secondary: `${BASE} border-2 border-text-action text-text-action hover:bg-text-action hover:text-text-on-dark`,
  onDarkPrimary: `${BASE} bg-(--site-cta-on-dark) text-(--site-text-on-cta-on-dark) shadow-s hover:brightness-105`,
  onDark: `${BASE} border-2 border-border-on-dark-strong text-text-on-dark hover:bg-surface-page hover:text-text-primary`,
} as const;

export type ButtonKind = keyof typeof BUTTON;
