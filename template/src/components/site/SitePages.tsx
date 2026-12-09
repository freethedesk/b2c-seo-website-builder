import fs from 'node:fs';
import path from 'node:path';

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import StructuredDataScript from '@/components/seo/StructuredDataScript';
import { BusinessFooter } from '@/components/site/BusinessFooter';
import { FooterSignup } from '@/components/site/FooterSignup';
import { BusinessHeader } from '@/components/site/BusinessHeader';
import { ChatButton } from '@/components/site/ChatButton';
import { EnquiryBand, EnquiryCard, asTopic } from '@/components/site/EnquiryBand';
import { FaqBand } from '@/components/site/FaqBand';
import { InfoBar } from '@/components/site/InfoBar';
import { Measure } from '@/components/site/Measure';
import { MobileActionBar } from '@/components/site/MobileActionBar';
import { RelatedPages } from '@/components/site/RelatedPages';
import { ReviewCarousel } from '@/components/site/ReviewCarousel';
import {
  CallPanel,
  ContactLines,
  ContactSplit,
  MapSplit,
  MoreLink,
  PhotoGrid,
  PickerTiles,
  ServiceCards,
  SocialLinks,
  SplitText,
  Steps,
  type ContactLine,
  type PageCard,
} from '@/components/site/blocks';
import { HomeHero, InnerHero } from '@/components/site/heroes';
import { ArticleLayout, Prose } from '@/components/site/pages';
import { Section, SectionHeading, type Band } from '@/components/site/sections';
import { AccountForm, CartView, WishListView, type Reach } from '@/components/site/ShopLists';
import { bookingLink } from '@/lib/business';
import type { Block, ContentEntry, Site, Detail } from '@/lib/site-content';
import type { PhotoTile } from '@/lib/site-helpers';
import { reviewDisplay } from '@/lib/reviews';
import { breadcrumbSchema, businessSchema, liveUrl, websiteSchema } from '@/lib/schema';
import { cn } from '@/lib/utils';

/**
 * The assembly of every page: the layout (`SiteLayout`), the home route (`homeRoute`) and every other page
 * (`contentRoutes`), drawn from the site's content contract (lib/site-content.ts). The app folder holds only thin
 * wrappers that call these, its theme.css and its fonts. A one-off component (the exception, docs/components.md) is
 * passed by name in `custom` and placed by a `{ type: custom, name }` block.
 */

/** One-off components by name, each drawn where a page's `custom` block names it. */
export type CustomBlocks = Record<string, (props: { site: Site; entry: ContentEntry }) => ReactNode>;

/* ------------------------------------------------------------------------------------------------ layout */

/** The layout's metadata: the business's name as the default title, its favicon. */
export function siteLayoutMetadata(site: Site): Metadata {
  const fallback = '/favicon.png';
  const icon = site.settings.favicon ?? (fs.existsSync(path.join(process.cwd(), 'public', fallback)) ? fallback : undefined);
  return { title: { default: site.business.name, template: '%s' }, ...(icon ? { icons: { icon } } : {}) };
}

/**
 * Every page's frame: the info bar, header, footer, the phone's action bar and the business markup.
 * `fonts` are the site's next/font objects (declared in its layout.tsx, as next/font requires): their variables are
 * what its theme.css reads.
 */
export function SiteLayout({ site, fonts = [], children }: { site: Site; fonts?: { variable: string }[]; children: ReactNode }) {
  const { business, settings } = site;
  const social = settings.footer.social
    ? Object.entries(business.social ?? {})
        .filter(([, href]) => href)
        .map(([name, href]) => ({ label: SOCIAL[name] ?? name, href: href! }))
    : [];
  const extra = settings.schema;
  const booking = bookingLink(business);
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
        extra={social.length ? <SocialLinks links={social} /> : undefined}
        lead={
          settings.footer.signup ? (
            // The words only. Going live also passes `post={settings.footer.signup.send}`.
            <FooterSignup
              title={settings.footer.signup.title}
              text={settings.footer.signup.text}
              label={settings.footer.signup.label}
              button={settings.footer.signup.button}
            />
          ) : undefined
        }
      />
      <MobileActionBar business={business} />
      {business.chat && <ChatButton business={{ chat: business.chat, name: business.name, phone: business.phone, phoneHref: business.phoneHref, email: business.email }} />}
      {business.live?.analyticsId && <Measure id={business.live.analyticsId} booking={booking?.external ? booking.href : undefined} />}
      <StructuredDataScript
        structuredData={businessSchema(business, {
          ...(extra?.logo ? { logo: liveUrl(business, extra.logo) } : {}),
          ...(extra?.image ? { image: liveUrl(business, extra.image) } : {}),
          // No published hours: the empty list is left out rather than sent empty.
          ...(business.hours.length ? {} : { openingHoursSpecification: undefined }),
          ...(extra?.areaServed ? { areaServed: extra.areaServed } : {}),
        })}
      />
    </div>
  );
}

const SOCIAL: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', x: 'X', linkedin: 'LinkedIn', tiktok: 'TikTok' };

/* ------------------------------------------------------------------------------------------------ routes */

/** A cart, wish list or account page holds nothing to find: it is never indexed, whatever the rest of the site is. */
const PRIVATE_BLOCKS = new Set(['cart', 'wishlist', 'account']);
export const isPrivatePage = (e: ContentEntry) => e.data.blocks.some((b) => PRIVATE_BLOCKS.has(b.type));

function metaFor(site: Site, e: ContentEntry): Metadata {
  return {
    title: e.data.metaTitle,
    description: e.data.metaDescription,
    alternates: { canonical: site.helpers.canonical(e.data.path) },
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

/**
 * Every other page, at its live path, for app/[...path]/page.tsx (with `export const dynamicParams = false`
 * there: only these paths are built). A .html path exports as a folder that scripts/html-pages.mjs turns into the file.
 */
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

/* ------------------------------------------------------------------------------------------------ the page */

/** The bands under the hero alternate page and muted, from page (the hero is muted), unless a block names its band. */
function bander() {
  let last: Band = 'muted';
  return (explicit?: Band): Band => {
    last = explicit ?? (last === 'page' ? 'muted' : 'page');
    return last;
  };
}

/** A contact line from the contract: a written value, or the phone, email or a social page from business.ts. */
/** Who a shop's checkout and sign-in send the visitor to instead: the phone, and the store where customers walk in. */
export function reachOf(site: Site): Reach {
  const { business } = site;
  const walkIn = business.bookingAction?.icon === 'pin' && business.address.street;
  return { name: business.name, phone: business.phone, phoneHref: business.phoneHref, ...(walkIn ? { visit: `${business.address.street}, ${business.address.suburb}` } : {}) };
}

function contactLine(site: Site, d: Detail): ContactLine {
  const { business } = site;
  if (d.key === 'phone') return { label: d.label, value: business.phone, href: business.phoneHref };
  if (d.key === 'email') {
    if (!business.email) throw new Error(`${site.slug}: a contact line wants the email; business.ts has none`);
    return { label: d.label, value: business.email, href: `mailto:${business.email}` };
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

/** Cards to pages by path: each page's own title, summary (or its lead's first sentence) and photo. */
function pageCards(site: Site, paths: string[]): PageCard[] {
  return paths.map((p) => {
    const e = site.at(p)!;
    const d = e.data;
    const text = e.kind === 'service' ? e.data.summary : (e.data.summary ?? d.lead);
    return { title: d.title, href: site.helpers.href(p), text, ...(d.image ? { image: site.helpers.smallPic(d.image, d.imageAlt) } : {}) };
  });
}

function photoTiles(site: Site, photos: Extract<Block, { type: 'photos' }>['photos']): PhotoTile[] {
  return photos.map((p) => {
    const ref = typeof p === 'string' ? { file: p } : p;
    const alt = ('alt' in ref && ref.alt) || site.alt(ref.file);
    return site.helpers.tile(ref.file, alt, { caption: 'caption' in ref ? ref.caption : undefined, to: 'href' in ref ? ref.href : undefined });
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

/** A block set inside the body, under a section (no band, no heading of its own unless it has a title). */
function InlineBlock({ site, entry, block, custom }: { site: Site; entry: ContentEntry; block: Block; custom: CustomBlocks }) {
  if (block.type === 'cards') {
    return <ServiceCards cards={pageCards(site, block.cards)} columns={block.columns ?? 3} fallback={site.business.logo} />;
  }
  if (block.type === 'photos') return <PhotoGrid photos={photoTiles(site, block.photos)} narrow />;
  if (block.type === 'custom') return <Custom site={site} entry={entry} name={block.name} custom={custom} />;
  return null;
}

function Custom({ site, entry, name, custom }: { site: Site; entry: ContentEntry; name: string; custom: CustomBlocks }) {
  const One = custom[name];
  if (!One) throw new Error(`${site.slug}${entry.data.path}: no custom block '${name}' passed to the route`);
  return <One site={site} entry={entry} />;
}

/**
 * The body: each h2 section in turn, its photos under it (frontmatter `photos[].section`) and any block placed
 * `after` it. A body with its own 'photos' section shows every photo there as one grid. `measure` keeps the words to
 * a reading measure, for a body with no panel beside it.
 */
function Body({ site, entry, custom, measure = false }: { site: Site; entry: ContentEntry; custom: CustomBlocks; measure?: boolean }) {
  const parts = site.helpers.splitH2(entry.html);
  const photos = entry.data.photos;
  const gallery = parts.some((p) => p.id === 'photos');
  const after = entry.data.blocks.filter((b) => 'after' in b && b.after);
  return (
    <>
      {parts.map((part, i) => {
        const mine = gallery ? (part.id === 'photos' ? photos : []) : photos.filter((ph) => ph.section === part.id && part.id);
        const blocks = after.filter((b) => 'after' in b && b.after === part.id && part.id);
        return (
          <div key={part.id || i} className={cn(i > 0 && 'mt-2xl')}>
            <div className={cn(measure && 'max-w-measure-wide')}>
              <Prose html={site.helpers.prose(part.html)} />
            </div>
            {mine.length > 0 && (
              <div className="mt-l">
                <PhotoGrid photos={mine.map((ph) => site.helpers.tile(ph.file, ph.alt))} narrow />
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

/** A band-level block. */
function BandBlock({ site, entry, block, band, custom }: { site: Site; entry: ContentEntry; block: Block; band: Band; custom: CustomBlocks }) {
  const { helpers, business } = site;
  switch (block.type) {
    case 'split':
      return (
        <Section id={block.id} band={band}>
          <SplitText
            heading={<SectionHeading title={block.title} />}
            paragraphs={block.paragraphs}
            image={helpers.smallPic(block.image, block.imageAlt)}
            link={block.link && { label: block.link.label, href: helpers.href(block.link.href) }}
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
          <ServiceCards cards={pageCards(site, block.cards)} columns={block.columns ?? 3} fallback={business.logo} />
          <MoreFrom site={site} link={block.link} />
        </Section>
      );
    case 'reviews':
      return (
        <div id={block.id} className="scroll-mt-(--header-height) lg:scroll-mt-(--header-height-lg)">
          <ReviewCarousel business={business} path={entry.data.path} heading={false} kicker={block.label} band={band === 'muted' ? 'muted' : 'page'} />
        </div>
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
          <PhotoGrid photos={photoTiles(site, block.photos)} />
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
    case 'faqs':
      return <FaqBand id={block.id} title={block.title} kicker={block.kicker} items={helpers.faqItems(block.items)} band={band === 'muted' ? 'muted' : 'page'} />;
    case 'contact':
      return (
        <Section band={band}>
          <ContactSplit
            id={block.id ?? 'enquiry'}
            title={block.title}
            text={block.text}
            form={<EnquiryCard business={business} id={`${block.id ?? 'enquiry'}-form`} title={block.formLabel} heading={false} note={site.enquiryNote} />}
            details={{ id: block.details.id, title: block.details.title, lines: block.details.lines.map((d) => contactLine(site, d)) }}
          />
        </Section>
      );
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
    case 'custom':
      return <Custom site={site} entry={entry} name={block.name} custom={custom} />;
  }
}

/** Any page: its hero, body, blocks, questions, related block and closing enquiry band. */
function PageView({ site, entry, custom }: { site: Site; entry: ContentEntry; custom: CustomBlocks }) {
  const { helpers, business, settings } = site;
  const d = entry.data;
  const home = d.path === '/';
  const service = entry.kind === 'service';
  const parent = service ? settings.services.crumb : undefined;
  const items = [...(home ? [] : [{ name: 'Home', path: '/' }]), ...(parent ? [parent] : []), ...(home ? [] : [{ name: d.title, path: d.path }])];
  const crumbs = items.map((i) => helpers.crumb(i.name, i.path));
  const markup: object[] = [];
  if (home) markup.push(websiteSchema(business));
  else markup.push(breadcrumbSchema(business, items.map((i) => ({ name: i.name, path: helpers.livePath(i.path) }))));
  if (service) {
    markup.push({
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: d.h1,
      serviceType: d.title,
      description: d.metaDescription,
      url: helpers.canonical(d.path),
      provider: { '@id': `${helpers.canonical('/')}#business` },
      ...(settings.services.area ? { areaServed: { '@type': 'City', name: settings.services.area } } : {}),
    });
  }
  // A button to the page it is on goes nowhere: the booking page's hero keeps Call alone.
  const here = helpers.href(d.path).replace(/\/+$/, '');
  const elsewhere = helpers.pageButtons.filter((b) => b.href.replace(/\/+$/, '') !== here);
  const buttons = entry.kind === 'page' && !entry.data.buttons ? undefined : elsewhere;
  const image = d.image ? helpers.pic(d.image, d.imageAlt) : undefined;
  const kicker = d.kicker ?? (service ? settings.services.kicker : undefined);

  let hero: ReactNode;
  if (home) {
    const visual = entry.kind === 'page' && entry.data.heroVisual ? <Custom site={site} entry={entry} name={entry.data.heroVisual} custom={custom} /> : undefined;
    if ((!image && !visual) || !kicker) throw new Error(`${site.slug}: home needs an image (or a heroVisual) and a kicker`);
    const reviews = entry.kind === 'page' && entry.data.rating ? reviewDisplay(business) : null;
    if (entry.kind === 'page' && entry.data.rating && !reviews?.rating) throw new Error(`${site.slug}: home asks for the rating, which lib/reviews.ts does not show`);
    hero = (
      <HomeHero
        eyebrow={kicker}
        title={d.h1}
        lead={d.lead}
        buttons={helpers.pageButtons}
        image={image}
        visual={visual}
        note={reviews?.rating ? { text: `${reviews.rating.toFixed(1)} on Google`, href: reviews.url, stars: true } : undefined}
      />
    );
  } else {
    hero = <InnerHero crumbs={crumbs} eyebrow={kicker} title={d.h1} lead={d.lead} buttons={buttons} image={image} />;
  }

  const next = bander();
  // The home page's reviews come straight after its hero, wherever its blocks list them.
  const lead = home ? d.blocks.find((b) => b.type === 'reviews') : undefined;
  const leadBand = lead ? next() : undefined;
  const panel = entry.kind === 'service' || entry.data.panel;
  let body: ReactNode = null;
  if (entry.html.trim()) {
    const band = next(panel ? 'page' : undefined);
    body = panel ? (
      <ArticleLayout aside={<CallPanel title={settings.panel.title} line={settings.panel.line} buttons={helpers.onDark(helpers.pageButtons)} email={business.email} />}>
        <Body site={site} entry={entry} custom={custom} />
      </ArticleLayout>
    ) : (
      <Section band={band}>
        {/* No panel beside it: the words keep a reading measure, the blocks set among them the full width. */}
        <Body site={site} entry={entry} custom={custom} measure />
      </Section>
    );
  }
  const bands = d.blocks.filter((b) => !('after' in b && b.after) && b !== lead);
  const faqs = helpers.faqItems(d.faqs);
  const related = home ? null : site.relatedBlock(d.path);
  const enquiry = d.enquiry;
  const enquiryTitle =
    enquiry && enquiry.title ? enquiry.title : service ? `Ask us about ${asTopic(entry.data.menuLabel)}` : settings.enquiry.title;

  return (
    <>
      <StructuredDataScript structuredData={markup.length === 1 ? markup[0] : markup} />
      {hero}
      {lead && leadBand && <BandBlock site={site} entry={entry} block={lead} band={leadBand} custom={custom} />}
      {body}
      {bands.map((b, i) => (
        <BandBlock key={`${b.type}-${i}`} site={site} entry={entry} block={b} band={next('band' in b ? b.band : undefined)} custom={custom} />
      ))}
      {faqs.length > 0 && <FaqBand id="faqs" title={d.faqsTitle ?? 'Common questions'} items={faqs} band={next() === 'muted' ? 'muted' : 'page'} />}
      {related && <RelatedPages slug={site.slug} block={related} band={next()} heading={false} />}
      {enquiry !== false && (
        <EnquiryBand
          business={business}
          id={(enquiry && enquiry.id) || settings.enquiry.id || 'enquiry'}
          title={enquiryTitle}
          text={helpers.keepPhone((enquiry && enquiry.text) || settings.enquiry.text)}
          heading={false}
          note={site.enquiryNote}
          defaultValues={d.formDefaults}
        />
      )}
    </>
  );
}
