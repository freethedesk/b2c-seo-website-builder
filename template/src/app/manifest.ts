import type { MetadataRoute } from 'next';

import { site } from '@/content/data';
import { manifestFor, siteFavicon } from '@/lib/live';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return manifestFor(site, siteFavicon(site));
}
