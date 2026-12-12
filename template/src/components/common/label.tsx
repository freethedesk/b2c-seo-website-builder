import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/** A field's name above it. `required` adds the asterisk the form's "* Required" line explains. */
export function Label({ className, required, children, ...props }: ComponentProps<'label'> & { required?: boolean }) {
  return (
    <label className={cn('text-body-sm font-strong text-text-primary', className)} {...props}>
      {children}
      {required && <RequiredMark />}
    </label>
  );
}

/** Hidden from screen readers: the field itself says it is required. */
export function RequiredMark() {
  return (
    <span aria-hidden="true" className="text-text-danger">
      {' *'}
    </span>
  );
}
