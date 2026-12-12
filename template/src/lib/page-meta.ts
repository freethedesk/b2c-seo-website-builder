/**
 * What a page tells search engines and link previews beside its words: the date it last changed, its share image, and
 * the Open Graph and Twitter card tags. Every address is the live site's, as the canonical is.
 */
import fs from 'node:fs';
import path from 'node:path';

import type { Metadata } from 'next';

import type { Business } from '@/lib/business';
import { liveUrl, LOCALE } from '@/lib/schema';
import { imageFile } from '@/lib/site-helpers';
import { pathKey, type ContentEntry, type Site } from '@/lib/site-content';

/** Written before each build by scripts/page-dates.mjs: each page's text digest and the day that text last changed. */
export const DATES_FILE = path.join('src', 'content', 'dates.json');

let dates: Map<string, string> | undefined;

function loadDates(): Map<string, string> {
  if (dates) return dates;
  dates = new Map();
  const file = path.join(process.cwd(), DATES_FILE);
  if (!fs.existsSync(file)) return dates;
  const pages = (JSON.parse(fs.readFileSync(file, 'utf8')) as { pages?: Record<string, { updated?: string }> }).pages ?? {};
  for (const [p, row] of Object.entries(pages)) if (row.updated && /^\d{4}-\d{2}-\d{2}$/.test(row.updated)) dates.set(pathKey(p), row.updated);
  return dates;
}

/**
 * The day the page's own text last changed (YYYY-MM-DD), or undefined where no build has recorded one: never made up. An
 * article's is its original post's own date, or none: never the day it was rebuilt.
 */
export function pageUpdated(e: ContentEntry): string | undefined {
  if (e.kind === 'article') return e.data.updated ?? e.data.published;
  return loadDates().get(pathKey(e.data.path));
}

/** Where a page's share image is served: `/og/index.jpg` for home, `/og/services/gas-fitting.jpg` for the rest. */
export function shareImagePath(pagePath: string): string {
  const key = pathKey(pagePath);
  return `/og${key === '/' ? '/index' : key}.jpg`;
}

export const SHARE_WIDTH = 1200;
export const SHARE_HEIGHT = 630;

export function shareImageUrl(business: Business, pagePath: string): string {
  return liveUrl(business, shareImagePath(pagePath));
}

/** What scripts/share-images.mjs makes for each page: the hero photo cut to 1200x630, or a card with the title. */
export interface ShareImageJob {
  out: string;
  title: string;
  /** The hero photo in public/, its 1600-px copy where there is one. Absent: a card. */
  photo?: string;
  focus?: string;
}

export function shareImageJobs(site: Site): ShareImageJob[] {
  return site.entries().map((e) => {
    const d = e.data;
    const photo = d.image ? site.helpers.large(imageFile(d.image)) : undefined;
    return { out: shareImagePath(d.path), title: d.h1 || d.title, ...(photo ? { photo } : {}), ...(photo && d.imageFocus ? { focus: d.imageFocus } : {}) };
  });
}

/** Open Graph and Twitter card tags. A preview's point at the live address too, like its canonical. */
export function shareMetadata(site: Site, e: ContentEntry): Metadata {
  const d = e.data;
  const url = site.helpers.canonical(d.path);
  const image = { url: shareImageUrl(site.business, d.path), width: SHARE_WIDTH, height: SHARE_HEIGHT, alt: d.image && d.imageAlt ? d.imageAlt : d.title };
  // An article shares as one, with its post's own dates and the byline's name.
  const article = e.kind === 'article' ? e.data : undefined;
  return {
    openGraph: {
      ...(article
        ? {
            type: 'article',
            ...(article.published ? { publishedTime: article.published } : {}),
            ...(article.updated ? { modifiedTime: article.updated } : {}),
            authors: [article.author?.name ?? site.business.name],
          }
        : { type: 'website' }),
      url,
      title: d.metaTitle,
      description: d.metaDescription,
      siteName: site.business.name,
      locale: LOCALE,
      images: [image],
    },
    twitter: { card: 'summary_large_image', title: d.metaTitle, description: d.metaDescription, images: [image] },
  };
}
