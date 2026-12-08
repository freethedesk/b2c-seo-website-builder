/**
 * The site's content is written with the live site's own paths (`/contact-us/`), and the site is served at the root
 * of its domain, so a path is already its address. Each helper keeps the business's slug as its first argument and
 * ignores it: the library's calls then read the same wherever a site is served.
 */
export function siteHref(_slug: string, path: string): string {
  if (/^(https?:|mailto:|tel:|#)/.test(path)) return path;
  return path.startsWith('/') ? path : `/${path}`;
}

/** One of the site's own files in `public/`: `siteAsset(slug, 'images/team.webp')` is `/images/team.webp`. */
export function siteAsset(_slug: string, file: string): string {
  return `/${file.replace(/^\/+/, '')}`;
}

/** Root-relative links and sources in rendered Markdown: already right for a site at the root. */
export function prefixHtml(_slug: string, html: string): string {
  return html;
}
