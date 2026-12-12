import type { Business } from '@/lib/business';
import type { GuideAuthor } from '@/lib/guide';
import { businessId, liveUrl } from '@/lib/schema';

/**
 * Who wrote an article: a real person of the business, as the original post or the business names them, or else the
 * business itself. Never a made-up name. One source for the byline, the box at the article's end and the markup's
 * `author`, so the name a reader sees is the name a search engine reads.
 */
export interface ArticleAuthor {
  name: string;
  /** Their role at the business, in its words ("Owner and licensed plumber"). */
  role?: string;
  /** A square photo of them, as `/images/<file>`: the business's own photo of this person. */
  image?: string;
  /** A few sentences about them, from the business's own words. */
  bio?: string;
  /** Their own profile page, as the original links it. */
  url?: string;
}

/** The author as the layout draws them: `photo` already served (`helpers.asset`). */
export function guideAuthor(business: Business, author: ArticleAuthor | undefined, photo: string | null): GuideAuthor {
  if (!author) return { name: business.name, person: false, role: null, bio: null, photo: null };
  return { name: author.name, person: true, role: author.role ?? null, bio: author.bio ?? null, photo };
}

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'author';

/**
 * The Article markup's `author`: a Person with the byline's name, working for the business; or, where the business
 * wrote it, the business by its `@id`, so the two are one entity.
 */
export function authorSchema(business: Business, author: ArticleAuthor | undefined): object {
  const home = liveUrl(business, '/');
  if (!author) return { '@type': 'Organization', '@id': businessId(business), name: business.name, url: home };
  return {
    '@type': 'Person',
    '@id': `${home}#author-${slug(author.name)}`,
    name: author.name,
    ...(author.role ? { jobTitle: author.role } : {}),
    ...(author.url ? { url: author.url } : {}),
    ...(author.image ? { image: liveUrl(business, author.image) } : {}),
    worksFor: { '@id': businessId(business) },
  };
}
