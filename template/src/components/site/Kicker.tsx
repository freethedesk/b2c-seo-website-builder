import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * The small uppercase label over a section heading, with a marker in the brand's accent before it. The marker's size
 * and corner are theme settings (`--site-marker-size`, `--site-marker-radius`), so a brand whose logo carries a
 * square gets a square. The shell's Eyebrow has no such marker; the library uses this one.
 */
export function Kicker({ children, onDark = false }: { children: ReactNode; onDark?: boolean }) {
  return (
    <p
      className={cn(
        'm-0 flex items-center gap-xs text-label font-strong tracking-label-eyebrow uppercase',
        onDark ? 'text-text-on-dark-muted' : 'text-[var(--eyebrow-accent,var(--text-action))]',
      )}
    >
      <span
        aria-hidden="true"
        className="inline-block size-(--site-marker-size) shrink-0 rounded-(--site-marker-radius) bg-accent"
      />
      {children}
    </p>
  );
}
