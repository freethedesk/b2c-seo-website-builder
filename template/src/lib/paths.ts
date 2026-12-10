/**
 * Content uses the live site's own paths and the site is served at its domain's root, so a path is already its address.
 * The slug argument is ignored, kept so calls read the same wherever a site is served.
 */
export function siteHref(_slug: string, path: string): string {
  if (!isOwnPath(path)) return path;
  return path.startsWith('/') ? path : `/${path}`;
}

/** Any scheme (https:, tel:, sms:, whatsapp:, geo:) or a bare #id is no path of the site: it is used as written. */
export function isOwnPath(href: string): boolean {
  return !/^([a-z][a-z\d+.-]*:|#)/i.test(href);
}

export function siteAsset(_slug: string, file: string): string {
  return `/${file.replace(/^\/+/, '')}`;
}

export function prefixHtml(_slug: string, html: string): string {
  return html;
}
