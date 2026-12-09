import type { Metadata } from 'next';

import { InnerHero } from '@/components/site/heroes';
import { MobileActionBar } from '@/components/site/MobileActionBar';
import { site } from '@/content/data';

export const metadata: Metadata = { title: 'Page not found' };

/** An address with no page: says so in the site's own look, with the way home. The export writes it as 404.html. */
export default function NotFound() {
  const { helpers } = site;
  return (
    <>
      <InnerHero
        crumbs={[helpers.crumb('Home', '/'), { name: 'Page not found', path: '#' }]}
        title="Page not found"
        lead="This address has no page on this site."
        buttons={[{ label: 'Back to the home page', href: helpers.href('/') }]}
      />
      <MobileActionBar business={site.business} />
    </>
  );
}
