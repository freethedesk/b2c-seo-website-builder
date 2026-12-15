import { BookOpen } from 'lucide-react';

import { GuideArticle } from '@/components/guides/GuideArticle';
import { GuideCards } from '@/components/guides/GuideCards';
import { GuideIndex } from '@/components/guides/GuideIndex';
import StructuredDataScript from '@/components/seo/StructuredDataScript';
import { BadgeRow, PhotoGrid } from '@/components/site/blocks';
import { EnquiryBand } from '@/components/site/EnquiryBand';
import { FaqBand } from '@/components/site/FaqBand';
import { FloatingAction } from '@/components/site/FloatingAction';
import { Section, SectionHeading, type Band } from '@/components/site/sections';
import { authorSchema } from '@/lib/author';
import { mainAction } from '@/lib/business';
import type { GuideRelated } from '@/lib/guide';
import { guideCards, guideView } from '@/lib/guideView';
import { focusStyle } from '@/lib/photo-shape';
import { pageUpdated } from '@/lib/page-meta';
import { breadcrumbSchema, businessId, liveUrl, webPageId, webPageSchema } from '@/lib/schema';
import type { ArticleEntry, Block, Site } from '@/lib/site-content';
import { imageFile } from '@/lib/site-helpers';
import { cn } from '@/lib/utils';

/** The plain card's mark, for an article or a related page with no picture: an open book, pale, as the pictures are. */
const PLACEHOLDER = <BookOpen aria-hidden="true" className="size-[72px] text-text-action" strokeWidth={1.25} />;
const CARD_MARK = <BookOpen aria-hidden="true" className="size-[48px] text-text-action" strokeWidth={1.25} />;

/** The site's related plan for the page (related.ts), as the cards' links. */
function relatedLinks(site: Site, path: string): GuideRelated | null {
  const block = site.relatedBlock(path);
  if (!block) return null;
  return {
    kicker: block.kicker,
    title: block.title,
    links: block.pages.map((page) => ({ href: site.helpers.href(page.path), label: page.title, line: page.line, ...(page.image ? { image: page.image } : {}) })),
  };
}

/**
 * An article's page (`src/content/articles/`): the article layout, then its questions, the related cards and the closing
 * enquiry band. The trail runs Home, the page that lists the articles (its `articles` block), the article; the markup is a
 * BlogPosting whose `author` is the byline's own name, and the trail as a BreadcrumbList.
 */
export function ArticlePage({ site, entry }: { site: Site; entry: ArticleEntry }) {
  const { helpers, business, settings } = site;
  const d = entry.data;
  const guide = guideView(site, entry);
  const index = site.articleIndex();
  const items = [{ name: 'Home', path: '/' }, ...(index ? [{ name: index.data.title, path: index.data.path }] : []), { name: d.title, path: d.path }];
  const trail = items.map((item, at) => (at === items.length - 1 ? { label: item.name } : { href: helpers.href(item.path), label: item.name }));
  const canonical = helpers.canonical(d.path);
  const articleId = `${canonical}#article`;
  // The page's own nodes, joined by @id to the business and website the layout carries (lib/schema.ts).
  const markup = [
    webPageSchema(business, { url: canonical, name: d.metaTitle, description: d.metaDescription, updated: pageUpdated(entry), breadcrumb: true, mainEntity: articleId }),
    breadcrumbSchema(business, items.map((item) => ({ name: item.name, path: helpers.livePath(item.path) })), canonical),
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      '@id': articleId,
      headline: d.h1,
      description: d.metaDescription,
      url: canonical,
      mainEntityOfPage: { '@id': webPageId(canonical) },
      ...(d.image ? { image: liveUrl(business, imageFile(d.image)) } : {}),
      author: authorSchema(business, d.author),
      publisher: { '@id': businessId(business) },
      // The post's own dates, never the build's: none where it states none.
      ...(d.published ? { datePublished: d.published } : {}),
      ...(d.updated || d.published ? { dateModified: d.updated ?? d.published } : {}),
    },
  ];

  const parts = helpers.splitH2(guide.html);
  const faqs = helpers.faqItems(d.faqs);
  const enquiry = d.enquiry;
  const enquiryId = (enquiry && enquiry.id) || settings.enquiry.id || 'enquiry';
  const badges = settings.enquiry.badges;

  return (
    <>
      <StructuredDataScript structuredData={markup} />
      <GuideArticle
        guide={guide}
        author={guide.author}
        trail={trail}
        tag={d.tag}
        imageStyle={focusStyle(d.imageFocus)}
        placeholder={PLACEHOLDER}
        backLink={index ? { href: helpers.href(index.data.path), label: `← ${index.data.title}` } : undefined}
      >
        {parts.map((part, at) => {
          const photos = d.photos.filter((photo) => part.id && photo.section === part.id);
          return (
            <div key={part.id || at} className={cn(at > 0 && 'mt-2xl')}>
              <div className="prose-article prose-guide" dangerouslySetInnerHTML={{ __html: helpers.prose(part.html) }} />
              {photos.length > 0 && (
                <div className="mt-l">
                  <PhotoGrid photos={photos.map((photo) => helpers.tile(photo.file, photo.alt, { focus: photo.focus }))} narrow />
                </div>
              )}
            </div>
          );
        })}
      </GuideArticle>
      {faqs.length > 0 && <FaqBand id="faqs" title={d.faqsTitle ?? 'Common questions'} items={faqs} band="muted" pageId={webPageId(canonical)} />}
      <GuideCards related={relatedLinks(site, d.path)} guides={guideCards(site)} icon={CARD_MARK} />
      {enquiry !== false && (
        <EnquiryBand
          business={business}
          id={enquiryId}
          title={(enquiry && enquiry.title) || settings.enquiry.title}
          text={helpers.keepPhone((enquiry && enquiry.text) || settings.enquiry.text)}
          heading={false}
          note={site.enquiryNote}
          defaultValues={d.formDefaults}
          badges={badges && <BadgeRow badges={badges.items.map((b) => ({ src: helpers.asset(b.file), alt: b.alt, ...helpers.size(b.file), ...(b.href ? { href: b.href } : {}) }))} label={badges.label} onDark />}
        />
      )}
      {/* Where the article closes on its enquiry band, the floating button jumps to it. */}
      {!business.chat && <FloatingAction {...mainAction(business, enquiry !== false ? enquiryId : undefined)} />}
    </>
  );
}

/** The `articles` block: every article as a card, newest first, under the block's title. */
export function ArticlesBand({ site, block, band }: { site: Site; block: Extract<Block, { type: 'articles' }>; band: Band }) {
  return (
    <Section id={block.id} band={band}>
      {block.title && <SectionHeading title={block.title} lead={block.lead} />}
      <GuideIndex guides={guideCards(site)} />
    </Section>
  );
}
