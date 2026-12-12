import { guideAuthor } from '@/lib/author';
import { readMinutes, sectionId, shownDate, type GuideAuthor, type GuideCard, type GuidePage, type GuideSection } from '@/lib/guide';
import { firstSentence } from '@/lib/related';
import type { ArticleEntry, Site } from '@/lib/site-content';
import { plainText } from '@/lib/site-helpers';

/**
 * What the article layout reads from an article of the site beyond its frontmatter: the sections for the contents list
 * (each body h2, given an id where it has none), the reading time, its picture as served and its author.
 */

export interface GuideView extends GuidePage {
  html: string;
  author: GuideAuthor;
}

const bodyMinutes = (html: string) => readMinutes(plainText(html));

/** The card line: its summary, else the shorter first sentence of its lead and meta description. */
function excerptOf(entry: ArticleEntry): string {
  const d = entry.data;
  return d.summary ?? [d.lead, d.metaDescription].map(firstSentence).sort((a, b) => a.length - b.length)[0];
}

export function guideCard(site: Site, entry: ArticleEntry): GuideCard {
  const d = entry.data;
  return {
    href: site.helpers.href(d.path),
    title: d.title,
    excerpt: excerptOf(entry),
    date: shownDate({ published: d.published ?? null, updated: d.updated ?? null }),
    readMinutes: bodyMinutes(entry.html),
    image: d.image ? { src: site.helpers.asset(site.helpers.small(d.image)), alt: d.imageAlt } : null,
  };
}

/** Every article as a card, newest first. */
export function guideCards(site: Site): GuideCard[] {
  return site.articles().map((entry) => guideCard(site, entry));
}

export function guideView(site: Site, entry: ArticleEntry): GuideView {
  const d = entry.data;
  // Each section an anchor for the contents list: the writer's own id, else one made from its words.
  const sections: GuideSection[] = [];
  const used = new Set([...entry.html.matchAll(/<h2[^>]*\sid="([^"]+)"/g)].map((m) => m[1]));
  const html = entry.html.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/g, (whole, attrs: string, inner: string) => {
    const text = plainText(inner);
    const own = /\sid="([^"]+)"/.exec(attrs)?.[1];
    const id = own ?? sectionId(text, used);
    sections.push({ id, text });
    return own ? whole : `<h2${attrs} id="${id}">${inner}</h2>`;
  });
  const photo = d.author?.image ? site.helpers.asset(site.helpers.small(d.author.image)) : null;
  return {
    heading: d.h1,
    excerpt: d.lead,
    published: d.published ?? null,
    updated: d.updated ?? null,
    readMinutes: bodyMinutes(entry.html),
    image: d.image ? { src: site.helpers.asset(site.helpers.large(d.image)), alt: d.imageAlt } : null,
    sections,
    takeaways: d.takeaways,
    html,
    author: guideAuthor(site.business, d.author, photo),
  };
}
