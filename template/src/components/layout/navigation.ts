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

const LINK_BASE = 'text-text-primary transition-colors duration-200';

export const NAV_LINK: Record<NavLinkStyle, string> = {
  label: `${LINK_BASE} text-label font-strong tracking-label-eyebrow uppercase hover:text-text-secondary`,
  /* The underline slides in from the left on hover and out to the right. */
  body: `${LINK_BASE} text-body font-strong relative after:absolute after:bottom-[-7px] after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-text-primary after:transition-transform after:duration-200 after:content-[''] hover:after:origin-left hover:after:scale-x-100`,
};

/** The filled CTA at the end of the desktop row. */
export const navCtaClassName =
  'inline-flex items-center bg-action-primary px-m py-s text-label font-strong tracking-label-eyebrow text-text-on-dark uppercase transition-[background,transform] duration-200 hover:-translate-y-px';

/** A row in the full-screen mobile menu: a link, or the summary of an expanding section. */
export const mobileNavRowClassName =
  'flex min-h-[var(--tap-min)] items-center justify-between border-b border-border-default px-s py-s text-lead font-heavy text-text-primary';

/** A link inside an expanded mobile section, set in under its heading. */
export const mobileNavSubRowClassName =
  'flex min-h-[var(--tap-min)] items-center pr-s pl-l text-body font-strong text-text-secondary transition-colors hover:text-text-primary';

/** The CTA row that closes the mobile panel. */
export const mobileNavCtaClassName =
  'mt-m flex min-h-[var(--tap-min)] items-center justify-between border-0 bg-action-primary px-s py-s text-lead font-heavy text-text-on-dark';
