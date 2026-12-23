import React from 'react';
import Link from '@/components/common/Link';
import type { FaqItem } from '@/types/FaqItem';
import { outside } from '@/lib/outside';

/** The answer string is untouched: it feeds `FAQPage` schema. A phrase that's missing leaves plain text. */
export function renderFaqAnswer(faq: FaqItem): React.ReactNode {
  const { answer, links } = faq;
  if (!links?.length) return answer;

  const ranges: { start: number; end: number; href: string }[] = [];
  const lower = answer.toLowerCase();
  for (const { phrase, href } of links) {
    const start = lower.indexOf(phrase.toLowerCase());
    if (start === -1) continue;
    const end = start + phrase.length;
    if (ranges.some((r) => start < r.end && end > r.start)) continue;
    ranges.push({ start, end, href });
  }
  if (!ranges.length) return answer;
  ranges.sort((a, b) => a.start - b.start);

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const { start, end, href } of ranges) {
    if (start > cursor) parts.push(answer.slice(cursor, start));
    parts.push(
      // Not the href: Next.js writes the key into the page, and Google crawls a path-like string as a link.
      <Link
        key={`faq-link-${start}`}
        href={href}
        className="text-text-action underline underline-offset-[3px] hover:opacity-70"
        {...outside(href)}
      >
        {answer.slice(start, end)}
      </Link>,
    );
    cursor = end;
  }
  if (cursor < answer.length) parts.push(answer.slice(cursor));
  return parts;
}
