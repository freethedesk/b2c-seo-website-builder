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

/** Structured data built from the site's facts, pointing at the live site's URLs. */

/** The country every site is in today: the markup's addresses, the pages' language and the share tags' locale. */
export const COUNTRY = 'AU';
export const LANGUAGE = `en-${COUNTRY}`;
export const LOCALE = `en_${COUNTRY}`;

export function liveUrl(business: Business, path: string): string {
  return new URL(path, business.url.endsWith('/') ? business.url : `${business.url}/`).href;
}

/**
 * The graph's fixed names (`@id`): the business once, the website once, and each page's own nodes under its address.
 * Every other node points at these rather than repeating them.
 */
export const businessId = (business: Business) => `${liveUrl(business, '/')}#business`;
export const websiteId = (business: Business) => `${liveUrl(business, '/')}#website`;
export const webPageId = (url: string) => `${url}#webpage`;
export const breadcrumbId = (url: string) => `${url}#breadcrumb`;
export const serviceId = (url: string) => `${url}#service`;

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
      addressCountry: COUNTRY,
    },
    ...(place.geo ? { geo: { '@type': 'GeoCoordinates', latitude: place.geo.lat, longitude: place.geo.lng } } : {}),
    ...(place.mapLink ? { hasMap: place.mapLink } : {}),
    ...(hours.length ? { openingHoursSpecification: hours } : {}),
  };
}

export function businessSchema(business: Business, extra: Record<string, unknown> = {}) {
  return {
    '@context': 'https://schema.org',
    '@type': placeType(business),
    '@id': businessId(business),
    name: business.name,
    url: liveUrl(business, '/'),
    telephone: business.phoneHref.replace(/^tel:/, ''),
    ...(business.email ? { email: business.email } : {}),
    ...placeFacts({ address: business.address, geo: business.geo, mapLink: business.mapLink, hours: business.hours }),
    sameAs: Object.values(business.social ?? {}).filter(Boolean),
    ...extra,
  };
}

/** Several `locations`: the business as the organisation, with no address, and an entry per location as its child. */
export function businessMarkup(business: Business, extra: Record<string, unknown> = {}): object[] {
  const locations = business.locations ?? [];
  if (!locations.length) return [businessSchema(business, extra)];
  const home = liveUrl(business, '/');
  const organisation = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': businessId(business),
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
        parentOrganization: { '@id': businessId(business) },
        ...(extra.image ? { image: extra.image } : {}),
      };
    }),
  ];
}

/** `url`: the page's own address, which names the list (`#breadcrumb`) for its WebPage to point at. */
export function breadcrumbSchema(business: Business, items: { name: string; path: string }[], url?: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    ...(url ? { '@id': breadcrumbId(url) } : {}),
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
    '@id': websiteId(business),
    name: business.name,
    url: liveUrl(business, '/'),
    inLanguage: LANGUAGE,
    publisher: { '@id': businessId(business) },
  };
}

/**
 * One per page: part of the website, published by the business. `updated` only where the build recorded the day the
 * page's text last changed; `breadcrumb` and `mainEntity` name nodes the page itself carries.
 */
export function webPageSchema(
  business: Business,
  page: { url: string; name: string; description: string; updated?: string; breadcrumb?: boolean; mainEntity?: string; about?: boolean },
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': webPageId(page.url),
    url: page.url,
    name: page.name,
    description: page.description,
    inLanguage: LANGUAGE,
    isPartOf: { '@id': websiteId(business) },
    publisher: { '@id': businessId(business) },
    ...(page.about ? { about: { '@id': businessId(business) } } : {}),
    ...(page.breadcrumb ? { breadcrumb: { '@id': breadcrumbId(page.url) } } : {}),
    ...(page.mainEntity ? { mainEntity: { '@id': page.mainEntity } } : {}),
    ...(page.updated ? { dateModified: page.updated } : {}),
  };
}
