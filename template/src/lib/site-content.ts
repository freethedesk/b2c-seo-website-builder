import { z } from 'zod';

import type { NavItem } from '@/components/layout/navigation';
import type { Business } from '@/lib/business';
import { loadCollection, type Entry } from '@/lib/content';
import { MEASUREMENT_ID } from '@/lib/measure';
import { focusSchema, shapeSchema } from '@/lib/photo-shape';
import { imageFile, siteHelpers, splitH2, type SiteOptions } from '@/lib/site-helpers';
import { firstSentence, relatedFor, type RelatedBlock, type RelatedPage, type RelatedPlan } from '@/lib/related';
import type { FaqItem } from '@/types/FaqItem';

/**
 * The content contract: what a site's `src/content/` gives the library, typed and checked at build time, so the
 * app folder is only thin wrappers (`components/site/SitePages.tsx`). A site provides:
 *
 * - `business.ts`: `business` (`Business`, lib/business.ts): every fact, the enquiry form, the reviews.
 * - `related.ts`: `related` (`RelatedSettings`): each page's related cards and the topic that names it.
 * - `data.ts`: `settings` (`SiteSettings`: nav, footer, info bar, template labels) and
 *   `export const site = defineSite({ business, settings, related })`, which the wrappers import.
 * - `pages/*.md` (`pageSchema`: home and the fixed pages, any number) and `services/*.md` (`serviceSchema`), each at
 *   its live path (`path`), its frontmatter strict: a key nothing reads fails the build.
 *
 * A page is drawn in the order its frontmatter gives, which is the plan's: its hero, its Markdown body (beside the call
 * panel, or plain), then its `blocks` in order, each band alternating page and muted unless it names its `band`, then
 * its questions, the related block and the closing enquiry band. Any block may name a place instead: `after: <h2 id>`
 * puts it under that body section (inside the body's column where it fits there, else the body breaks around it), and
 * `after: hero` straight under the hero. A `faqs` block with no `items` is where the page's own questions go.
 */

/* ------------------------------------------------------------------------------------------------ frontmatter */

const faq = z
  .object({ q: z.string(), a: z.string() })
  .strict()
  .transform((f): FaqItem => ({ question: f.q, answer: f.a }));
const link = z.object({ label: z.string(), href: z.string() }).strict();
/** A live path: '/', '/paving.html', '/about-us/', '/contact'. */
const livePath = z.string().regex(/^\/[A-Za-z0-9_./-]*$/, 'a live path');
/** A live path, maybe with an id ('/paving.html#pool-surrounds'). */
const anchored = z.string().regex(/^\/[A-Za-z0-9_./-]*(#[A-Za-z0-9_-]+)?$/, 'a live path, maybe with an id');
const band = z.enum(['page', 'muted']);
/** What half of a phone's width holds of a button's words, with no icon. */
const BAR_LABEL = 16;
/** A photo under the body section (h2 id) it illustrates; `focus`, the part its tile keeps. */
const sectionPhoto = z.object({ file: z.string(), alt: z.string(), section: z.string(), focus: focusSchema.optional() }).strict();

/** A contact line: a written `value` (with `href` to link it: a second number's tel:), or a fact of business.ts by `key`. */
export const detailSchema = z
  .object({
    label: z.string(),
    key: z.enum(['phone', 'email', 'facebook', 'instagram', 'youtube', 'linkedin', 'x', 'tiktok']).optional(),
    value: z.string().optional(),
    href: z.string().optional(),
  })
  .strict()
  .refine((d) => Boolean(d.value) !== Boolean(d.key), 'a detail has a value or a key, not both');
export type Detail = z.infer<typeof detailSchema>;

/** A photo by file (its alt from the site's `alts`), or with its own alt, a caption, a page it links and its focus. */
const photoRef = z.union([
  z.string(),
  z.object({ file: z.string(), alt: z.string().optional(), caption: z.string().optional(), href: anchored.optional(), focus: focusSchema.optional() }).strict(),
]);

/** Every block: an id for #links, its band, and its place (`after` a body section's h2 id, or `hero`). */
const at = { id: z.string().optional(), band: band.optional(), after: z.string().optional() };

/** The most a person's `line` holds: one short line on a card. */
export const PERSON_LINE = 120;

/**
 * A person: their name, role, photo, and one short `line` (a card) or a `bio` (Markdown, so the checks read it as
 * the page's words).
 */
const person = z
  .object({
    name: z.string(),
    role: z.string().optional(),
    image: z.string().optional(),
    imageAlt: z.string().optional(),
    focus: focusSchema.optional(),
    line: z.string().max(PERSON_LINE, `one short line: ${PERSON_LINE} characters at most, or a bio`).optional(),
    bio: z.string().optional(),
  })
  .strict()
  .refine((p) => !p.image || Boolean(p.imageAlt?.trim()), 'a person with a photo has an imageAlt')
  .refine((p) => !(p.line && p.bio), 'a person has a line or a bio, not both');

/** A small logo (a membership, a health fund, an award): its file, its alt, and the issuer's page it may link. */
export const badgeSchema = z
  .object({ file: z.string(), alt: z.string().min(1), href: z.string().regex(/^https?:\/\//, 'an address outside the site').optional() })
  .strict();
export type BadgeItem = z.infer<typeof badgeSchema>;

/** A place a business serves: its name, or its name and a page of the site about it. */
const place = z.union([z.string(), z.object({ name: z.string(), href: anchored }).strict()]);

export const blockSchema = z.discriminatedUnion('type', [
  /** Words beside a photo: an h2, paragraphs, a link; the photo's frame (`shape`) and the part it keeps (`focus`). */
  z
    .object({
      type: z.literal('split'),
      ...at,
      title: z.string(),
      paragraphs: z.array(z.string()),
      image: z.string(),
      imageAlt: z.string(),
      shape: shapeSchema.optional(),
      focus: focusSchema.optional(),
      link: link.optional(),
    })
    .strict(),
  /** Needs in the customer's words, each a tile to its page. */
  z.object({ type: z.literal('picker'), ...at, title: z.string(), lead: z.string().optional(), items: z.array(link), closing: link.optional() }).strict(),
  /** Cards to pages by path (each card the page's own title, summary and photo). */
  z
    .object({
      type: z.literal('cards'),
      ...at,
      title: z.string().optional(),
      lead: z.string().optional(),
      cards: z.array(livePath),
      columns: z.union([z.literal(2), z.literal(3), z.literal(4)]).optional(),
      shape: shapeSchema.optional(),
      link: link.optional(),
    })
    .strict(),
  /** The Google reviews carousel (lib/reviews.ts rules), its title a label. */
  z.object({ type: z.literal('reviews'), id: z.string().optional(), after: z.string().optional(), label: z.string().optional() }).strict(),
  /** Numbered steps. */
  z.object({ type: z.literal('steps'), ...at, title: z.string(), lead: z.string().optional(), steps: z.array(z.object({ title: z.string(), text: z.string() }).strict()) }).strict(),
  /** A photo grid. */
  z
    .object({
      type: z.literal('photos'),
      ...at,
      title: z.string().optional(),
      lead: z.string().optional(),
      photos: z.array(photoRef),
      shape: shapeSchema.optional(),
      link: link.optional(),
    })
    .strict(),
  /** Where the business works: an h2 and text beside contact lines. */
  z.object({ type: z.literal('area'), ...at, title: z.string(), text: z.string(), lines: z.array(detailSchema) }).strict(),
  /** Questions: its own `items` (with a `title`), or none, for the page's own `faqs` (and `faqsTitle`) in this place. */
  z.object({ type: z.literal('faqs'), ...at, title: z.string().optional(), kicker: z.string().optional(), items: z.array(faq).optional() }).strict(),
  /** The contact page's form beside its contact details. */
  z
    .object({
      type: z.literal('contact'),
      ...at,
      title: z.string(),
      text: z.string(),
      formLabel: z.string(),
      details: z.object({ id: z.string(), title: z.string(), lines: z.array(detailSchema) }).strict(),
    })
    .strict(),
  /** The business's map (business.ts mapEmbed) beside an h2 and a line. */
  z.object({ type: z.literal('map'), ...at, title: z.string(), text: z.string() }).strict(),
  /**
   * A shop's cart (ShopLists.tsx): the visitor's products, kept in their browser. `link` leads back to the products;
   * `shipping`, the original's shipping calculator under the lines, in its words (ShippingCalculator, ShopAddons.tsx):
   * `title` holds `{location}`, and each country its states and its postcode's pattern.
   */
  z
    .object({
      type: z.literal('cart'),
      ...at,
      link,
      shipping: z
        .object({
          title: z.string(),
          postcode: z.string(),
          button: z.string(),
          note: z.string().optional(),
          country: z.string().optional(),
          state: z.string().optional(),
          countries: z
            .array(
              z
                .object({ name: z.string(), code: z.string().regex(/^[A-Z]{2}$/), states: z.array(z.string()).min(1).optional(), state: z.string().optional(), postcode: z.string().optional() })
                .strict(),
            )
            .min(1),
        })
        .strict()
        .optional(),
    })
    .strict(),
  /**
   * A shop's wish list: what the visitor saved with a product's heart, kept in their browser, each with Add to cart.
   * `link` as the cart's; `share` the words of a link that sends the list from the visitor's own mail app.
   */
  z.object({ type: z.literal('wishlist'), ...at, link, share: z.string().optional() }).strict(),
  /**
   * A sign-in or create-account form, field for field and in the original's words, that sends nothing (AccountForm):
   * `title` and `text` head it, `button` is its button. Sign-in may have `forgot` (the reset form the original opens
   * in place) and `aside` (the panel beside it that leads to creating an account); `link` is a plain link under it.
   */
  z
    .object({
      type: z.literal('account'),
      ...at,
      action: z.enum(['sign-in', 'create']),
      title: z.string().optional(),
      text: z.string().optional(),
      fields: z
        .array(z.object({ label: z.string(), type: z.enum(['text', 'email', 'password']), required: z.boolean().optional(), autocomplete: z.string().optional() }).strict())
        .min(1),
      button: z.string(),
      forgot: z.object({ label: z.string(), text: z.string(), field: z.string(), button: z.string(), cancel: z.string() }).strict().optional(),
      aside: z.object({ title: z.string(), text: z.string(), link }).strict().optional(),
      link: link.optional(),
    })
    .strict(),
  /**
   * People: a card each, the photo over their name, role and `line` (a team); where anyone has a `bio`, each photo
   * beside their name, role and bio instead (the owner, a practitioner's profile). `shape` frames every photo.
   */
  z
    .object({ type: z.literal('people'), ...at, title: z.string().optional(), lead: z.string().optional(), people: z.array(person).min(1), shape: shapeSchema.optional() })
    .strict(),
  /** Small logos in a row, each at its own size: memberships, health funds accepted, suppliers' marks, awards. */
  z
    .object({ type: z.literal('badges'), ...at, title: z.string().optional(), lead: z.string().optional(), label: z.string().optional(), items: z.array(badgeSchema).min(1) })
    .strict(),
  /**
   * The suburbs or areas the business serves: `areas`, or `groups` of them under a title each; `map` true for the
   * business's map (business.ts mapEmbed) beside them, or the address of an embed of the area itself; `note` a line under.
   */
  z
    .object({
      type: z.literal('service-area'),
      ...at,
      title: z.string().optional(),
      lead: z.string().optional(),
      areas: z.array(place).optional(),
      groups: z.array(z.object({ title: z.string(), areas: z.array(place).min(1) }).strict()).optional(),
      map: z.union([z.boolean(), z.string().regex(/^https:\/\//, 'an embed address')]).optional(),
      note: z.string().optional(),
    })
    .strict(),
  /**
   * A one-off component the page's route names (`custom` in contentRoutes / homeRoute); the exception, with a reason.
   * It is given its band and id as a library block is, its `title`, and its `settings` as written.
   */
  z.object({ type: z.literal('custom'), ...at, name: z.string(), title: z.string().optional(), settings: z.record(z.string(), z.unknown()).optional() }).strict(),
]);
export type Block = z.infer<typeof blockSchema>;

/** The closing enquiry band: false for none (the contact page), or what differs from the site's default. */
const enquiry = z.union([z.literal(false), z.object({ id: z.string().optional(), title: z.string().optional(), text: z.string().optional() }).strict()]);

const common = {
  title: z.string(),
  path: livePath,
  metaTitle: z.string().max(70),
  metaDescription: z.string().max(170),
  h1: z.string(),
  lead: z.string(),
  /** '' or absent for a page with no photo of its own. */
  image: z.string().default(''),
  imageAlt: z.string().default(''),
  /** The hero photo's frame (`own` keeps its shape) and the part it keeps; its cards' photos keep the same part. */
  imageShape: shapeSchema.optional(),
  imageFocus: focusSchema.optional(),
  /** The hero's kicker. */
  kicker: z.string().optional(),
  /** Body sections (h2 and h3 ids, in order) that links and redirects target; checked against the body. */
  sections: z.array(z.string()).optional(),
  photos: z.array(sectionPhoto).default([]),
  blocks: z.array(blockSchema).default([]),
  faqsTitle: z.string().optional(),
  faqs: z.array(faq).default([]),
  /** Answers the page's enquiry form starts with, by field name (a service's own 'Type of job'). */
  formDefaults: z.record(z.string(), z.string()).optional(),
  enquiry: enquiry.optional(),
};

/**
 * A fixed page's own main button, where its job is not the site's booking (a shop, gift cards): a page of the site, or
 * the business's own link. The phone's bottom bar shows `barLabel` where it has one, else `label`.
 */
const pageAction = z
  .object({
    label: z.string().min(1),
    href: z.union([anchored, z.string().regex(/^https?:\/\/\S+$/, 'a page of the site or a web address')]),
    barLabel: z.string().min(1).optional(),
  })
  .strict()
  .refine((a) => (a.barLabel ?? a.label).length <= BAR_LABEL, `the phone's bottom bar fits ${BAR_LABEL} characters: give a shorter barLabel`);

/** A page under pages/: home ('/') or a fixed page. */
export const pageSchema = z
  .object({
    ...common,
    /** One line for the page's related card; default the shorter first sentence of its lead and meta description. */
    summary: z.string().optional(),
    /** Call and the booking link under the h1. Default true. */
    buttons: z.boolean().default(true),
    /** The page's own main button, first in its hero, call panel, enquiry band and the phone's bottom bar. */
    action: pageAction.optional(),
    /** Home: the Google rating under the buttons, linking the reviews (only where lib/reviews.ts shows a rating). */
    rating: z.boolean().default(false),
    /** Home: a component the route names in `custom`, drawn in the hero in place of the photo. */
    heroVisual: z.string().optional(),
    /** The body beside the call panel (true) or across the page (false). Default true. */
    panel: z.boolean().default(true),
    /** The site's one alt per photo (a gallery's): every alt any page gives a file must be this one. */
    alts: z.record(z.string(), z.string()).optional(),
  })
  .strict()
  .refine((d) => !d.action || d.buttons, { message: 'a page with an action shows its buttons: drop buttons: false', path: ['buttons'] });

/** A service page under services/. */
export const serviceSchema = z
  .object({
    ...common,
    /** Its name in menus and in 'Ask us about <menuLabel>'. */
    menuLabel: z.string(),
    order: z.number(),
    /** One line for its cards. */
    summary: z.string(),
  })
  .strict();

export type PageData = z.infer<typeof pageSchema>;
export type ServiceData = z.infer<typeof serviceSchema>;
export type ContentEntry = ({ kind: 'page' } & Entry<PageData>) | ({ kind: 'service' } & Entry<ServiceData>);

/* ------------------------------------------------------------------------------------------------ settings */

/** The site-wide parts and template labels, in data.ts. Every word is the business's own or a plain label. */
/** The footer's sign-up box (FooterSignup). Every word is the original's own. */
export interface FooterSignupSettings {
  /** The original's heading ("Subscribe to our newsletter"). */
  title: string;
  /** Its line under the heading. */
  text?: string;
  /** The email field's label, shown above it. Default "Email address". */
  label?: string;
  /** The button. Default "Subscribe". */
  button?: string;
  /**
   * Where the original's form posts, kept for going live and used by nothing until then: the address in full, the
   * service's name for the email field, and its hidden fields. A preview never posts.
   */
  send?: { action: string; emailName: string; fields?: Record<string, string> };
}

/** A row of small logos (BadgeRow): a line above them, and each logo's file, alt and the issuer's page it may link. */
export interface BadgeSettings {
  /** A short line above the logos: "Members of", "Health funds we accept". */
  label?: string;
  items: BadgeItem[];
}

export interface SiteSettings {
  nav: NavItem[];
  /** False: no strip above the header. Default: on a desktop, a strip with the hours and the address (InfoBar). */
  infoBar?: boolean;
  header?: { logoSize?: 'default' | 'tall' };
  footer: {
    blurb: string;
    columns: { label: string; links: { href: string; label: string }[] }[];
    addressLabel?: string;
    /** A footer-only logo (the logo on a plate for a dark footer). Default: business.logo. */
    logo?: { src: string; width: number; height: number };
    /** The business's social pages (business.social) under the blurb. Default false. */
    social?: boolean;
    /** A newsletter sign-up box at the top of the footer, where the original has a sign-up. */
    signup?: FooterSignupSettings;
    /** Small logos under the blurb: a membership, an award. */
    badges?: BadgeSettings;
  };
  /** Default: /favicon.png when the file exists. */
  favicon?: string;
  /** The business markup's extras: logo and image at their live paths, the areas it serves. */
  schema?: { logo?: string; image?: string; areaServed?: string[] };
  services: {
    /** The hero kicker on every service page ('Landscaping services'). */
    kicker: string;
    /** The trail's middle step on a service page (the services hub). */
    crumb?: { name: string; path: string };
    /** The Service markup's areaServed city. */
    area?: string;
  };
  /** The call panel beside an article: its label and one line. */
  panel: { title: string; line?: string };
  enquiry: {
    /** The band's anchor on every page. Default 'enquiry'. */
    id?: string;
    /** The band's invitation on a fixed page; a service page's is 'Ask us about <menu label>'. */
    title: string;
    /** The line under the invitation: what the form asks for, no promise the live site does not make. */
    text: string;
    /** The line under the form; false for none. Default: that the preview sends and stores nothing. */
    note?: string | false;
    /**
     * Small logos beside the form, under the call and email lines (and in the contact block's details): health funds
     * accepted, a membership. Left out on a page with a `badges` block of its own.
     */
    badges?: BadgeSettings;
  };
  paths?: SiteOptions;
}

/**
 * related.ts: which pages each page's related block shows, and the topic that names each in the block's title. A
 * block interlinks the site: four cards, or every other page on a smaller site. The build fails a shorter one.
 */
export interface RelatedSettings {
  kicker?: string;
  /** Every page a block may show, by path, with its topic: one noun phrase, no ' and '. */
  topics: Record<string, string>;
  /** Each page's own cards, in order; a page with none and no pinned/fill has no block. */
  by?: Record<string, string[]>;
  pinned?: string[];
  fill?: string[];
  /**
   * A card's photo where the page has none of its own (or another is wanted): path to file, its alt from `alts`. A card
   * whose photo the page it closes already shows has none there.
   */
  images?: Record<string, string>;
}

/* ------------------------------------------------------------------------------------------------ the site */

/** A path as a lookup key: no id, no trailing slash ('/about-us/' and '/about-us' are one page). */
export function pathKey(p: string): string {
  return p.split('#')[0].replace(/(.)\/$/, '$1');
}

// No line under the form by default: a submit says it sent nothing, at the moment that matters.
const DEFAULT_NOTE: string | undefined = undefined;

/** A site, from its content contract. Content is read once, on first use, and every check runs then. */
export function defineSite({ business, settings, related }: { business: Business; settings: SiteSettings; related: RelatedSettings }) {
  const S = business.slug;
  const helpers = siteHelpers(business, settings.paths);
  let cache: { entries: ContentEntry[]; byKey: Map<string, ContentEntry>; alts: Record<string, string> } | undefined;

  function load() {
    if (cache) return cache;
    const pages: ContentEntry[] = loadCollection(S, 'pages', pageSchema).map((e) => ({ kind: 'page' as const, ...e }));
    const services: ContentEntry[] = loadCollection(S, 'services', serviceSchema)
      .sort((a, b) => a.data.order - b.data.order)
      .map((e) => ({ kind: 'service' as const, ...e }));
    const entries = [...pages, ...services];
    const byKey = new Map<string, ContentEntry>();
    for (const e of entries) {
      const k = pathKey(e.data.path);
      if (byKey.has(k)) throw new Error(`${S}: two pages at ${e.data.path}`);
      byKey.set(k, e);
    }
    if (!byKey.has('/')) throw new Error(`${S}: no page at '/' (pages/home.md)`);
    const alts: Record<string, string> = {};
    for (const e of pages) if (e.kind === 'page') Object.assign(alts, e.data.alts ?? {});
    cache = { entries, byKey, alts };
    check(cache);
    return cache;
  }

  function where(e: ContentEntry) {
    return `${S}${e.data.path}`;
  }

  /** Every check on the content, run once when it is first read. */
  function check({ entries, byKey, alts }: NonNullable<typeof cache>) {
    const known = (to: string, from: string) => {
      if (/^(https?:|mailto:|tel:|sms:|#)/.test(to)) return;
      if (!byKey.has(pathKey(to))) throw new Error(`${from}: links ${to}, no page of the site`);
    };
    const analyticsId = business.live?.analyticsId;
    if (analyticsId !== undefined && !MEASUREMENT_ID.test(analyticsId)) {
      throw new Error(`${S}: live.analyticsId is '${analyticsId}', not a GA4 measurement ID ("G-" then capitals and digits)`);
    }
    // A review is about pages of this site: a path that is none of them would match nothing, and say nothing.
    for (const review of business.reviews?.fiveStar ?? []) {
      for (const page of review.about ?? []) {
        if (pathKey(page) === '/') throw new Error(`${S}: the review by ${review.author} is about '/': a general review has no \`about\``);
        if (!byKey.has(pathKey(page))) throw new Error(`${S}: the review by ${review.author} is about ${page}, no page of the site`);
      }
    }
    for (const [part, row] of [['footer', settings.footer.badges], ['enquiry', settings.enquiry.badges]] as const) {
      for (const badge of row?.items ?? []) {
        helpers.size(badge.file);
        if (!badge.alt.trim()) throw new Error(`${S} data.ts: the ${part} badge ${badge.file} has no alt`);
      }
    }
    const used: [string, string, string][] = [];
    for (const e of entries) {
      const d = e.data;
      const from = where(e);
      const ids = [...e.html.matchAll(/<h([23])[^>]*\sid="([^"]+)"/g)].map((m) => ({ level: m[1], id: m[2] }));
      const h2 = new Set(splitH2(e.html).map((p) => p.id).filter(Boolean));
      const faqsHere = d.blocks.filter((b) => b.type === 'faqs' && !b.items);
      if (faqsHere.length > 1) throw new Error(`${from}: two faqs blocks without items: the page's questions go in one place`);
      if (faqsHere.length && !d.faqs.length) throw new Error(`${from}: a faqs block without items, and the page has no faqs`);
      if (d.sections) {
        for (const h of ids) if (h.level === '2' && !d.sections.includes(h.id)) throw new Error(`${from}: h2 #${h.id} is not in sections`);
        const order = ids.map((h) => h.id).filter((id) => d.sections!.includes(id));
        if (order.join() !== d.sections.join()) throw new Error(`${from}: body ids ${order.join(', ')}, frontmatter sections ${d.sections.join(', ')}`);
      }
      for (const ph of d.photos) if (!h2.has(ph.section)) throw new Error(`${from}: photo ${ph.file} names no section '${ph.section}'`);
      if (d.image) used.push([from, d.image, d.imageAlt]);
      for (const ph of d.photos) used.push([from, ph.file, ph.alt]);
      for (const b of d.blocks) {
        if (b.after && !h2.has(b.after) && b.after !== 'hero') throw new Error(`${from}: no section '${b.after}' to put a ${b.type} block after`);
        if (b.type === 'faqs' && b.items && !b.title) throw new Error(`${from}: a faqs block with items has a title`);
        if (b.type === 'people') for (const p of b.people) if (p.image) used.push([from, p.image, p.imageAlt!]);
        if (b.type === 'badges') b.items.forEach((badge) => helpers.size(badge.file));
        if (b.type === 'service-area') {
          if (Boolean(b.areas?.length) === Boolean(b.groups?.length)) throw new Error(`${from}: a service-area block has areas or groups, one of the two`);
          for (const a of [...(b.areas ?? []), ...(b.groups ?? []).flatMap((g) => g.areas)]) if (typeof a !== 'string') known(a.href, from);
          if (b.map === true && !business.mapEmbed) throw new Error(`${from}: a service-area block wants the map, but business.ts has no mapEmbed`);
        }
        if (b.type === 'cards') b.cards.forEach((c) => known(c, from));
        if (b.type === 'picker') [...b.items, ...(b.closing ? [b.closing] : [])].forEach((i) => known(i.href, from));
        if ('link' in b && b.link) known(b.link.href, from);
        if (b.type === 'account' && b.aside) known(b.aside.link.href, from);
        if (b.type === 'split') used.push([from, b.image, b.imageAlt]);
        if (b.type === 'photos') {
          for (const ph of b.photos) {
            if (typeof ph === 'string') {
              if (!alts[ph]) throw new Error(`${from}: photo ${ph} has no alt here or in any page's alts`);
            } else {
              if (ph.alt) used.push([from, ph.file, ph.alt]);
              else if (!alts[ph.file]) throw new Error(`${from}: photo ${ph.file} has no alt`);
              if (ph.href) known(ph.href, from);
            }
          }
        }
      }
      if (e.kind === 'page' && e.data.action) known(e.data.action.href, from);
      if (d.formDefaults) {
        const fields = business.enquiryForm?.fields ?? [];
        for (const [name, value] of Object.entries(d.formDefaults)) {
          const field = fields.find((f) => f.name === name);
          if (!field) throw new Error(`${from}: formDefaults names no form field '${name}'`);
          if (field.options && !field.options.includes(value)) throw new Error(`${from}: '${value}' is not a choice of the form's '${name}'`);
        }
      }
      // A page that keeps the site's alts places every one of its photos in exactly one of its photo blocks.
      if (e.kind === 'page' && e.data.alts) {
        const placed = e.data.blocks.flatMap((b) => (b.type === 'photos' ? b.photos.map((p) => (typeof p === 'string' ? p : p.file)) : []));
        for (const file of Object.keys(e.data.alts)) if (!placed.includes(file)) throw new Error(`${from}: ${file} has an alt but no photo block`);
        if (new Set(placed).size !== placed.length) throw new Error(`${from}: a photo in two blocks`);
      }
    }
    // One photo, one alt across the site, where the site keeps its alts in one place.
    if (Object.keys(alts).length) {
      for (const [from, file, alt] of used) {
        if (alts[file] === undefined) throw new Error(`${from}: ${file} is not in the site's alts`);
        if (alts[file] !== alt) throw new Error(`${from}: ${file} alt '${alt}' differs from the site's '${alts[file]}'`);
      }
    }
    for (const [p, list] of Object.entries(related.by ?? {})) [p, ...list].forEach((to) => known(to, `${S} related.ts`));
    for (const [p, t] of Object.entries(related.topics)) {
      known(p, `${S} related.ts`);
      if (/ and /.test(t)) throw new Error(`${S} related.ts: topic '${t}' holds ' and '`);
    }
    // A related block interlinks the site: four cards, or every other page where the site has fewer. Home is no card
    // (every page links it already), and nor is a preview's stub.
    const linkable = entries.filter((e) => pathKey(e.data.path) !== '/' && !e.id.startsWith('stub-'));
    const want = Math.min(4, linkable.length - 1);
    const short = linkable.flatMap((e) => {
      const cards = blockFor(e.data.path)?.pages.length ?? want;
      return cards < want ? [`${e.data.path} has ${cards}`] : [];
    });
    if (short.length) {
      const has = want === 4 ? 'four cards' : `a card for each other page but home (${want})`;
      throw new Error(`${S} related.ts: a related block has ${has}: ${short.join(', ')}. Fill each from the most relevant other pages`);
    }
  }

  /** The shorter of two first sentences, so a card's line stays short. */
  function shortest(...texts: string[]): string {
    return texts.map(firstSentence).sort((a, b) => a.length - b.length)[0];
  }

  /** The photos a page shows of its own: its hero, section photos, split and photo blocks, and its cards' photos. */
  function shownOn(e: ContentEntry, byKey: Map<string, ContentEntry>): Set<string> {
    const files = [e.data.image, ...e.data.photos.map((ph) => ph.file)];
    for (const b of e.data.blocks) {
      if (b.type === 'split') files.push(b.image);
      if (b.type === 'people') files.push(...b.people.map((p) => p.image ?? ''));
      if (b.type === 'photos') files.push(...b.photos.map((ph) => (typeof ph === 'string' ? ph : ph.file)));
      if (b.type === 'cards') files.push(...b.cards.map((c) => byKey.get(pathKey(c))?.data.image ?? ''));
    }
    return new Set(files.filter(Boolean).map(imageFile));
  }

  /**
   * Every page a block may link, as a card. A card keeps its place without its photo where the page the block closes
   * already shows that photo (`shown`): one photo twice on a page fails `check:photos`.
   */
  function relatedPages(shown: Set<string>): RelatedPage[] {
    const { byKey, alts } = load();
    return Object.entries(related.topics).map(([p, topic]) => {
      const e = byKey.get(pathKey(p))!;
      const d = e.data;
      const line = e.kind === 'service' ? e.data.summary : (e.data.summary ?? shortest(d.lead, d.metaDescription));
      const file = related.images?.[p];
      const alt = file ? alts[file] : d.imageAlt;
      if (file && !alt) throw new Error(`${S} related.ts: no alt for ${file}`);
      const src = file ?? d.image;
      const focus = file ? undefined : d.imageFocus;
      return { path: d.path, title: d.title, line, topic, ...(src && !shown.has(imageFile(src)) ? { image: { src: helpers.asset(src), alt, ...(focus ? { focus } : {}) } } : {}) };
    });
  }

  /** The related block for the page at `p`, or null where the page has none. */
  function blockFor(p: string): RelatedBlock | null {
    const own = Object.entries(related.by ?? {}).find(([k]) => pathKey(k) === pathKey(p))?.[1];
    if (!own && !related.pinned?.length && !related.fill?.length) return null;
    const { byKey } = load();
    const page = byKey.get(pathKey(p));
    const plan: RelatedPlan = {
      pages: relatedPages(page ? shownOn(page, byKey) : new Set()),
      pinned: related.pinned ?? [],
      fill: related.fill ?? [],
      by: own ? { [p]: own } : undefined,
      kicker: related.kicker,
    };
    return relatedFor(plan, p);
  }

  return {
    slug: S,
    business,
    settings,
    helpers,
    /** Every page and service, pages first, services in their order. */
    entries: () => load().entries,
    services: () => load().entries.filter((e) => e.kind === 'service'),
    /** The page at a live path, or undefined. */
    at: (p: string) => load().byKey.get(pathKey(p)),
    /** The site's one alt for a file, where it keeps them. */
    alt: (file: string) => load().alts[file],
    /** The related block for the page at `path`, or null where the page has none. */
    relatedBlock: blockFor,
    enquiryNote: settings.enquiry.note === false ? undefined : (settings.enquiry.note ?? DEFAULT_NOTE),
  };
}

export type Site = ReturnType<typeof defineSite>;
