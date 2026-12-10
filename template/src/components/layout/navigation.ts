export interface NavMenuItem {
  href: string;
  label: string;
}

export interface NavItem extends NavMenuItem {
  /** Present: this entry opens a dropdown on desktop and an expanding section on mobile. */
  items?: readonly NavMenuItem[];
}

/** A closed set: `label` is the uppercase wide-tracked kicker, `body` sentence case for phrases that can't take it. */
export type NavLinkStyle = 'label' | 'body';

/* The menus' classes are named in styles/layout.css: a page repeats them link after link. */
export const NAV_LINK: Record<NavLinkStyle, string> = {
  label: 'nav-link',
  body: 'nav-link-body',
};

export const navCtaClassName =
  'inline-flex items-center bg-action-primary px-m py-s text-label font-strong tracking-label-eyebrow text-text-on-dark uppercase transition-[background,transform] duration-200 hover:-translate-y-px';

export const mobileNavRowClassName = 'nav-row';

export const mobileNavSubRowClassName = 'nav-sub-row';

export const mobileNavCtaClassName =
  'mt-m flex min-h-[var(--tap-min)] items-center justify-between border-0 bg-action-primary px-s py-s text-lead font-heavy text-text-on-dark';
