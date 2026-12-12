import Image from 'next/image';
import type { ReactNode } from 'react';

import Link from '@/components/common/Link';
import { Kicker } from '@/components/site/Kicker';
import { focusRingClassName } from '@/lib/controlState';
import { formatDateLong, type GuideCard, type GuideImage, type GuideRelated } from '@/lib/guide';
import { cn } from '@/lib/utils';

function Picture({ image, icon }: { image: GuideImage; icon: ReactNode }) {
  if (image) {
    return (
      <Image
        src={image.src}
        alt=""
        width={1536}
        height={1024}
        sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
        className="aspect-[3/2] h-auto w-full rounded-md border border-border-default object-cover"
      />
    );
  }
  return (
    <span aria-hidden="true" className="flex aspect-[3/2] w-full items-center justify-center rounded-md border border-border-default bg-surface-tint">
      {icon}
    </span>
  );
}

/**
 * The related block an article ends on, as cards: a picture over each, and an article's date and reading time. An
 * article among the links is shown as its card, with its picture; another page shows the link's own picture, if it
 * has one, else the plain card with `icon`. The links are the site's related plan for the page (related.ts).
 */
export function GuideCards({ related, guides, icon }: { related: GuideRelated | null; guides: readonly GuideCard[]; icon: ReactNode }) {
  if (!related || related.links.length === 0) return null;
  const byHref = new Map(guides.map((guide) => [guide.href, guide]));

  return (
    <nav className="bg-surface-page" aria-labelledby="related-pages-title">
      <div className="site-shell py-section">
        <div className="mb-s">
          <Kicker>{related.kicker}</Kicker>
        </div>
        <h2 id="related-pages-title" className="m-0 text-title tracking-[-0.04em]">
          {related.title}
        </h2>
        <ul className="m-0 mt-xl grid list-none grid-cols-1 gap-l p-0 sm:grid-cols-2 lg:grid-cols-4">
          {related.links.map((link) => {
            const guide = byHref.get(link.href);
            return (
              <li key={link.href} className="flex">
                <Link href={link.href} className={cn('group flex flex-1 flex-col gap-s rounded-md no-underline', focusRingClassName)}>
                  <Picture image={guide?.image ?? link.image ?? null} icon={icon} />
                  {/* A page with no date keeps the line empty, so every card's title starts level. */}
                  {guide ? (
                    <span className="text-body-sm text-text-muted">
                      {guide.date && (
                        <>
                          <time dateTime={guide.date}>{formatDateLong(guide.date)}</time>
                          {' · '}
                        </>
                      )}
                      {guide.readMinutes} min read
                    </span>
                  ) : (
                    <span aria-hidden="true" className="text-body-sm">
                      &nbsp;
                    </span>
                  )}
                  <span className="text-lead leading-snug font-strong text-text-primary transition-colors group-hover:text-text-action">{guide?.title ?? link.label}</span>
                  {!guide && <span className="text-body-sm leading-snug text-text-muted">{link.line}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
