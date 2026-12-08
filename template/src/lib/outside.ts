/**
 * What a link to another site carries: a new tab, and rel="nofollow noopener" so the site vouches for none of them.
 * Nothing for a page of this site, a phone number or an email address. Spread onto the `a` or `Link`.
 */
export function outside(href: string): { target?: '_blank'; rel?: string } {
  return /^https?:\/\//.test(href) ? { target: '_blank', rel: 'nofollow noopener' } : {};
}
