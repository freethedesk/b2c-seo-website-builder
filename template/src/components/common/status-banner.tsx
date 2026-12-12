import type { HTMLAttributes, ReactNode, Ref } from 'react';

import { cn } from '@/lib/utils';

export type StatusTone = 'danger' | 'warning' | 'success' | 'info';

const TONE: Record<StatusTone, string> = {
  danger: 'border-border-danger bg-surface-danger text-text-danger',
  warning: 'border-border-warning bg-surface-warning text-text-warning',
  success: 'border-border-success bg-surface-success text-text-success',
  info: 'border-border-info bg-surface-info text-text-info',
};

interface StatusBannerProps extends Omit<HTMLAttributes<HTMLDivElement>, 'role'> {
  tone: StatusTone;
  children: ReactNode;
  /** `alert` interrupts a screen reader; `status` waits its turn. */
  role?: 'alert' | 'status';
  ref?: Ref<HTMLDivElement>;
}

/**
 * The tinted box for something that went wrong, needs attention, or worked. `tone` has no default, so a forgotten prop
 * can't announce good news; no outer margin, the caller owns that rhythm.
 */
export function StatusBanner({ tone, children, role, className, ref, ...rest }: StatusBannerProps) {
  return (
    <div ref={ref} role={role} className={cn('rounded-md border p-m text-body', TONE[tone], className)} {...rest}>
      {children}
    </div>
  );
}
