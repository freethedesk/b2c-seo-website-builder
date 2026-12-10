/**
 * Content uses the live site's own paths and the site is served at its domain's root, so a path is already its address.
 * The slug argument is ignored, kept so calls read the same wherever a site is served.
 */
export function siteHref(_slug: string, path: string): string {
  if (/^(https?:|mailto:|tel:|#)/.test(path)) return path;
  return path.startsWith('/') ? path : `/${path}`;
}

export function siteAsset(_slug: string, file: string): string {
  return `/${file.replace(/^\/+/, '')}`;
}

export function prefixHtml(_slug: string, html: string): string {
  return html;
}
