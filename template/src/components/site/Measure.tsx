'use client';

import Script from 'next/script';
import { useEffect } from 'react';

import { eventForLink, sendEvent } from '@/lib/measure';

/**
 * GA4, for a site whose `business.live.analyticsId` is set: Google's tag on every page, and one listener that sends
 * an event when a visitor presses a phone number, an email address, a map link or the booking button, wherever on
 * the page it is. The two forms send their own (`generate_lead`, `newsletter_signup`). A site with no ID never
 * renders this: no tag, no listener and no request to Google.
 *
 * Each event says where the link was (`area`): the nearest `data-area` above it (`strip`, `hero`, `bar`, `enquiry`,
 * `contact`), else `header`, `footer` or `page`. A custom component names its own with `data-area`.
 */
export function Measure({ id, booking }: { id: string; booking?: string }) {
  useEffect(() => {
    function pressed(event: MouseEvent) {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!link) return;
      const href = link.getAttribute('href') ?? '';
      const name = eventForLink(href, booking);
      if (!name) return;
      const area =
        link.closest('[data-area]')?.getAttribute('data-area') ?? (link.closest('header') ? 'header' : link.closest('footer') ? 'footer' : 'page');
      sendEvent(name, { area, link_url: href });
    }
    document.addEventListener('click', pressed, true);
    return () => document.removeEventListener('click', pressed, true);
  }, [booking]);

  return (
    <>
      <Script id="ga4-tag" src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
      <Script id="ga4-start" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); }; gtag('js', new Date()); gtag('config', '${id}');`}
      </Script>
    </>
  );
}
