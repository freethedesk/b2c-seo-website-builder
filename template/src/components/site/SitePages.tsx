import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { ArticlePage, ArticlesBand } from '@/components/guides/ArticlePage';
import StructuredDataScript from '@/components/seo/StructuredDataScript';
import { BusinessFooter } from '@/components/site/BusinessFooter';
import { FooterSignup } from '@/components/site/FooterSignup';
import { BusinessHeader } from '@/components/site/BusinessHeader';
import { ChatButton } from '@/components/site/ChatButton';
import { EnquiryBand, EnquiryCard, asTopic } from '@/components/site/EnquiryBand';
import { FaqBand } from '@/components/site/FaqBand';
import { InfoBar } from '@/components/site/InfoBar';
import { Measure } from '@/components/site/Measure';
import { FloatingAction } from '@/components/site/FloatingAction';
import { RelatedPages } from '@/components/site/RelatedPages';
import { ReviewCarousel } from '@/components/site/ReviewCarousel';
import {
  BadgeRow,
  CallPanel,
  ContactLines,
  ContactSplit,
  KeyFacts,
  LocationList,
  MapSplit,
  MoreLink,
  People,
  PhotoGrid,
  PickerTiles,
  ServiceArea,
  ProseSplit,
  ServiceCards,
  SocialLinks,
  SplitText,
  VideoSplit,
  Steps,
  type AreaPlace,
  type Badge,
  type ContactLine,
  type LocationCard,
  type PageCard,
  type PersonCard,
} from '@/components/site/blocks';
import { HomeHero, InnerHero, type HeroBadge } from '@/components/site/heroes';
import { ArticleLayout, Prose } from '@/components/site/pages';
import { Section, SectionHeading, type Band } from '@/components/site/sections';
import { AccountForm, CartView, WishListView, type Reach } from '@/components/site/ShopLists';
import { bookingLink, mainAction } from '@/lib/business';
import { isLive, isPrivatePage, liveMetadata, siteFavicon } from '@/lib/live';
import type { BadgeItem, BadgeSettings, Block, ContentEntry, Site, Detail } from '@/lib/site-content';
import type { PhotoTile } from '@/lib/site-helpers';
import { reviewDisplay } from '@/lib/reviews';
import { pageUpdated, shareMetadata } from '@/lib/page-meta';
import { breadcrumbSchema, businessId, businessMarkup, liveUrl, serviceId, webPageId, webPageSchema, websiteSchema } from '@/lib/schema';
import { cn } from '@/lib/utils';

/**
 * Every page, drawn from the content contract: the app folder holds only thin wrappers around these. A one-off
 * component is passed by name in `custom` and placed by a `{ type: custom, name }` block.
 */

/** A component written for `{ site, entry }` alone still fits. */
export interface CustomProps {
  site: Site;
  /** The page it is on: its frontmatter in `entry.data`. */
  entry: ContentEntry;
  /** Where it is drawn: a band of the page, inside the body under a section (`after`), or the home hero (`heroVisual`). */
  place: 'band' | 'body' | 'hero';
  /** Its band, worked out as a library block's is: the next in the page's alternation, or the block's own `band`. A band only. */
  band?: Band;
  /** The block's `id`, for #links. A band only. */
  id?: string;
  /** The block's `title`, as written. */
  title?: string;
  /** The block's `settings`, as written: the component reads its own keys. */
  settings: Record<string, unknown>;
}

/** One-off components by name, each drawn where a page's `custom` block (or home's `heroVisual`) names it. */
export type CustomBlocks = Record<string, (props: CustomProps) => ReactNode>;

export function siteLayoutMetadata(site: Site): Metadata {
  const icon = siteFavicon(site);
  return { title: { default: site.business.name, template: '%s' }, ...(icon ? { icons: { icon } } : {}), ...liveMetadata(site.business) };
}

/** `fonts` are the site's next/font objects, declared in its layout.tsx as next/font requires. */
export function SiteLayout({ site, fonts = [], children }: { site: Site; fonts?: { variable: string }[]; children: ReactNode }) {
  const { business, settings } = site;
  const social = settings.footer.social
    ? Object.entries(business.social ?? {})
        .filter(([, href]) => href)
        .map(([name, href]) => ({ label: SOCIAL[name] ?? name, href: href! }))
    : [];
  const extra = settings.schema;
  const booking = bookingLink(business);
  const badges = settings.footer.badges;
  const underBlurb = social.length > 0 ? <SocialLinks links={social} /> : undefined;
  return (
    <div data-site={business.slug} className={fonts.map((f) => f.variable).join(' ') || undefined}>
      {settings.infoBar !== false && <InfoBar business={business} />}
      <BusinessHeader business={business} nav={settings.nav} logoSize={settings.header?.logoSize} />
      <main>{children}</main>
      <BusinessFooter
        business={settings.footer.logo ? { ...business, logo: settings.footer.logo } : business}
        blurb={settings.footer.blurb}
        columns={settings.footer.columns}
        addressLabel={settings.footer.addressLabel}
        extra={underBlurb}
        badges={badges && <BadgeRow badges={badgeList(site, badges.items)} label={badges.label} small center />}
        lead={
          settings.footer.signup ? (
            // In live mode it posts to the original's own service (`send`); in a preview it sends nothing.
            <FooterSignup
              title={settings.footer.signup.title}
              text={settings.footer.signup.text}
              label={settings.footer.signup.label}
              button={settings.footer.signup.button}
              privacy={business.privacy}
              post={isLive(business) ? settings.footer.signup.send : undefined}
            />
          ) : undefined
        }
      />
      {/* Room under the footer on a phone, so its last line scrolls clear of the floating button. */}
      <div aria-hidden="true" className="h-20 lg:hidden" />
      {business.chat && <ChatButton business={{ chat: business.chat, name: business.name, phone: business.phone, phoneHref: business.phoneHref, email: business.email }} />}
      {business.live?.analyticsId && <Measure id={business.live.analyticsId} booking={booking?.external ? booking.href : undefined} />}
      {/* The business and the website once on every page, at their @ids: each page's own nodes point at them. */}
      <StructuredDataScript
        structuredData={[
          ...businessMarkup(business, {
            ...(extra?.logo ? { logo: liveUrl(business, extra.logo) } : {}),
            ...(extra?.image ? { image: liveUrl(business, extra.image) } : {}),
            ...(extra?.areaServed ? { areaServed: extra.areaServed } : {}),
          }),
          websiteSchema(business),
        ]}
      />
    </div>
  );
}

const SOCIAL: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', x: 'X', linkedin: 'LinkedIn', tiktok: 'TikTok' };

// A cart, wish list or account page is never indexed, whatever the rest of the site is (lib/live.ts).
export { isPrivatePage };

function metaFor(site: Site, e: ContentEntry): Metadata {
  return {
    title: e.data.metaTitle,
    description: e.data.metaDescription,
    alternates: { canonical: site.helpers.canonical(e.data.path) },
    ...shareMetadata(site, e),
    ...(isPrivatePage(e) ? { robots: { index: false, follow: true } } : {}),
  };
}

function joined(segments: string[]): string {
  return `/${segments.map(decodeURIComponent).join('/')}`;
}

/** The home page's route: `export const { generateMetadata } = route; export default route.Page` in app/page.tsx. */
export function homeRoute(site: Site, options: { custom?: CustomBlocks } = {}) {
  return {
    generateMetadata: async (): Promise<Metadata> => metaFor(site, site.at('/')!),
    Page: function HomePage() {
      return <PageView site={site} entry={site.at('/')!} custom={options.custom ?? {}} />;
    },
  };
}

/** For app/[...path]/page.tsx, with `dynamicParams = false` there: only these paths are built. */
export function contentRoutes(site: Site, options: { custom?: CustomBlocks } = {}) {
  type Params = { params: Promise<{ path: string[] }> };
  return {
    generateStaticParams: () =>
      site
        .entries()
        .filter((e) => e.data.path !== '/')
        .map((e) => ({ path: e.data.path.split('/').filter(Boolean) })),
    generateMetadata: async ({ params }: Params): Promise<Metadata> => {
      const e = site.at(joined((await params).path));
      return e ? metaFor(site, e) : {};
    },
    Page: async function ContentPage({ params }: Params) {
      const e = site.at(joined((await params).path));
      if (!e || e.data.path === '/') notFound();
      return <PageView site={site} entry={e} custom={options.custom ?? {}} />;
    },
  };
}

/** The bands under the hero alternate page and muted, from page (the hero is muted), unless a block names its band. */
function bander() {
  let last: Band = 'muted';
  return (explicit?: Band): Band => {
    last = explicit ?? (last === 'page' ? 'muted' : 'page');
    return last;
  };
}

/** Who a shop's checkout and sign-in send the visitor to instead: the phone, and the store where customers walk in. */
export function reachOf(site: Site): Reach {
  const { business } = site;
  const walkIn = business.bookingAction?.icon === 'pin' && business.address.street;
  return { name: business.name, phone: business.phone, phoneHref: business.phoneHref, privacy: business.privacy, ...(walkIn ? { visit: `${business.address.street}, ${business.address.suburb}` } : {}) };
}

function contactLine(site: Site, d: Detail): ContactLine {
  const { business } = site;
  if (d.key === 'phone') return { label: d.label, value: business.phone, href: business.phoneHref };
  if (d.key === 'email') {
    if (!business.email) throw new Error(`${site.slug}: a contact line wants the email; business.ts has none`);
    return { label: d.label, value: business.email, href: `mailto:${business.email}` };
  }
  if (d.key === 'address') {
    const { street, suburb, state, postcode } = business.address;
    const value = [street, `${suburb} ${state} ${postcode}`.trim()].filter(Boolean).join(', ');
    return { label: d.label, value, ...(business.mapLink ? { href: business.mapLink } : {}) };
  }
  if (d.key) {
    const to = business.social?.[d.key];
    if (!to) throw new Error(`${site.slug}: no ${d.key} link in business.ts`);
    // A line labelled with the network's own name shows the profile's address, not the name a second time.
    const named = d.label.trim().toLowerCase() === SOCIAL[d.key].toLowerCase();
    const address = to.replace(/^https?:\/\/(www\.)?/, '').replace(/[/?#]+$/, '');
    return { label: d.label, value: d.value ?? (named ? (address.length <= 40 ? address : `Our ${SOCIAL[d.key]} page`) : SOCIAL[d.key]), href: to };
  }
  return { label: d.label, value: site.helpers.keepPhone(d.value!), ...(d.href ? { href: site.helpers.href(d.href) } : {}) };
}

function pageCards(site: Site, paths: string[]): PageCard[] {
  return paths.map((p) => {
    const e = site.at(p)!;
    const d = e.data;
    const text = e.kind === 'service' ? e.data.summary : (e.data.summary ?? d.lead);
    return { title: d.title, href: site.helpers.href(p), text, ...(d.image ? { image: site.helpers.smallPic(d.image, d.imageAlt), focus: d.imageFocus } : {}) };
  });
}

function photoTiles(site: Site, photos: Extract<Block, { type: 'photos' }>['photos']): PhotoTile[] {
  return photos.map((p) => {
    const ref = typeof p === 'string' ? { file: p } : p;
    const alt = ('alt' in ref && ref.alt) || site.alt(ref.file);
    return site.helpers.tile(ref.file, alt, { caption: 'caption' in ref ? ref.caption : undefined, to: 'href' in ref ? ref.href : undefined, focus: 'focus' in ref ? ref.focus : undefined });
  });
}

function MoreFrom({ site, link }: { site: Site; link?: { label: string; href: string } }) {
  if (!link) return null;
  return (
    <p className="mt-l mb-0">
      <MoreLink href={site.helpers.href(link.href)} label={link.label} />
    </p>
  );
}

/**
 * Blocks drawn inside the body's column when placed `after` one of its sections. Any other placed there breaks the
 * body, as does a badges block with a photo.
 */
const IN_BODY = new Set<Block['type']>(['cards', 'photos', 'custom', 'people', 'badges', 'service-area']);
const inBody = (b: Block) => IN_BODY.has(b.type) && !(b.type === 'badges' && b.image);

function personCards(site: Site, block: Extract<Block, { type: 'people' }>): PersonCard[] {
  return block.people.map((p) => ({
    name: p.name,
    role: p.role,
    ...(p.image ? { image: site.helpers.smallPic(p.image, p.imageAlt ?? ''), focus: p.focus } : {}),
    ...(p.line ? { line: p.line } : {}),
    ...(p.bio ? { bio: site.helpers.md(p.bio) } : {}),
  }));
}

function badgeList(site: Site, items: BadgeItem[]): Badge[] {
  return items.map((b) => ({ src: site.helpers.asset(b.file), alt: b.alt, ...site.helpers.size(b.file), ...(b.href ? { href: b.href } : {}) }));
}

function areaParts(site: Site, entry: ContentEntry, block: Extract<Block, { type: 'service-area' }>) {
  const places = (list: (string | { name: string; href: string })[]): AreaPlace[] =>
    list.map((a) => (typeof a === 'string' ? { name: a } : { name: a.name, href: site.helpers.href(a.href) }));
  const embed = block.map === true ? site.business.mapEmbed : block.map || undefined;
  if (block.map === true && !embed) throw new Error(`${site.slug}${entry.data.path}: a service-area map, but business.ts has no mapEmbed`);
  return {
    places: block.areas && places(block.areas),
    groups: block.groups?.map((g) => ({ title: g.title, places: places(g.areas) })),
    map: embed ? { embed, title: `Map of the areas ${site.business.name} serves` } : undefined,
    note: block.note,
  };
}

function locationCards(site: Site): LocationCard[] {
  const { business } = site;
  return (business.locations ?? []).map((l) => {
    const { street, suburb, state, postcode } = l.address;
    return {
      name: l.name,
      address: [street, `${suburb} ${state} ${postcode}`.trim()].filter(Boolean).join(', '),
      note: l.address.note,
      phone: l.phone && l.phoneHref ? { number: l.phone, href: l.phoneHref } : { number: business.phone, href: business.phoneHref },
      hours: (l.hours ?? business.hours).map((h) => ({ days: h.days, label: h.label })),
      mapLink: l.mapLink,
    };
  });
}

function InlineBlock({ site, entry, block, custom }: { site: Site; entry: ContentEntry; block: Block; custom: CustomBlocks }) {
  switch (block.type) {
    case 'cards':
      return <ServiceCards cards={pageCards(site, block.cards)} columns={block.columns ?? 3} fallback={site.business.logo} shape={block.shape} />;
    case 'photos':
      return <PhotoGrid photos={photoTiles(site, block.photos)} narrow shape={block.shape} />;
    case 'people':
      return <People people={personCards(site, block)} shape={block.shape} narrow />;
    case 'badges':
      return <BadgeRow badges={badgeList(site, block.items)} label={block.label} />;
    case 'service-area':
      return <ServiceArea {...areaParts(site, entry, block)} narrow />;
    case 'custom':
      return <Custom site={site} entry={entry} block={block} place="body" custom={custom} />;
    default:
      return null;
  }
}

function Custom({
  site,
  entry,
  block,
  place,
  band,
  custom,
}: {
  site: Site;
  entry: ContentEntry;
  block: Pick<Extract<Block, { type: 'custom' }>, 'name' | 'id' | 'title' | 'settings'>;
  place: CustomProps['place'];
  band?: Band;
  custom: CustomBlocks;
}) {
  const One = custom[block.name];
  if (!One) throw new Error(`${site.slug}${entry.data.path}: no custom block '${block.name}' passed to the route`);
  return <One site={site} entry={entry} place={place} band={band} id={place === 'band' ? block.id : undefined} title={block.title} settings={block.settings ?? {}} />;
}

/** A body with its own 'photos' section shows every photo there as one grid. `measure` keeps a reading measure. */
function Body({
  site,
  entry,
  parts,
  gallery,
  custom,
  measure = false,
}: {
  site: Site;
  entry: ContentEntry;
  parts: { id: string; html: string }[];
  gallery: boolean;
  custom: CustomBlocks;
  measure?: boolean;
}) {
  const photos = entry.data.photos;
  return (
    <>
      {parts.map((part, i) => {
        const mine = gallery ? (part.id === 'photos' ? photos : []) : photos.filter((ph) => ph.section === part.id && part.id);
        const blocks = entry.data.blocks.filter((b) => b.after && b.after === part.id && inBody(b));
        return (
          <div key={part.id || i} className={cn(i > 0 && 'mt-2xl')}>
            <div className={cn(measure && 'max-w-measure-wide')}>
              <Prose html={site.helpers.prose(part.html)} />
            </div>
            {mine.length > 0 && (
              <div className="mt-l">
                <PhotoGrid photos={mine.map((ph) => site.helpers.tile(ph.file, ph.alt, { focus: ph.focus }))} narrow />
              </div>
            )}
            {blocks.map((b, j) => (
              <div key={j} className="mt-l">
                <InlineBlock site={site} entry={entry} block={b} custom={custom} />
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}

/**
 * A band that sets words beside a picture: a split, a video, a badges block with a photo, one person with a photo and
 * a bio. Their pictures alternate sides down the page, the first on the left, mirroring the hero's on the right.
 */
function isSplit(b: Block): boolean {
  if (b.type === 'split' || b.type === 'video') return true;
  if (b.type === 'badges') return Boolean(b.image);
  if (b.type === 'people') return b.people.length === 1 && Boolean(b.people[0].image && b.people[0].bio);
  return false;
}

/** The side of each split band's picture in render order: left, then right, and so on. */
function alternator() {
  let n = 0;
  return (): Side => (n++ % 2 ? 'right' : 'left');
}

type Side = 'left' | 'right';

/**
 * The page's blocks in the order the template sets. A service page: its reviews, then its video, straight after its
 * first (headline) section, whatever the page's own order. Home: its video near the end, by itself, before a closing
 * map or area band.
 */
export function ordered(blocks: Block[], { service, home, first }: { service: boolean; home: boolean; first?: string }): Block[] {
  if (service && first) {
    const moved = (b: Block) => b.type === 'reviews' || b.type === 'video';
    return [...blocks.filter((b) => b.type === 'reviews'), ...blocks.filter((b) => b.type === 'video'), ...blocks.filter((b) => !moved(b))].map((b) => (moved(b) ? { ...b, after: first } : b));
  }
  if (home) {
    const videos = blocks.filter((b) => b.type === 'video' && !b.after);
    if (!videos.length) return blocks;
    const rest = blocks.filter((b) => !videos.includes(b));
    const closing = (b: Block) => !b.after && (b.type === 'map' || b.type === 'area' || b.type === 'service-area');
    let at = rest.length;
    while (at > 0 && closing(rest[at - 1])) at--;
    return [...rest.slice(0, at), ...videos, ...rest.slice(at)];
  }
  return blocks;
}

function BandBlock({ site, entry, block, band, side, custom }: { site: Site; entry: ContentEntry; block: Block; band: Band; side?: Side; custom: CustomBlocks }) {
  const { helpers, business } = site;
  switch (block.type) {
    case 'split':
      return (
        <Section id={block.id} band={band}>
          <SplitText
            heading={<SectionHeading title={block.title} />}
            paragraphs={block.paragraphs}
            image={helpers.smallPic(block.image, block.imageAlt)}
            shape={block.shape}
            focus={block.focus}
            link={block.link && { label: block.link.label, href: helpers.href(block.link.href) }}
            side={side}
          />
        </Section>
      );
    case 'video':
      return (
        <Section id={block.id} band={band}>
          <VideoSplit
            heading={<SectionHeading title={block.title} />}
            paragraphs={block.paragraphs}
            quote={block.quote}
            cite={block.cite}
            button={block.link && { label: block.link.label, href: helpers.href(block.link.href) }}
            video={{ id: block.youtube, title: block.videoTitle, poster: block.image ? helpers.smallPic(block.image, '') : undefined, portrait: block.portrait }}
            side={side}
          />
        </Section>
      );
    case 'picker':
      return (
        <Section id={block.id} band={band}>
          <SectionHeading title={block.title} lead={block.lead} />
          <PickerTiles
            items={block.items.map((i) => ({ label: i.label, href: helpers.href(i.href) }))}
            closing={block.closing && { label: block.closing.label, href: helpers.href(block.closing.href) }}
          />
        </Section>
      );
    case 'cards':
      return (
        <Section id={block.id} band={band}>
          {block.title && <SectionHeading title={block.title} lead={block.lead} />}
          <ServiceCards cards={pageCards(site, block.cards)} columns={block.columns ?? 3} fallback={business.logo} shape={block.shape} />
          <MoreFrom site={site} link={block.link} />
        </Section>
      );
    case 'reviews':
      return (
        <div id={block.id} className="scroll-mt-(--header-height) lg:scroll-mt-(--header-height-lg)">
          <ReviewCarousel business={business} path={entry.data.path} heading={false} kicker={block.label} band={band === 'muted' ? 'muted' : 'page'} />
        </div>
      );
    case 'key-facts':
      return (
        <Section id={block.id} band={band} foot={block.after === 'hero' && band === 'muted'}>
          <KeyFacts facts={block.items.map((f) => ({ ...f, text: helpers.keepPhone(f.text) }))} title={block.title} />
        </Section>
      );
    case 'steps':
      return (
        <Section id={block.id} band={band}>
          <SectionHeading title={block.title} lead={block.lead} />
          <Steps steps={block.steps.map((s) => ({ ...s, text: helpers.keepPhone(s.text) }))} />
        </Section>
      );
    case 'photos':
      return (
        <Section id={block.id} band={band}>
          {block.title && <SectionHeading title={block.title} lead={block.lead} />}
          <PhotoGrid photos={photoTiles(site, block.photos)} shape={block.shape} />
          <MoreFrom site={site} link={block.link} />
        </Section>
      );
    case 'area':
      return (
        <Section id={block.id} band={band}>
          <div className="grid items-start gap-xl md:grid-cols-2 md:gap-2xl">
            <SectionHeading title={block.title} lead={block.text} />
            <div className="md:pt-s">
              <ContactLines items={block.lines.map((d) => contactLine(site, d))} />
            </div>
          </div>
        </Section>
      );
    case 'faqs': {
      // No items: the page's own questions, in the place the plan gives them.
      const own = !block.items;
      const title = block.title ?? (own ? (entry.data.faqsTitle ?? 'Common questions') : '');
      const items = helpers.faqItems(block.items ?? entry.data.faqs);
      return (
        <FaqBand
          id={block.id ?? (own ? 'faqs' : undefined)}
          title={title}
          kicker={block.kicker}
          items={items}
          band={band === 'muted' ? 'muted' : 'page'}
          pageId={webPageId(helpers.canonical(entry.data.path))}
        />
      );
    }
    case 'contact': {
      const badges = enquiryBadges(site, entry);
      const locations = locationCards(site);
      return (
        <Section band={band}>
          <ContactSplit
            id={block.id ?? 'enquiry'}
            title={block.title}
            text={block.text}
            form={<EnquiryCard business={business} id={`${block.id ?? 'enquiry'}-form`} title={block.formLabel} heading={false} note={site.enquiryNote} defaultValues={entry.data.formDefaults} />}
            details={{
              id: block.details.id,
              title: block.details.title,
              lines: block.details.lines.map((d) => contactLine(site, d)),
              extra:
                locations.length || badges ? (
                  <>
                    {locations.length > 0 && <LocationList locations={locations} />}
                    {badges && <BadgeRow badges={badgeList(site, badges.items)} label={badges.label} />}
                  </>
                ) : undefined,
            }}
          />
        </Section>
      );
    }
    case 'map': {
      if (!business.mapEmbed) throw new Error(`${site.slug}${entry.data.path}: a map block, but business.ts has no mapEmbed`);
      const { street, suburb, state, postcode } = business.address;
      const place = street ? `${street}, ${suburb} ${state} ${postcode}` : `${suburb} ${state}`;
      return (
        <Section id={block.id} band={band}>
          <MapSplit title={block.title} text={block.text} embed={business.mapEmbed} link={business.mapLink} mapTitle={`Map showing ${business.name} at ${place}`} />
        </Section>
      );
    }
    case 'cart':
      return (
        <Section id={block.id} band={band}>
          <CartView
            reach={reachOf(site)}
            browse={{ label: block.link.label, href: helpers.href(block.link.href) }}
            shipping={block.shipping && { words: block.shipping, countries: block.shipping.countries }}
          />
        </Section>
      );
    case 'wishlist':
      return (
        <Section id={block.id} band={band}>
          <WishListView browse={{ label: block.link.label, href: helpers.href(block.link.href) }} share={block.share} cartHref={helpers.href('/cart')} />
        </Section>
      );
    case 'account':
      return (
        <Section id={block.id} band={band}>
          <AccountForm
            action={block.action}
            title={block.title}
            text={block.text}
            fields={block.fields}
            button={block.button}
            forgot={block.forgot}
            aside={block.aside && { ...block.aside, link: { label: block.aside.link.label, href: helpers.href(block.aside.link.href) } }}
            link={block.link && { label: block.link.label, href: helpers.href(block.link.href) }}
            reach={reachOf(site)}
          />
        </Section>
      );
    case 'people':
      return (
        <Section id={block.id} band={band}>
          {block.title && <SectionHeading title={block.title} lead={block.lead} />}
          <People people={personCards(site, block)} shape={block.shape} name={block.title ? 'h3' : 'h2'} side={side} />
        </Section>
      );
    case 'badges': {
      // Beside a photo, the words and the logos are centred in their column.
      const center = Boolean(block.image);
      const heading = block.title && <SectionHeading title={block.title} lead={block.lead} center={center} />;
      const row = <BadgeRow badges={badgeList(site, block.items)} label={block.label} center={center} />;
      return (
        <Section id={block.id} band={band}>
          {block.image ? (
            <SplitText heading={heading} image={helpers.smallPic(block.image, block.imageAlt ?? '')} shape={block.shape} focus={block.focus} side={side} center>
              {row}
            </SplitText>
          ) : (
            <>
              {heading}
              {row}
            </>
          )}
        </Section>
      );
    }
    case 'service-area':
      return (
        <Section id={block.id} band={band}>
          {block.title && <SectionHeading title={block.title} lead={block.lead} />}
          <ServiceArea {...areaParts(site, entry, block)} group={block.title ? 'h3' : 'h2'} />
        </Section>
      );
    case 'articles':
      return <ArticlesBand site={site} block={block} band={band} />;
    case 'custom':
      return <Custom site={site} entry={entry} block={block} place="band" band={band} custom={custom} />;
  }
}

/**
 * The home hero's one badge (a service page's hero shows home's): the one `heroBadge.file` names among the site's (the footer's, the enquiry band's, the
 * home page's badges blocks'), else the footer's first, else the enquiry band's; captioned in `heroBadge.caption`, else
 * its alt. None: no card.
 */
function heroBadge(site: Site, entry: ContentEntry): HeroBadge | undefined {
  const pick = entry.kind === 'page' ? entry.data.heroBadge : false;
  if (pick === false) return undefined;
  const { settings } = site;
  const own = entry.data.blocks.flatMap((b) => (b.type === 'badges' ? b.items : []));
  const items = [...(settings.footer.badges?.items ?? []), ...(settings.enquiry.badges?.items ?? []), ...own];
  const item = pick.file ? items.find((b) => b.file === pick.file) : items[0];
  if (pick.file && !item) throw new Error(`${site.slug}: home's heroBadge names ${pick.file}, none of the site's badges (footer, enquiry band, home's badges blocks)`);
  if (!item) return undefined;
  return { badge: badgeList(site, [item])[0], caption: pick.caption ?? item.alt };
}

/** The page has a badges block of its own: the enquiry band's logos are not drawn twice. */
const hasBadges = (entry: ContentEntry) => entry.data.blocks.some((b) => b.type === 'badges');

/**
 * Every badge of the business for the enquiry band and the contact block, which have room for all: the enquiry band's
 * own, then the footer's, each once. The label is the enquiry band's, where its own are all there is.
 */
function enquiryBadges(site: Site, entry: ContentEntry): BadgeSettings | undefined {
  if (hasBadges(entry)) return undefined;
  const own = site.settings.enquiry.badges;
  const items = [...(own?.items ?? []), ...(site.settings.footer.badges?.items ?? [])].filter((b, i, all) => all.findIndex((o) => o.file === b.file) === i);
  if (!items.length) return undefined;
  const label = own?.label && items.length === own.items.length ? own.label : undefined;
  return { items, ...(label ? { label } : {}) };
}

function PageView({ site, entry, custom }: { site: Site; entry: ContentEntry; custom: CustomBlocks }) {
  // An article has a layout of its own (components/guides).
  if (entry.kind === 'article') return <ArticlePage site={site} entry={entry} />;
  const { helpers, business, settings } = site;
  const d = entry.data;
  const home = d.path === '/';
  const service = entry.kind === 'service';
  const parent = service ? settings.services.crumb : undefined;
  const items = [...(home ? [] : [{ name: 'Home', path: '/' }]), ...(parent ? [parent] : []), ...(home ? [] : [{ name: d.title, path: d.path }])];
  const crumbs = items.map((i) => helpers.crumb(i.name, i.path));
  // The page's own nodes, joined by @id to the business and website the layout carries (lib/schema.ts).
  const url = helpers.canonical(d.path);
  const markup: object[] = [
    webPageSchema(business, {
      url,
      name: d.metaTitle,
      description: d.metaDescription,
      updated: pageUpdated(entry),
      breadcrumb: !home,
      about: home,
      ...(service ? { mainEntity: serviceId(url) } : {}),
    }),
  ];
  if (!home) markup.push(breadcrumbSchema(business, items.map((i) => ({ name: i.name, path: helpers.livePath(i.path) })), url));
  if (service) {
    markup.push({
      '@context': 'https://schema.org',
      '@type': 'Service',
      '@id': serviceId(url),
      name: d.h1,
      serviceType: d.title,
      // What the page shows: markup describes visible content, and the meta description is not on the page.
      description: d.lead,
      url,
      provider: { '@id': businessId(business) },
      ...(settings.services.area ? { areaServed: { '@type': 'City', name: settings.services.area } } : {}),
    });
  }
  // A page with an action of its own (a shop, gift cards) leads with it, here and in the panels; booking follows.
  const action = entry.kind === 'page' ? entry.data.action : undefined;
  const own = action && helpers.ownAction(action);
  // The page's own enquiry form, where it draws one: a contact block's, else the band's at its foot. Its booking
  // button, and the floating one, jump to it, already set to the page, rather than leave for the site-wide form.
  const enquiry = d.enquiry;
  const enquiryId = (enquiry && enquiry.id) || settings.enquiry.id || 'enquiry';
  const contact = d.blocks.find((b) => b.type === 'contact');
  const form = contact ? (contact.id ?? 'enquiry') : enquiry !== false ? enquiryId : undefined;
  const pageButtons = helpers.toForm(helpers.buttonsFor(action), form);
  // A button to the page it is on goes nowhere: the booking page's hero keeps Call alone.
  const here = helpers.href(d.path).replace(/\/+$/, '');
  const elsewhere = helpers.toForm(helpers.buttonsFor(action).filter((b) => b.href.replace(/\/+$/, '') !== here), form);
  const buttons = entry.kind === 'page' && !entry.data.buttons ? undefined : elsewhere;
  const image = d.image ? helpers.pic(d.image, d.imageAlt) : undefined;
  const kicker = d.kicker ?? (service ? settings.services.kicker : undefined);

  let hero: ReactNode;
  // A service page wears the home hero too, under its breadcrumbs, with home's rating and badge.
  const homeEntry = home ? entry : site.entries().find((e) => e.data.path === '/');
  const homePage = homeEntry?.kind === 'page' ? homeEntry.data : undefined;
  if (home || service) {
    const visual =
      home && entry.kind === 'page' && entry.data.heroVisual ? <Custom site={site} entry={entry} block={{ name: entry.data.heroVisual }} place="hero" custom={custom} /> : undefined;
    if (home && ((!image && !visual) || !kicker)) throw new Error(`${site.slug}: home needs an image (or a heroVisual) and a kicker`);
    const reviews = homePage?.rating ? reviewDisplay(business) : null;
    if (home && homePage?.rating && !reviews?.rating) throw new Error(`${site.slug}: home asks for the rating, which lib/reviews.ts does not show`);
    hero = (
      <HomeHero
        crumbs={home ? undefined : crumbs}
        eyebrow={kicker}
        title={d.h1}
        lead={d.lead}
        buttons={home ? pageButtons : (buttons ?? [])}
        image={image}
        aspect={d.imageShape}
        focus={d.imageFocus}
        visual={visual}
        note={reviews?.rating ? { text: `${reviews.rating.toFixed(1)} on Google`, href: reviews.url, stars: true } : undefined}
        credential={homeEntry ? heroBadge(site, homeEntry) : undefined}
      />
    );
  } else {
    hero = <InnerHero crumbs={crumbs} eyebrow={kicker} title={d.h1} lead={d.lead} buttons={buttons} image={image} shape={d.imageShape} focus={d.imageFocus} />;
  }

  const next = bander();
  const turn = alternator();
  const out: ReactNode[] = [];
  // A key-facts strip under the hero is the hero's foot, on its surface, unless it names a band.
  const ownBand = (b: Block) => ('band' in b && b.band) || (b.type === 'key-facts' && b.after === 'hero' ? 'muted' : undefined);
  const parts = entry.html.trim() ? helpers.splitH2(entry.html) : [];
  const h2 = new Set(parts.map((p) => p.id).filter(Boolean));
  const blocks = ordered(d.blocks, { service, home, first: parts.find((p) => p.id)?.id });
  const band = (b: Block) => <BandBlock key={`block-${blocks.indexOf(b)}`} site={site} entry={entry} block={b} band={next(ownBand(b))} side={isSplit(b) ? turn() : undefined} custom={custom} />;
  const inSection = (b: Block) => Boolean(b.after && h2.has(b.after));

  for (const b of blocks.filter((b) => b.after === 'hero' && !h2.has('hero'))) out.push(band(b));

  if (parts.length) {
    const panel = entry.kind === 'service' || entry.data.panel;
    const gallery = parts.some((p) => p.id === 'photos');
    // A run of sections ends after one with a band-level block placed after it: the band, then the body goes on.
    const breaks = (id: string) => blocks.filter((b) => inSection(b) && b.after === id && !inBody(b));
    let run: typeof parts = [];
    let first = true;
    const flush = () => {
      if (!run.length) return;
      const body = <Body site={site} entry={entry} parts={run} gallery={gallery} custom={custom} measure={!panel} />;
      const key = `body-${parts.indexOf(run[0])}`;
      const runBand = next(panel ? 'page' : undefined);
      if (panel) {
        const aside = first ? <CallPanel title={settings.panel.title} line={settings.panel.line} buttons={helpers.onDark(pageButtons)} email={business.email} /> : undefined;
        out.push(
          <ArticleLayout key={key} aside={aside} band={runBand === 'muted' ? 'muted' : 'page'}>
            {body}
          </ArticleLayout>,
        );
      } else {
        // No panel beside it: the words keep a reading measure, the blocks set among them the full width.
        out.push(
          <Section key={key} band={runBand}>
            {body}
          </Section>,
        );
      }
      first = false;
      run = [];
    };
    // A service page opens with its pictured sections (after its opening words, in a reading column), each beside its
    // picture across the page, sides alternating; its words-only sections follow in a column beside the call panel.
    let top = entry.kind === 'service' && !gallery && d.photos.length > 0;
    for (const part of parts) {
      const mine = top && part.id ? d.photos.filter((ph) => ph.section === part.id) : [];
      if (top && !part.id) {
        out.push(
          <Section key="intro" band={next()}>
            <div className="max-w-measure-wide">
              <Prose html={helpers.prose(part.html)} />
            </div>
          </Section>,
        );
      } else if (mine.length) {
        flush();
        // A captioned pair (a before and an after) stands together beside the words.
        const paired = mine.length === 2 && mine.every((ph) => ph.caption);
        const [shown, ...more] = paired ? [mine[0]] : mine;
        const inline = blocks.filter((b) => b.after === part.id && inBody(b));
        out.push(
          <Section key={`split-${part.id}`} band={next()}>
            <ProseSplit
              html={helpers.prose(part.html)}
              picture={helpers.smallPic(shown.file, shown.alt)}
              focus={shown.focus}
              side={turn()}
              pair={paired ? mine.map((ph) => ({ picture: helpers.smallPic(ph.file, ph.alt), caption: ph.caption! })) : undefined}
            >
              {more.length > 0 && (
                <div className="mt-l">
                  <PhotoGrid photos={more.map((ph) => helpers.tile(ph.file, ph.alt, { focus: ph.focus }))} narrow />
                </div>
              )}
              {inline.map((b, j) => (
                <div key={j} className="mt-l">
                  <InlineBlock site={site} entry={entry} block={b} custom={custom} />
                </div>
              ))}
            </ProseSplit>
          </Section>,
        );
      } else {
        top = false;
        run.push(part);
      }
      const after = part.id ? breaks(part.id) : [];
      if (after.length) {
        flush();
        for (const b of after) out.push(band(b));
      }
    }
    flush();
  }

  for (const b of blocks.filter((b) => !b.after)) out.push(band(b));

  const faqs = helpers.faqItems(d.faqs);
  const placed = d.blocks.some((b) => b.type === 'faqs' && !b.items);
  if (faqs.length && !placed) out.push(<FaqBand key="faqs" id="faqs" title={d.faqsTitle ?? 'Common questions'} items={faqs} band={next() === 'muted' ? 'muted' : 'page'} pageId={webPageId(url)} />);
  const related = home ? null : site.relatedBlock(d.path);
  if (related) out.push(<RelatedPages key="related" slug={site.slug} block={related} band={next()} heading={false} />);

  const enquiryTitle =
    enquiry && enquiry.title ? enquiry.title : service ? `Ask us about ${asTopic(entry.data.menuLabel)}` : settings.enquiry.title;
  const badges = enquiryBadges(site, entry);

  return (
    <>
      <StructuredDataScript structuredData={markup.length === 1 ? markup[0] : markup} />
      {hero}
      {out}
      {enquiry !== false && (
        <EnquiryBand
          business={business}
          id={enquiryId}
          title={enquiryTitle}
          text={helpers.keepPhone((enquiry && enquiry.text) || settings.enquiry.text)}
          heading={false}
          note={site.enquiryNote}
          pageAction={own}
          defaultValues={d.formDefaults}
          badges={badges && <BadgeRow badges={badgeList(site, badges.items)} label={badges.label} onDark />}
        />
      )}
      {/* A site with a chat floats its chat button instead (ChatButton). */}
      {!business.chat && <FloatingAction {...(own ?? mainAction(business, form))} />}
    </>
  );
}
