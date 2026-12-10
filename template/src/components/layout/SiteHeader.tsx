import Link from '@/components/common/Link';
import type { ReactNode } from 'react';

import DesktopNavMenu from '@/components/layout/DesktopNavMenu';
import { MobileNavPanel } from '@/components/layout/MobileNavPanel';
import { NAV_LINK, type NavItem, type NavLinkStyle } from '@/components/layout/navigation';
import { outside } from '@/lib/outside';
import { cn } from '@/lib/utils';

interface SiteHeaderProps {
  logo: ReactNode;
  /** The single nav source: desktop renders links and dropdowns, the mobile panel flattens the same array. */
  items: readonly NavItem[];
  /** Filled CTA at the end of the desktop row. Apply `navCtaClassName`. */
  cta?: ReactNode;
  /** The same CTA for the mobile panel, where it needs `mobileNavCtaClassName`. */
  mobileCta?: ReactNode;
  actions?: ReactNode;
  mobileExtra?: ReactNode;
  mobileActions?: ReactNode;
  banner?: ReactNode;
  translucent?: boolean;
  linkStyle?: NavLinkStyle;
}

/** A Server Component; its height comes from the site's `--header-height` / `--header-height-lg`. */
export function SiteHeader({
  logo,
  items,
  cta,
  mobileCta,
  actions,
  mobileExtra,
  mobileActions,
  banner,
  translucent = false,
  linkStyle = 'label',
}: SiteHeaderProps) {
  return (
    <header
      className={cn(
        'sticky top-0 z-50 w-full border-b border-border-default',
        translucent
          ? 'bg-[color-mix(in_srgb,var(--surface-page)_92%,transparent)] backdrop-blur-[14px]'
          : 'bg-surface-page',
      )}
    >
      {banner}

      {/* eslint-disable-next-line no-restricted-syntax -- --header-height and --gutter are named tokens; var() references are not one-off values */}
      <div className="flex min-h-[var(--header-height)] w-full items-center justify-between gap-l px-[var(--gutter)] lg:min-h-[var(--header-height-lg)]">
        {/* From the `nav` breakpoint the logo keeps its full size; below it, it may shrink to fit a phone's row. */}
        <div className="nav:shrink-0">{logo}</div>

        {/* A menu too long for the row wraps rather than squeeze the logo: wrap-reverse puts the overflow (phone,
            button) on a line above, so the links keep the bottom line and their dropdowns hang from its edge. */}
        <nav
          className="nav:flex hidden flex-wrap-reverse items-center justify-end gap-x-l self-stretch"
          aria-label="Primary navigation"
        >
          {items.map((item) =>
            item.items ? (
              <DesktopNavMenu
                key={item.href}
                label={item.label}
                items={item.items}
                linkStyle={linkStyle}
              />
            ) : (
              <Link key={item.href} href={item.href} className={NAV_LINK[linkStyle]} {...outside(item.href)}>
                {item.label}
              </Link>
            ),
          )}
          {cta}
          {actions}
        </nav>

        <div className="nav:hidden flex items-center gap-xs">
          {mobileActions}
          <MobileNavPanel items={items} cta={mobileCta ?? cta}>
            {mobileExtra}
          </MobileNavPanel>
        </div>
      </div>
    </header>
  );
}
