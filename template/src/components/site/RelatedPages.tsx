import Image from 'next/image';
import Link from '@/components/common/Link';

import { HEADING_FACE, Section, SectionHeading, type Band } from '@/components/site/sections';
import { focusStyle } from '@/lib/photo-shape';
import type { RelatedBlock } from '@/lib/related';
import { siteHref } from '@/lib/paths';
import { cn } from '@/lib/utils';

/**
 * Pictures show only when every card has one: a bare card beside photo cards is a tall empty box. On a phone each card
 * is a row, photo beside words, so four cards take about a screen.
 */
export function RelatedPages({
  slug,
  block,
  band = 'muted',
  heading = true,
}: {
  slug: string;
  block: RelatedBlock;
  band?: Band;
  /** False: titles as labels, not h2 and h3s, as the block closes every content page and its pinned cards repeat. */
  heading?: boolean;
}) {
  if (!block.pages.length) return null;
  const CardTitle = heading ? 'h3' : 'p';
  const pictures = block.pages.every((page) => page.image);
  return (
    <Section band={band}>
      <SectionHeading eyebrow={block.kicker} title={block.title} heading={heading} />
      <ul className={cn('m-0 grid list-none gap-m p-0 sm:grid-cols-2 sm:gap-l', block.pages.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4')}>
        {block.pages.map((page) => (
          <li key={page.path} className="flex">
            <Link
              href={siteHref(slug, page.path)}
              className="group flex w-full flex-row overflow-hidden rounded-lg sm:flex-col bg-surface-page shadow-s transition-[box-shadow,transform] duration-200 hover:-translate-y-3xs hover:shadow-m"
            >
              {pictures && page.image && (
                <Image
                  src={page.image.src}
                  alt={page.image.alt}
                  width={480}
                  height={320}
                  sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 33vw"
                  style={focusStyle(page.image.focus)}
                  className="w-1/3 shrink-0 bg-surface-muted object-cover sm:aspect-[3/2] sm:w-full"
                />
              )}
              <div className="flex flex-1 flex-col gap-xs p-m sm:p-l">
                <CardTitle className={cn('m-0 text-lead leading-snug font-heavy text-text-primary group-hover:text-text-action', !heading && HEADING_FACE)}>
                  {page.title}
                </CardTitle>
                <p className="m-0 text-body text-text-muted">{page.line}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
