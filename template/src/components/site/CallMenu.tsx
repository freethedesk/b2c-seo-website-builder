import { DropdownDismiss } from '@/components/site/DropdownDismiss';
import { Glyph } from '@/components/site/Glyph';
import type { PhoneLine } from '@/lib/business';
import { focusRingClassName } from '@/lib/controlState';
import { cn } from '@/lib/utils';

/**
 * Call in a phone's nav bar, for two or more header numbers: a native `<details>` list, so it opens before the script
 * loads; DropdownDismiss closes it. `data-call-menu` marks it for the look check.
 */
export function CallMenu({ lines }: { lines: PhoneLine[] }) {
  return (
    <details data-call-menu="" className="group/call relative">
      <summary
        className={cn(
          'inline-flex min-h-[var(--tap-min)] shrink-0 cursor-pointer list-none items-center gap-2xs rounded-pill bg-action-primary px-s text-body font-strong text-text-on-brand shadow-s [&::-webkit-details-marker]:hidden',
          focusRingClassName,
        )}
      >
        <Glyph name="phone" className="size-4 shrink-0" />
        Call
        <span
          aria-hidden="true"
          className="h-0 w-0 flex-none border-x-[5px] border-t-[6px] border-x-transparent border-t-current transition-transform duration-200 group-open/call:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <ul
        aria-label="Numbers to call"
        className="absolute top-full right-0 z-50 m-0 mt-xs grid w-max max-w-[calc(100vw-2*var(--gutter))] min-w-56 list-none gap-4xs rounded-md border border-border-default bg-surface-page p-2xs shadow-l"
      >
        {lines.map((line) => (
          <li key={line.href}>
            <a
              href={line.href}
              className={cn('flex min-h-[var(--tap-min)] items-center justify-between gap-l rounded-sm px-s text-body hover:bg-surface-tint', focusRingClassName)}
            >
              <span className="font-strong text-text-primary">{line.label}</span>
              <span className="font-strong whitespace-nowrap text-text-action">{line.number}</span>
            </a>
          </li>
        ))}
      </ul>
      <DropdownDismiss />
    </details>
  );
}
