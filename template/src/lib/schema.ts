import type { Business, DayCode } from '@/lib/business';
import type { FaqItem } from '@/types/FaqItem';

const DAY_NAME: Record<DayCode, string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
};

/** Structured data for a site, built from its facts and pointing at the live site's URLs, as it would once live. */

export function liveUrl(business: Business, path: string): string {
  return new URL(path, business.url.endsWith('/') ? business.url : `${business.url}/`).href;
}

export function businessSchema(business: Business, extra: Record<string, unknown> = {}) {
  const { street, suburb, state, postcode } = business.address;
  return {
    '@context': 'https://schema.org',
    // The specific type and LocalBusiness both: a reader that knows only the general type still finds the business.
    '@type': business.schemaType === 'LocalBusiness' ? 'LocalBusiness' : [business.schemaType, 'LocalBusiness'],
    '@id': `${liveUrl(business, '/')}#business`,
    name: business.name,
    url: liveUrl(business, '/'),
    telephone: business.phoneHref.replace(/^tel:/, ''),
    ...(business.email ? { email: business.email } : {}),
    // A service-area business publishes no street or postcode: those keys are left out rather than sent empty.
    address: {
      '@type': 'PostalAddress',
      ...(street ? { streetAddress: street } : {}),
      addressLocality: suburb,
      addressRegion: state,
      ...(postcode ? { postalCode: postcode } : {}),
      addressCountry: 'AU',
    },
    ...(business.geo ? { geo: { '@type': 'GeoCoordinates', latitude: business.geo.lat, longitude: business.geo.lng } } : {}),
    ...(business.mapLink ? { hasMap: business.mapLink } : {}),
    openingHoursSpecification: business.hours
      .filter((h) => h.opens && h.closes)
      .map((h) => ({
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: h.dayCodes.map((d) => DAY_NAME[d]),
        opens: h.opens,
        closes: h.closes,
      })),
    sameAs: Object.values(business.social ?? {}).filter(Boolean),
    ...extra,
  };
}

export function breadcrumbSchema(business: Business, items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: liveUrl(business, item.path),
    })),
  };
}

export function faqSchema(items: FaqItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })),
  };
}

export function websiteSchema(business: Business) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: business.name,
    url: liveUrl(business, '/'),
    publisher: { '@id': `${liveUrl(business, '/')}#business` },
  };
}
