import type { MetadataRoute } from 'next';

import { site } from '@/content/data';
import { assertLive, sitemapFor } from '@/lib/live';

// A half-set live site fails the build here too (lib/live.ts).
export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  assertLive(site);
  return sitemapFor(site);
}
