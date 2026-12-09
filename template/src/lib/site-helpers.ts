import fs from 'node:fs';
import path from 'node:path';

import { marked } from 'marked';

import type { ButtonLink } from '@/components/site/sections';
import { bookingAction, bookingLink, type Business } from '@/lib/business';
import type { Focus } from '@/lib/photo-shape';
import { siteAsset, siteHref, prefixHtml } from '@/lib/paths';
import { liveUrl } from '@/lib/schema';
import type { FaqItem } from '@/types/FaqItem';

/**
 * The plumbing every page needs (canonical, href, crumb, asset, image sizes, keepPhone, the page buttons, the prose
 * clean-up), made once, for any business. `siteHelpers(business)` returns the set
 * for one site; the library's views call it, and a one-off component may too. Server only (it reads public/).
 */

/** A picture ready to draw: served path, alt and its true size. */
export interface Picture {
  src: string;
  alt: string;
  width: number;
  height: number;
}

/** A photo tile ready to draw: the picture (its 800-px copy) plus where it opens. */
export interface PhotoTile extends Picture {
  /** The full-size file, opened in a new tab (a gallery's lightbox job) when the tile links no page. */
  full: string;
  /** A label under the photo. */
  caption?: string;
  /** A page of the site the tile links, as the site serves it. */
  href?: string;
  /** The part of the photo the tile's frame keeps. */
  focus?: Focus;
}

export interface SiteOptions {
  /**
   * How a live path becomes its canonical URL's path, where the live site writes it differently from the rebuilt site's
   * route (a Wix site's slash-less '/contact'). Default: as written.
   */
  canonicalPath?: (p: string) => string;
  /** How a live path is written as a link inside the site (a Wix path given its trailing slash). Default: as written. */
  linkPath?: (p: string) => string;
}

const NBSP = String.fromCharCode(160);

/** Australian numbers as sites print them: mobiles, landlines with or without the area code's brackets, 13/1300/1800. */
const PHONE = /04\d\d \d\d\d \d\d\d|\(0\d\) ?\d{4} \d{4}|\b0\d \d{4} \d{4}|\b1[38]00 \d\d\d \d\d\d|\b13 \d\d \d\d\b/g;

/** A phone number kept on one line ('0491 570 110' never wraps mid-number on a phone): its spaces non-breaking. */
export function keepPhone(text: string): string {
  return text.replace(PHONE, (m) => m.replace(/ /g, NBSP));
}

/** A content image as writers name it, `/images/x.webp` or a bare `x.webp`, as its path in public/. */
export function imageFile(src: string): string {
  return src.startsWith('/') ? src : `/images/${src}`;
}

/** A rendered body split at each <h2, each part with its h2's id ('' for the part before the first). */
export function splitH2(html: string): { id: string; html: string }[] {
  return html
    .split(/(?=<h2[\s>])/)
    .filter((part) => part.trim())
    .map((part) => ({ id: part.match(/^<h2[^>]*\sid="([^"]+)"/)?.[1] ?? '', html: part }));
}

/** Plain text from a one-line html fragment, marked's entities decoded. */
export function plainText(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .trim();
}

/** 'Landscape design' as 'landscape design' for a sentence, unless it starts with an acronym ('AC servicing'). */
export function lowerFirst(text: string): string {
  return /^[A-Z][a-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

/** A file's width and height from its header: WebP (VP8, VP8L, VP8X), PNG or JPEG. */
function readSize(file: string): { width: number; height: number } | undefined {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) === 'RIFF') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (kind === 'VP8L') {
      const bits = b.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (kind === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    return undefined;
  }
  if (b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let at = 2;
    while (at < b.length) {
      const marker = b[at + 1];
      const length = b.readUInt16BE(at + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { width: b.readUInt16BE(at + 7), height: b.readUInt16BE(at + 5) };
      }
      at += 2 + length;
    }
  }
  return undefined;
}

/** The helpers for one site. */
export function siteHelpers(business: Business, options: SiteOptions = {}) {
  const S = business.slug;
  const PUBLIC = path.join(process.cwd(), 'public');
  const sizes = new Map<string, { width: number; height: number }>();
  const canonicalPath = options.canonicalPath ?? ((p: string) => p);
  const linkPath = options.linkPath ?? ((p: string) => p);

  /** A page's address as it is live: the business's domain and the live path. */
  function canonical(p: string): string {
    return liveUrl(business, canonicalPath(p));
  }

  /** A link to a page of the site, written as the live path. Outside links pass through. */
  function href(p: string): string {
    return siteHref(S, /^(https?:|mailto:|tel:|sms:|#)/.test(p) ? p : linkPath(p));
  }

  /** A trail entry. */
  function crumb(name: string, p: string) {
    return { name, path: href(p) };
  }

  /** A content image path as served. */
  function asset(src: string): string {
    return siteAsset(S, imageFile(src));
  }

  function exists(src: string): boolean {
    return fs.existsSync(path.join(PUBLIC, src.replace(/^\/+/, '')));
  }

  /** A file's own width and height, so next/image gets the true shape of every picture. A missing file fails the build. */
  function size(content: string): { width: number; height: number } {
    const src = imageFile(content);
    const hit = sizes.get(src);
    if (hit) return hit;
    const file = path.join(PUBLIC, src.replace(/^\/+/, ''));
    if (!fs.existsSync(file)) throw new Error(`${S}: no image ${src}`);
    const found = readSize(file);
    if (!found) throw new Error(`${S}: ${src} is not a WebP, PNG or JPEG`);
    sizes.set(src, found);
    return found;
  }

  /** A copy at one width (images/w800/<name>) where the pipeline made one; else the file itself. */
  function copy(content: string, folder: 'w800' | 'w1600'): string {
    const src = imageFile(content);
    const sized = src.replace(/^\/images\//, `/images/${folder}/`);
    return sized !== src && exists(sized) ? sized : src;
  }

  /** The 800-px copy of a photo, for tiles and cards; a photo of 800 px or less has none and is served as it is. */
  function small(content: string): string {
    return copy(content, 'w800');
  }

  /** A hero's file: its 1600-px copy where it has one. */
  function large(content: string): string {
    return copy(content, 'w1600');
  }

  /** A content picture ready to draw at full width (a hero). */
  function pic(src: string, alt: string): Picture {
    const l = large(src);
    return { src: asset(l), alt, ...size(l) };
  }

  /** The same picture from its 800-px copy (cards, tiles). */
  function smallPic(src: string, alt: string): Picture {
    const s = small(src);
    return { src: asset(s), alt, ...size(s) };
  }

  /** A photo tile: its 800-px copy, opening the full file, or a page of the site when `to` is given. */
  function tile(file: string, alt: string, extra: { caption?: string; to?: string; focus?: Focus } = {}): PhotoTile {
    return {
      ...smallPic(file, alt),
      full: asset(file),
      ...(extra.caption ? { caption: extra.caption } : {}),
      ...(extra.to ? { href: href(extra.to) } : {}),
      ...(extra.focus ? { focus: extra.focus } : {}),
    };
  }

  const action = bookingAction(business);
  const booking = bookingLink(business);
  /** The booking link and its words: the business's own system, or a page of the site (a contact page's form). */
  const quote = booking ? { href: booking.href, label: action.label, external: booking.external } : undefined;
  const callLabel = `Call ${business.phone}`;

  /**
   * The page's actions: Call and the booking link, the business's lead one filled (`bookingAction.callFirst` puts Call
   * first). A business with no booking link has Call alone.
   */
  const call: ButtonLink = { href: business.phoneHref, label: keepPhone(callLabel), icon: 'phone' };
  const book: ButtonLink | undefined = quote && { href: quote.href, label: quote.label, icon: action.icon, external: quote.external };
  const pageButtons: ButtonLink[] = !book
    ? [call]
    : action.callFirst
      ? [call, { ...book, kind: 'secondary' }]
      : [book, { ...call, kind: 'secondary' }];

  /** A page's own main action (its frontmatter's `action`) as a button: a page of the site, or a link that leaves it. */
  function ownAction(action: { label: string; href: string }): ButtonLink {
    const external = /^https?:/.test(action.href);
    return { href: external ? action.href : href(action.href), label: action.label, external };
  }

  /**
   * A page's buttons: with an action of its own, that one filled and first, then `pageButtons` outlined (less one
   * that goes to the same place); else `pageButtons`.
   */
  function buttonsFor(action?: { label: string; href: string }): ButtonLink[] {
    if (!action) return pageButtons;
    const own = ownAction(action);
    return [own, ...pageButtons.filter((b) => b.href !== own.href).map((b): ButtonLink => ({ ...b, kind: 'secondary' }))];
  }

  /** The same buttons on a dark panel. */
  function onDark(buttons: ButtonLink[]): ButtonLink[] {
    return buttons.map((b, i) => ({ ...b, kind: i === 0 ? 'onDarkPrimary' : 'onDark' }));
  }

  /**
   * A rendered Markdown body for the prose sheet: outside links in a new tab, an email's link text breakable at the @,
   * phone numbers kept whole.
   */
  function prose(html: string): string {
    return keepPhone(
      html
        .replace(/<a href="(https?:[^"]+)"/g, '<a href="$1" target="_blank" rel="nofollow noopener"')
        .replace(/>([a-z0-9.]+)@([a-z0-9.]+)</g, '>$1@<wbr>$2<'),
    );
  }

  /** A Markdown line from frontmatter as html for the prose sheet. */
  function md(text: string): string {
    return prose(prefixHtml(S, marked.parse(text, { async: false })));
  }

  /**
   * FAQ answers with the phone kept whole, and a writer's Markdown link ('More on [x](/y/#z).') turned into plain words
   * plus a FaqItem link on them, so the FAQPage text carries no markup and the band still links the page.
   */
  function faqItems(items: FaqItem[]): FaqItem[] {
    return items.map((f) => {
      const links: { phrase: string; href: string }[] = [];
      const answer = f.answer.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text: string, to: string) => {
        links.push({ phrase: text, href: href(to) });
        return text;
      });
      return { ...f, answer: keepPhone(answer), ...(links.length ? { links } : {}) };
    });
  }

  return {
    slug: S,
    business,
    /** A live path as the live site writes it (for markup): canonicalPath applied. */
    livePath: canonicalPath,
    canonical,
    href,
    crumb,
    asset,
    exists,
    size,
    small,
    large,
    pic,
    smallPic,
    tile,
    quote,
    callLabel,
    pageButtons,
    ownAction,
    buttonsFor,
    onDark,
    keepPhone,
    prose,
    md,
    faqItems,
    splitH2,
    plainText,
  };
}

export type SiteHelpers = ReturnType<typeof siteHelpers>;
