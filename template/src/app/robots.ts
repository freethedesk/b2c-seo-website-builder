import type { MetadataRoute } from 'next';

import { site } from '@/content/data';
import { robotsFor } from '@/lib/live';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return robotsFor(site);
}
