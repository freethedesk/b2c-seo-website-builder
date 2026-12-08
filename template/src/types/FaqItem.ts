/* Component library, shared base. Not edited per site (docs/components.md). */
/** A link inside an FAQ answer: the first non-overlapping, case-insensitive match of `phrase` in `answer`. Dropped silently if the phrase is edited out. */
interface FaqLink {
  phrase: string;
  href: string;
}

export interface FaqItem {
  question: string;
  /** Plain text — the source of `FAQPage` structured data, which must not contain markup. */
  answer: string;
  links?: FaqLink[];
}
