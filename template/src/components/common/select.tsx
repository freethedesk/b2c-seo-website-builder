import type { ComponentProps } from 'react';

import { fieldClassName } from '@/components/common/input';
import { cn } from '@/lib/utils';

/** The browser's own select, in the field box: on a phone it opens the system's picker, and it needs no script. */
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(fieldClassName, 'cursor-pointer', className)} {...props} />;
}
