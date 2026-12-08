import StructuredDataScript from '@/components/seo/StructuredDataScript';
import { renderFaqAnswer } from '@/components/marketing/renderFaqAnswer';
import { Kicker } from '@/components/site/Kicker';
import { focusRingClassName } from '@/lib/controlState';
import { cn } from '@/lib/utils';
import type { FaqItem } from '@/types/FaqItem';

/**
 * The questions band for a site: the heading at section size beside the questions, the first one open. The
 * heading is quiet on purpose: hero size in the heaviest weight is a voice of its own rather than the business's.
 * The markup is details elements, the FAQPage data and in-answer links.
 */
export function FaqBand({
  title,
  kicker = 'Common questions',
  items,
  band = 'muted',
  emitSchema = true,
  id,
}: {
  title: string;
  kicker?: string;
  items: FaqItem[];
  band?: 'page' | 'muted';
  emitSchema?: boolean;
  /** An anchor for the band, where a page links to one group of its questions (#cost). */
  id?: string;
}) {
  if (!items.length) return null;
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
  return (
    <section id={id} className={cn('py-section', band === 'muted' ? 'bg-surface-muted' : 'bg-surface-page')}>
      {emitSchema && <StructuredDataScript structuredData={schema} />}
      <div className="site-shell grid gap-xl lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-split">
        <div>
          <div className="mb-s">
            <Kicker>{kicker}</Kicker>
          </div>
          <h2 className="m-0 text-title leading-tight font-heavy tracking-(--site-heading-tracking) text-text-primary">{title}</h2>
        </div>
        <div className="border-t border-border-default">
          {items.map((item, i) => (
            <details key={item.question} open={i === 0} className="group border-b border-border-default">
              <summary
                className={cn(
                  'flex cursor-pointer list-none items-center justify-between gap-m py-ml text-lead font-strong text-text-primary marker:hidden [&::-webkit-details-marker]:hidden',
                  focusRingClassName,
                )}
              >
                {item.question}
                <span aria-hidden="true" className="text-title-sm leading-none font-normal text-accent transition-transform duration-200 group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-0 mb-ml max-w-measure-wide text-body text-text-secondary">{renderFaqAnswer(item)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
