/* Component library, shared base. Not edited per site (docs/components.md). */
export interface NavMenuItem {
  href: string;
  label: string;
}

export interface NavItem extends NavMenuItem {
  /** Present: this entry opens a dropdown on desktop and an expanding section on mobile. */
  items?: readonly NavMenuItem[];
}

/**
 * The two nav typographies, a closed set rather than a className. `label` is the uppercase wide-tracked kicker;
 * `body` is sentence case, for phrase labels that do not survive uppercasing at that tracking.
 */
export type NavLinkStyle = 'label' | 'body';

/* The menus' classes are named in styles/layout.css: a page repeats them link after link. */
export const NAV_LINK: Record<NavLinkStyle, string> = {
  label: 'nav-link',
  /* The underline slides in from the left on hover and out to the right. */
  body: 'nav-link-body',
};

/** The filled CTA at the end of the desktop row. */
export const navCtaClassName =
  'inline-flex items-center bg-action-primary px-m py-s text-label font-strong tracking-label-eyebrow text-text-on-dark uppercase transition-[background,transform] duration-200 hover:-translate-y-px';

/** A row in the full-screen mobile menu: a link, or the summary of an expanding section. */
export const mobileNavRowClassName = 'nav-row';

/** A link inside an expanded mobile section, set in under its heading. */
export const mobileNavSubRowClassName = 'nav-sub-row';

/** The CTA row that closes the mobile panel. */
export const mobileNavCtaClassName =
  'mt-m flex min-h-[var(--tap-min)] items-center justify-between border-0 bg-action-primary px-s py-s text-lead font-heavy text-text-on-dark';
