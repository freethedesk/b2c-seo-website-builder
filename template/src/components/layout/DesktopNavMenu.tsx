'use client';

import Link from '@/components/common/Link';

import { NAV_LINK, type NavLinkStyle, type NavMenuItem } from '@/components/layout/navigation';
import { useDisclosure } from '@/hooks/useDisclosure';
import { outside } from '@/lib/outside';
import { cn } from '@/lib/utils';

/**
 * Opens on hover, keyboard focus and a touch toggle. The toggle is why this is a Client Component: iPadOS gets the
 * desktop layout but never fires `hover` or `:focus-visible` from a tap. Not `role="menu"`, which promises arrow keys;
 * `:focus-visible`, not `:focus-within`, which stayed open after client-side navigation.
 */
export default function DesktopNavMenu({
  label,
  items,
  linkStyle = 'label',
}: {
  label: string;
  items: readonly NavMenuItem[];
  linkStyle?: NavLinkStyle;
}) {
  const { open, toggle, ref } = useDisclosure<HTMLDivElement>();

  return (
    // The full height of its line (self-stretch, not h-full): the header's height, or the bottom line's when the menu wraps.
    <div ref={ref} data-open={open} className="group relative flex items-center self-stretch">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={toggle}
        className={cn(
          NAV_LINK[linkStyle],
          'flex items-center gap-2xs bg-transparent',
          linkStyle === 'label' &&
            'px-s py-2xs group-hover:bg-surface-tint group-hover:text-text-secondary group-has-[:focus-visible]:bg-surface-tint group-has-[:focus-visible]:text-text-secondary group-data-[open=true]:bg-surface-tint group-data-[open=true]:text-text-secondary',
        )}
      >
        {label}
        <span
          aria-hidden="true"
          className="h-0 w-0 flex-none border-x-[5px] border-t-[6px] border-x-transparent border-t-action-primary transition-transform duration-200 group-hover:rotate-180 group-has-[:focus-visible]:rotate-180 group-data-[open=true]:rotate-180 motion-reduce:transition-none"
        />
      </button>
      {/* Always in the DOM, `invisible` not `hidden`, so keyboard focus can reach the links. */}
      <ul className="invisible absolute top-full left-0 z-50 m-0 min-w-52 list-none overflow-hidden border border-border-default bg-surface-page py-2xs pl-0 opacity-0 shadow-xl transition-opacity group-hover:visible group-hover:opacity-100 group-has-[:focus-visible]:visible group-has-[:focus-visible]:opacity-100 group-data-[open=true]:visible group-data-[open=true]:opacity-100">
        {items.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="nav-menu-link" {...outside(item.href)}>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
