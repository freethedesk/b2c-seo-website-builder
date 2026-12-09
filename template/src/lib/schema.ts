import type { Address, Business, DayCode, OpeningHours } from '@/lib/business';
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

/** The specific type and LocalBusiness both: a reader that knows only the general type still finds the business. */
function placeType(business: Business) {
  return business.schemaType === 'LocalBusiness' ? 'LocalBusiness' : [business.schemaType, 'LocalBusiness'];
}

/** A place's address, map and hours. A service-area business publishes no street or postcode: those keys are left out. */
function placeFacts(place: { address: Address; geo?: { lat: number; lng: number }; mapLink?: string; hours: OpeningHours[] }) {
  const { street, suburb, state, postcode } = place.address;
  const hours = place.hours
    .filter((h) => h.opens && h.closes)
    .map((h) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: h.dayCodes.map((d) => DAY_NAME[d]),
      opens: h.opens,
      closes: h.closes,
    }));
  return {
    address: {
      '@type': 'PostalAddress',
      ...(street ? { streetAddress: street } : {}),
      addressLocality: suburb,
      addressRegion: state,
      ...(postcode ? { postalCode: postcode } : {}),
      addressCountry: 'AU',
    },
    ...(place.geo ? { geo: { '@type': 'GeoCoordinates', latitude: place.geo.lat, longitude: place.geo.lng } } : {}),
    ...(place.mapLink ? { hasMap: place.mapLink } : {}),
    // No published hours: the key is left out rather than sent empty.
    ...(hours.length ? { openingHoursSpecification: hours } : {}),
  };
}

export function businessSchema(business: Business, extra: Record<string, unknown> = {}) {
  return {
    '@context': 'https://schema.org',
    '@type': placeType(business),
    '@id': `${liveUrl(business, '/')}#business`,
    name: business.name,
    url: liveUrl(business, '/'),
    telephone: business.phoneHref.replace(/^tel:/, ''),
    ...(business.email ? { email: business.email } : {}),
    ...placeFacts({ address: business.address, geo: business.geo, mapLink: business.mapLink, hours: business.hours }),
    sameAs: Object.values(business.social ?? {}).filter(Boolean),
    ...extra,
  };
}

/**
 * The business's markup for every page. One location: the business itself (`businessSchema`). Several
 * (`business.locations`): the business as the organisation, with no address of its own, and one entry for each
 * location, each with its address, phone and hours and the organisation as its parent.
 */
export function businessMarkup(business: Business, extra: Record<string, unknown> = {}): object[] {
  const locations = business.locations ?? [];
  if (!locations.length) return [businessSchema(business, extra)];
  const home = liveUrl(business, '/');
  const organisation = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${home}#business`,
    name: business.name,
    url: home,
    telephone: business.phoneHref.replace(/^tel:/, ''),
    ...(business.email ? { email: business.email } : {}),
    sameAs: Object.values(business.social ?? {}).filter(Boolean),
    ...extra,
  };
  const used = new Set<string>();
  return [
    organisation,
    ...locations.map((place) => {
      let id = place.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'location';
      while (used.has(id)) id = `${id}-2`;
      used.add(id);
      return {
        '@context': 'https://schema.org',
        '@type': placeType(business),
        '@id': `${home}#location-${id}`,
        name: `${business.name} ${place.name}`,
        url: home,
        telephone: (place.phoneHref ?? business.phoneHref).replace(/^tel:/, ''),
        ...(business.email ? { email: business.email } : {}),
        ...placeFacts({ address: place.address, geo: place.geo, mapLink: place.mapLink, hours: place.hours ?? business.hours }),
        parentOrganization: { '@id': `${home}#business` },
        ...(extra.image ? { image: extra.image } : {}),
      };
    }),
  ];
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
