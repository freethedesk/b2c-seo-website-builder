import type { ComponentProps } from 'react';

import { outside } from '@/lib/outside';

/**
 * The site's own link, a plain `<a>`: a click loads the next page whole, so the build drops the data Next writes for
 * client navigation (scripts/drop-route-data.mjs). Another site's address opens in a new tab, nofollow (`outside`),
 * whatever `rel` is given.
 */
export default function Link(props: ComponentProps<'a'> & { href: string }) {
  const away = outside(props.href);
  const rel = [...new Set(`${away.rel ?? ''} ${props.rel ?? ''}`.split(/\s+/).filter(Boolean))].join(' ');
  return <a {...away} {...props} rel={rel || undefined} />;
}
