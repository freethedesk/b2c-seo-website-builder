/** The first case-insensitive match of `phrase` in `answer` becomes a link; dropped if the phrase is edited out. */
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
