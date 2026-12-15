import type { Metadata } from 'next';

import { InnerHero } from '@/components/site/heroes';
import { FloatingAction } from '@/components/site/FloatingAction';
import { site } from '@/content/data';
import { mainAction } from '@/lib/business';

export const metadata: Metadata = { title: 'Page not found' };

/** The export writes it as 404.html. */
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
      {!site.business.chat && <FloatingAction {...mainAction(site.business)} />}
    </>
  );
}
