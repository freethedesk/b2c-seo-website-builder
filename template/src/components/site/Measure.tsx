'use client';

import Script from 'next/script';
import { useEffect } from 'react';

import { eventForLink, sendEvent } from '@/lib/measure';

/**
 * GA4, only where `business.live.analyticsId` is set: Google's tag, and one listener for presses on a phone number,
 * email, map link or the booking button. Each event's `area` is the nearest `data-area` above the link, else `header`,
 * `footer` or `page`; a custom component names its own with `data-area`.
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
