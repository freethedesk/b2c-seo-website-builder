import Image from 'next/image';
import type { CSSProperties, ReactNode } from 'react';

import Link from '@/components/common/Link';
import { GuideAuthorBio, GuideByline } from '@/components/guides/GuideAuthor';
import { GuideContents } from '@/components/guides/GuideContents';
import { GuideTrail, type GuideTrailStep } from '@/components/guides/GuideTrail';
import { formatDateLong, shownDate, type GuideAuthor, type GuideImage, type GuidePage } from '@/lib/guide';

/** The hero's picture: the article's own, or, on wide screens, the plain card with a mark until it has one. */
function GuidePicture({ image, style, placeholder }: { image: GuideImage; style?: CSSProperties; placeholder: ReactNode }) {
  if (image) {
    return (
      <Image
        src={image.src}
        alt={image.alt}
        width={1536}
        height={1024}
        preload
        fetchPriority="high"
        sizes="(min-width: 1024px) 45vw, 100vw"
        style={style}
        className="aspect-[3/2] h-auto w-full rounded-lg border border-border-default object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      // Wide screens only: on a phone it was a screen of empty box above the text.
      className="hidden aspect-[3/2] w-full items-center justify-center rounded-lg border border-border-default bg-surface-page lg:flex"
    >
      {placeholder}
    </span>
  );
}

/**
 * An article: the heading, its tag, date, reading time and author beside its picture; then the standfirst, "The short
 * answer", the sections listed beside the text, the body, who wrote it, and a link back to the list.
 *
 * From the composition (ArticlePage.tsx): the trail, the `tag` (the post's own category; none, no label), the
 * `placeholder` mark for an article with no picture, the back link, and `children`, the body itself. The related cards
 * (`GuideCards`) and the closing enquiry band follow this.
 */
export function GuideArticle({
  guide,
  author,
  trail,
  tag,
  imageStyle,
  placeholder,
  backLink,
  children,
}: {
  guide: GuidePage;
  author: GuideAuthor;
  trail: readonly GuideTrailStep[];
  tag?: string;
  /** The hero photo's focus (`focusStyle`), where the page sets one. */
  imageStyle?: CSSProperties;
  placeholder: ReactNode;
  backLink?: { href: string; label: string };
  children: ReactNode;
}) {
  // A date only where the post states one: the update, marked as such, else the publication.
  const date = shownDate(guide);
  const updated = Boolean(guide.updated && guide.published && guide.updated !== guide.published);

  return (
    <>
      <section data-area="hero" className="bg-surface-tint">
        <div className="site-shell grid gap-2xl pt-xl pb-section lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center lg:pt-section">
          <div>
            <GuideTrail trail={trail} />
            <h1 className="m-0 text-title leading-[1.08] font-heavy tracking-(--site-heading-tracking) text-text-primary sm:text-display">{guide.heading}</h1>
            <p className="m-0 mt-l flex flex-wrap items-center gap-x-s gap-y-xs text-body-sm text-text-muted">
              {tag && <span className="rounded-xs border border-border-default bg-surface-page px-xs py-3xs font-strong text-text-action">{tag}</span>}
              {date && (
                <>
                  <span>
                    {updated ? 'Updated ' : ''}
                    <time dateTime={date}>{formatDateLong(date)}</time>
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>{guide.readMinutes} min read</span>
            </p>
            <GuideByline author={author} />
          </div>
          <GuidePicture image={guide.image} style={imageStyle} placeholder={placeholder} />
        </div>
      </section>

      <section className="bg-surface-page py-section">
        <div className="site-shell grid gap-xl lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-2xl">
          <aside className="lg:order-none">
            <div className="lg:sticky lg:top-[calc(var(--header-height-lg)+var(--space-l))]">
              <GuideContents sections={guide.sections} />
            </div>
          </aside>
          <div className="min-w-0 max-w-measure-wide">
            <p className="m-0 text-lead leading-relaxed font-strong text-text-primary">{guide.excerpt}</p>
            {guide.takeaways.length > 0 && (
              <div className="mt-xl rounded-md border-2 border-action-primary p-l sm:p-xl">
                <p className="m-0 text-label font-heavy tracking-label text-text-action uppercase">The short answer</p>
                <ul className="m-0 mt-s flex list-none flex-col gap-s p-0">
                  {guide.takeaways.map((point) => (
                    <li key={point} className="flex gap-s text-body leading-relaxed text-text-secondary">
                      <span aria-hidden="true" className="mt-xs size-[8px] shrink-0 rounded-circle bg-action-primary" />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <article className="mt-xl">{children}</article>
            <GuideAuthorBio author={author} />
            {backLink && (
              <div className="mt-2xl border-t border-border-default pt-xl">
                <Link href={backLink.href} className="text-body font-strong text-text-action hover:underline">
                  {backLink.label}
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
