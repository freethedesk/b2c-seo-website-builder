import type { ComponentProps } from 'react';

/**
 * The site's own link, a plain `<a>`: a click loads the next page whole, so the build drops the data Next writes for
 * client navigation (scripts/drop-route-data.mjs).
 */
export default function Link(props: ComponentProps<'a'> & { href: string }) {
  return <a {...props} />;
}
