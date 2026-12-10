/**
 * A new tab and rel="nofollow noopener" for a link to another site, so the site vouches for none. Nothing for its own
 * pages, a phone number or an email address.
 */
export function outside(href: string): { target?: '_blank'; rel?: string } {
  return /^https?:\/\//.test(href) ? { target: '_blank', rel: 'nofollow noopener' } : {};
}
