import type { ComponentProps } from 'react';

import { focusFieldClassName } from '@/lib/controlState';
import { cn } from '@/lib/utils';

/**
 * The box every typed field shares (input, textarea, select): a tap's height, the page's surface, the strong border.
 * A field the form marks `aria-invalid` takes the danger colour for its border.
 */
export const fieldClassName = cn(
  'block min-h-[var(--tap-min)] w-full rounded-md border border-border-strong bg-surface-page px-m py-s text-body text-text-primary',
  focusFieldClassName,
  'aria-invalid:border-fill-danger',
);

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(fieldClassName, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(fieldClassName, 'resize-y', className)} {...props} />;
}
