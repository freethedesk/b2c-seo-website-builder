import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { focusRingClassName } from '@/lib/controlState';
import { cn } from '@/lib/utils';

/**
 * The library's button family, a closed set: a site changes how they look through its theme's tokens, never by adding
 * another. `primary` and `secondary` are for light surfaces, `onDarkPrimary` and `onDark` for a dark band. A link that
 * looks like a button takes `buttonVariants({ variant })` as its class; a `<button>` is `Button`.
 */
export const buttonVariants = cva(
  `inline-flex min-h-[var(--tap-min)] items-center justify-center gap-xs rounded-pill px-l text-body font-strong whitespace-nowrap transition-[background,color,transform] duration-200 hover:-translate-y-px ${focusRingClassName}`,
  {
    variants: {
      variant: {
        primary: 'bg-action-primary text-text-on-brand shadow-s hover:brightness-105',
        secondary: 'border-2 border-text-action text-text-action hover:bg-text-action hover:text-text-on-dark',
        onDarkPrimary: 'bg-(--site-cta-on-dark) text-(--site-text-on-cta-on-dark) shadow-s hover:brightness-105',
        onDark: 'border-2 border-border-on-dark-strong text-text-on-dark hover:bg-surface-page hover:text-text-primary',
      },
    },
    defaultVariants: { variant: 'primary' },
  },
);

export type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>['variant']>;

/** `type` is `button` unless given: a submit says so. Disabled while sending, the pointer waits. */
export function Button({ className, variant = 'primary', type = 'button', ...props }: ComponentProps<'button'> & { variant?: ButtonVariant }) {
  return <button type={type} data-variant={variant} className={cn(buttonVariants({ variant }), className)} {...props} />;
}
