/* Component library, shared base. Not edited per site (docs/components.md). */
import type { ComponentProps } from 'react';

/**
 * The site's own link: a plain `<a>`. A click loads the next page whole, as on any static site, so the build keeps
 * none of the data Next writes for changing pages in place or fetching them ahead (scripts/drop-route-data.mjs, run
 * after the build). The data inside each page stays: React needs it to make the page's buttons and menus work.
 */
export default function Link(props: ComponentProps<'a'> & { href: string }) {
  return <a {...props} />;
}
