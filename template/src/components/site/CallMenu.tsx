import { DropdownDismiss } from '@/components/site/DropdownDismiss';
import { Glyph } from '@/components/site/Glyph';
import type { PhoneLine } from '@/lib/business';
import { focusRingClassName } from '@/lib/controlState';
import { cn } from '@/lib/utils';

/**
 * Call, for a business whose header shows two or more numbers, on a phone: a Call button with a small arrow that opens
 * a list of the numbers, each with its label ("Office", "Mobile", a person's name), one tap each. In the header it
 * opens down from the nav bar; in the bottom bar (`place="bar"`) it opens up, and `button` is the bar's own class.
 * A native `<details>`: it opens with a tap, Enter or Space, and works before the page's script has loaded; Escape, a
 * tap outside or a chosen number closes it (DropdownDismiss). `data-call-menu` marks it for the look check.
 */
export function CallMenu({ lines, place, button }: { lines: PhoneLine[]; place: 'header' | 'bar'; button?: string }) {
  const header = place === 'header';
  return (
    <details data-call-menu="" className={cn('group/call relative', !header && 'w-full')}>
      <summary
        className={cn(
          'cursor-pointer list-none [&::-webkit-details-marker]:hidden',
          header
            ? cn(
                'inline-flex min-h-[var(--tap-min)] shrink-0 items-center gap-2xs rounded-pill bg-action-primary px-s text-body font-strong text-text-on-brand shadow-s',
                focusRingClassName,
              )
            : cn(button, 'w-full'),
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
        className={cn(
          'absolute z-50 m-0 grid w-max max-w-[calc(100vw-2*var(--gutter))] min-w-56 list-none gap-4xs rounded-md border border-border-default bg-surface-page p-2xs shadow-l',
          header ? 'top-full right-0 mt-xs' : 'bottom-full left-0 mb-xs',
        )}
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
