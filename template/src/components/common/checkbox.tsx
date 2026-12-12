import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/** The browser's own box, tinted with the brand: a checkbox, or with `type="radio"` one choice of several. */
export function Checkbox({ className, type = 'checkbox', ...props }: ComponentProps<'input'>) {
  return <input type={type} className={cn('size-5 shrink-0 cursor-pointer accent-action-primary', className)} {...props} />;
}
