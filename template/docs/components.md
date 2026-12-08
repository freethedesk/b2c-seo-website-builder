# Components

How this site is put together, who may change which component, and how a change is checked.

The site is built from a component library that ships with it. The library decides layout and structure. The look
comes from the site's theme (`src/app/theme.css`, see [token-contract.md](token-contract.md)).

## Rules

1. **Library first.** A page is drawn from the library's components. Its content is data: Markdown with frontmatter,
   and three small TypeScript files.
2. **The library is not edited in a site.** That is everything in `src/components/`, `src/lib/`, `src/styles/`,
   `lint/` and `scripts/`. A bug or a missing variant is reported to the project that maintains the library.
3. **A custom component is the exception.** There are two reasons for one: the content has no block that fits it, or
   a distinctive part of the original design would be lost without it. Preference is not a reason. It lives in
   `src/app/_components/`, the plan names it with its reason, and a `custom` block places it.
4. **A custom component passes the same checks** as the library: semantic tokens only, the nine type sizes, lint and
   typecheck. It writes the site's own addresses and files through `site.helpers.href` and `site.helpers.asset`, as
   the library does, never by hand, so the site still works when it is served from a folder of a domain.
5. **Components read semantic tokens only.** A site changes how they look through `theme.css`, never through a
   `className` prop.
6. **A redesign is never less functional than the live site.** Where the live site has an enquiry form, the redesign
   has it too, field for field, on every service page and on the contact page.

## Where things are

| What | Where |
|---|---|
| The library's page assembly | `src/components/site/SitePages.tsx` (layout, routes, every page) |
| The library's blocks and sections | `src/components/site/` |
| The site shell (header, footer, menu, trail) | `src/components/layout/`, `common/`, `marketing/`, `seo/` |
| The content contract and its checks | `src/lib/site-content.ts` |
| Page plumbing (links, images, buttons) | `src/lib/site-helpers.ts` |
| The business's facts | `src/content/business.ts` (`Business`, `src/lib/business.ts`) |
| Site-wide settings | `src/content/data.ts` |
| The related-pages plan | `src/content/related.ts` |
| The pages | `src/content/pages/*.md`, `src/content/services/*.md` |
| Old addresses to redirect | `src/content/redirects.json` |
| The theme and fonts | `src/app/theme.css`, `src/app/layout.tsx` |
| Custom components | `src/app/_components/` |
| Photos, logo, files | `public/` |
| Tokens | `src/styles/tokens.css` |

## What a site writes

| File | What it holds |
|---|---|
| `src/content/business.ts` | `business`: every fact, the enquiry form, the reviews |
| `src/content/data.ts` | `settings` (`SiteSettings`) and `export const site = defineSite({ business, settings, related })` |
| `src/content/related.ts` | `related` (`RelatedSettings`) |
| `src/content/pages/*.md` | home (`path: /`) and every fixed page |
| `src/content/services/*.md` | every service page |
| `src/app/theme.css` | the brand, as token values |
| `src/app/layout.tsx` | the brand's fonts (next/font), passed to `SiteLayout` |

`src/app/page.tsx` and `src/app/[...path]/page.tsx` are a few lines each and change only to pass custom components.

## The content contract

Every frontmatter is strict: a key the library does not read fails the build. Paths are the live site's own.

**Every page** (`pages/*.md` and `services/*.md`): `title`, `path`, `metaTitle` (70 characters at most),
`metaDescription` (170 at most), `h1`, `lead`, `image` and `imageAlt` (empty or absent for no photo), `kicker`,
`sections` (the body's h2 and h3 ids in order), `photos` (`{ file, alt, section }`, each under its h2), `blocks`,
`faqsTitle` and `faqs` (`{ q, a }`), `formDefaults` (a form field's starting answer), `enquiry` (`false` for none,
or `{ id?, title?, text? }`).

**A fixed page** adds `summary`, `buttons` (default true), `rating` (home only), `panel` (default true: the body
beside the call panel) and `alts` (one alt per photo for the whole site). Home needs an `image` and a `kicker`, and has
no body: its content is its blocks. `heroVisual` names a `custom` component drawn in the hero in place of the photo.

**A service** adds `menuLabel`, `order` and `summary`.

**A page is drawn** as its hero, its Markdown body, its `blocks` in order, its FAQs, its related block, then the
closing enquiry band. The bands under the hero alternate between the page and muted surfaces unless a block sets
`band`. A body heading is written as `<h2 id="...">` so links and photos can name it.

### Blocks

Each has a `type`, and may have an `id` and a `band`.

| type | keys | draws |
|---|---|---|
| `split` | `title`, `paragraphs`, `image`, `imageAlt`, `link?` | words beside a photo |
| `picker` | `title`, `lead?`, `items` (`{ label, href }`), `closing?` | needs in the customer's words, each a tile to its page |
| `cards` | `cards` (paths), `title?`, `lead?`, `columns?` (2, 3 or 4), `link?`, `after?` | a card per page: its title, summary and photo |
| `reviews` | `label?` | the Google reviews carousel |
| `steps` | `title`, `lead?`, `steps` (`{ title, text }`) | numbered steps |
| `photos` | `photos` (a file, or `{ file, alt?, caption?, href? }`), `title?`, `lead?`, `link?`, `after?` | a photo grid |
| `area` | `title`, `text`, `lines` | where the business works, beside contact lines |
| `faqs` | `title`, `kicker?`, `items` | questions |
| `contact` | `title`, `text`, `formLabel`, `details` (`{ id, title, lines }`) | the form beside the contact details |
| `map` | `title`, `text` | the business's map beside a line |
| `cart` | `link` (back to the products) | a shop's cart: lines, quantities, subtotal, Check out |
| `wishlist` | `link`, `share?` (the words of a share-by-email link) | the saved products, each with Add to cart and Remove |
| `account` | `action` (`sign-in` or `create`), `fields` (`{ label, type, required?, autocomplete? }`), `button`, `title?`, `text?`, `forgot?`, `aside?`, `link?` | the original's sign-in or create-account form, sending nothing |
| `custom` | `name`, `after?` | a custom component, by name |

A block with `after: <h2 id>` sits inside the body, under that section. A contact line is `{ label, key }` for a fact
of `business.ts` (`phone`, `email`, `facebook`, `instagram`, `youtube`, `linkedin`, `x`) or `{ label, value, href? }`.

### Settings

**The footer's sign-up box** (`footer.signup`, `FooterSignup`): a newsletter sign-up at the top of the footer on
every page, for a site whose original has one: `title` and `text?` (the original's own words), `label?` (the email
field's, default "Email address"), `button?` (default "Subscribe"), and `send?` (`action`, `emailName`, `fields?`:
where the original's form posts). Until the site goes live a submit sends nothing and says so, as the enquiry form
does, and `send` is in no page.

**Measuring** (`business.live.analyticsId`, `Measure`): with a GA4 measurement ID set, every page loads Google's tag
and sends an event when a visitor presses a phone number (`call_click`), an email address (`email_click`), a map link
(`directions_click`) or a booking button that leaves the site (`booking_click`), sends the enquiry form
(`generate_lead`), uses the sign-up box (`newsletter_signup`) or opens the chat (`chat_open`). A link is measured by where it goes, so one in a
custom component or in body text counts too. Each press says where it was (`area`): `strip`, `hero`, `bar`,
`enquiry`, `contact`, else `header`, `footer` or `page`. A custom component names its own with `data-area` on its
wrapper. No event carries anything a visitor typed. With no ID nothing is loaded or sent, and a wrong ID fails the
build.

**Chat** (`business.chat`, `ChatButton`): where the original has a chat (the inventory's `addons`, kind `chat`), the
new site keeps it: a button in the bottom corner with the original's words (`label`, default "Chat with us"), above
the call bar on a phone, that opens a chat window with the original's opening message (`greeting`, word for word).
A visitor can write and send, but until the site goes live nothing is sent: the message is marked "Not sent", with
the phone and email. Going live connects the business's own service (`provider`, `script`): not built yet, as forms
sending is not. Shopify Inbox is made for Shopify's own storefront, so test it on the new host before promising it.

**`SiteSettings`** (`data.ts`): `nav`; `infoBar?` (false: no strip above the header; the strip shows the hours and the address, on a desktop only); `header.logoSize?`; `footer` (`blurb`, `columns`,
`addressLabel?`, `logo?`, `social?`, `signup?`); `favicon?`; `schema` (`logo?`, `image?`, `areaServed?`); `services` (`kicker`,
`crumb?`, `area?`); `panel` (`title`, `line?`); `enquiry` (`id?`, `title`, `text`, `note?`); `paths`
(`canonicalPath?`, `linkPath?`, where the live site writes its paths differently).

**`RelatedSettings`** (`related.ts`): `topics` (a path to one noun phrase, with no " and "), `by` (a page's own cards
in order), `pinned?`, `fill?`, `count?`, `kicker?`, `images?`. A page with no list in `by` has no related block,
unless `pinned` or `fill` is set: then every page but home has one.

### What fails the build

Two pages at one path. A body section missing from `sections`, or out of order. A photo, `after` or link that names
a section or page that does not exist. A photo alt that differs from the site's `alts`. A `formDefaults` answer the
form does not offer. A related topic or list that names no page. A missing image file.

## The pieces

| Piece | Where | Props (defaults) |
|---|---|---|
| `defineSite({ business, settings, related })` | `lib/site-content.ts` | returns `helpers`, `entries()`, `services()`, `at(path)`, `alt(file)`, `relatedBlock(path)` |
| `siteHelpers(business, options?)` | `lib/site-helpers.ts` | `canonical`, `href`, `crumb`, `asset`, `size`, `pic`, `smallPic`, `tile`, `pageButtons`, `onDark`, `keepPhone`, `prose`, `md`, `faqItems` |
| `SiteLayout` | `SitePages.tsx` | `site`, `fonts`, `children` |
| `homeRoute`, `contentRoutes` | `SitePages.tsx` | `site`, `{ custom? }` |
| `HomeHero` | `heroes.tsx` | `eyebrow`, `title`, `lead`, `buttons`, `image`, `note?`, `textLink?`, `aspect` ('4/3'), `focus` ('lower') |
| `InnerHero` | `heroes.tsx` | `crumbs`, `eyebrow?`, `title`, `lead?`, `buttons?`, `image?`, `children?` |
| `Section`, `SectionHeading` | `sections.tsx` | `band`, `id`; `title`, `lead?`, `eyebrow?`, `heading` (true) |
| `PhotoGrid` | `blocks.tsx` | `photos`, `narrow` (false) |
| `PickerTiles` | `blocks.tsx` | `items`, `closing?` |
| `ServiceCards` | `blocks.tsx` | `cards`, `columns` (4), `title` ('p'), `fallback?`, `closing?` |
| `Steps` | `blocks.tsx` | `steps`, `title` ('p') |
| `ContactLines`, `CallPanel` | `blocks.tsx` | `items`; `title`, `line?`, `buttons`, `email?` |
| `ContactSplit`, `MapSplit`, `SplitText` | `blocks.tsx` | the form beside the details; the map beside a line; words beside a photo |
| `EnquiryBand`, `EnquiryCard` | `EnquiryBand.tsx` | `id` ('enquiry'), `heading` (true), `note?`, `defaultValues?` |
| `FaqBand` | `FaqBand.tsx` | `title`, `kicker`, `items`, `band` |
| `RelatedPages` | `RelatedPages.tsx` | `block`, `band`, `heading` (true) |
| `ReviewCarousel` | `ReviewCarousel.tsx` | `business`, `heading` (true), `path?`, `title?`, `kicker?` |
| `BUTTON` | `buttons.ts` | `primary`, `secondary`, `onDarkPrimary`, `onDark` |

More parts are there for a custom component to compose, so common content needs little new code:

| Part | Where | Props |
|---|---|---|
| `PriceCards` | `sections.tsx` | `prices` (`{ name, price, note?, saving? }`) |
| `PersonGrid` | `sections.tsx` | `people` (a photo, a name, a role and a link each), `size` ('m') |
| `CardGrid`, `LinkTiles`, `TickList`, `StepList` | `sections.tsx` | cards, tiles, a ticked list, steps |
| `Timetable` | `pages.tsx` | `days` (`{ day, classes: [{ time, with }] }`) |
| `ProductGrid` | `pages.tsx` | `products` (`{ name, image, text }`) |
| `Panel`, `BookPanel`, `HoursTable`, `LocationBlock`, `CtaBand` | `pages.tsx` | a side panel, a booking panel, the hours, the address with its map, a closing band |
| `ResourceLibrary` | `ResourceLibrary.tsx` | `groups` (`{ group, items: [{ label, href }] }`): documents, with a search box |

A custom component named like the part it wraps would clash with it: give it a name of its own (`ClassTimetable`).

## A custom component

```tsx
// src/app/_components/PriceTable.tsx
import { Section, SectionHeading } from '@/components/site/sections';
import type { ContentEntry, Site } from '@/lib/site-content';

export function PriceTable({ site, entry }: { site: Site; entry: ContentEntry }) {
  return (
    <Section band="muted">
      <SectionHeading title={`Prices at ${site.business.name}`} />
      {/* ... tokens only: bg-surface-page, text-text-primary, gap-m ... */}
    </Section>
  );
}
```

Pass it to the routes by name, in both `src/app/page.tsx` and `src/app/[...path]/page.tsx`:

```tsx
const routes = contentRoutes(site, { custom: { PriceTable } });
```

Then place it in a page's frontmatter:

```yaml
blocks:
  - type: custom
    name: PriceTable
```

Compose it from the library's own pieces where they fit, so it sits in the page's rhythm and takes the theme.

## On a phone

A business with a phone number has a call button in the nav bar and a call-and-book bar along the bottom of the
screen. Both come from the library; a site never removes them.

## A shop's cart, wish list and account

`ShopLists.tsx`, with `lib/shop-lists.ts`. The cart and the wish list work in the visitor's browser, stored under the
site's own folder, so sites that share an address keep separate carts. Their pages are the `cart` and `wishlist`
blocks; a product page places the rest:

| Piece | Props | Draws |
|---|---|---|
| `AddToCart` | `item`, `choices?` (`{ name, price?, outOfStock? }`), `choiceLabel?`, `outOfStock?`, `cartHref` | the choices as radio buttons, the quantity, Add to cart, and what went in |
| `WishButton` | `item`, `variant` (`card`: a heart on a product card, outside its link; `panel`: a full button) | the heart |
| `CartCount` | none | the count on the header's cart icon (the icon's link must be `relative`) |

An `item` is `{ key, name, href, price?, image? }`, with addresses as the site serves them (`helpers.href`,
`helpers.asset`) and the price as the shop prints it. **Checkout and signing in send nothing.** Check out says nothing
was ordered and offers the phone, and the store where customers walk in (`bookingAction.icon: 'pin'`). The account
forms are the original's, field for field and in its words: sign-in's `forgot` is the reset form it opens in place
(`{ label, text, field, button, cancel }`), and `aside` the panel beside it that leads to creating an account. They
check what is typed as a live form would, then clear the password and say nothing was sent. Their fields have no
names, so not even a submit before the page has loaded carries anything.

## Enquiry forms

`EnquiryForm` draws the business's `enquiryForm` from `business.ts`: a visible label on every field, required
fields marked, the right input types and autofill hints, and tap-height fields. A field's `type` is `text`, `email`,
`tel`, `textarea`, `select`, `radio`, `checkbox`, `checkboxes`, `date`, `time`, `datetime` or `file`. A `checkbox`'s
label, and any field's `hint` (one line under it), may link a page, written as Markdown: `I agree to the
[terms](/terms/)`. **It sends nothing.** A valid
submit is replaced by a note saying nothing was sent, with the phone number to call. Before a
site goes live, the form has to be connected to somewhere that receives it.

## Reviews

`src/lib/reviews.ts` holds the display rules and `ReviewCarousel` applies them: real five-star Google reviews, word
for word; the rating shown only at 4.7 or above and the count only at 30 or more; at least three reviews or no
carousel; labelled a selection, with a link to all of them. The label says "Recent" only where no review shown is a
year old or more. A regulated health business shows none (`regulatedHealth: true`).

**Each page shows its own reviews first.** A review may name the pages it is about (`about: ['/services/x/']`: a
service, or a shop's category), decided by reading it, never by a keyword; a review about the business in general has
none. A carousel holds twelve. On the home page they are the newest, drawn straight under the hero wherever the page lists
the block. On any other page they are the reviews about that
page, then the general ones, then the ones about another page, newest first within each: so a service page leads with
reviews of that service however old, and is filled out with general ones. The label stays general ("A selection of
our 5-star Google reviews"), since the ones that fill a carousel out are not about the page. An `about` that is no page of the site
fails the build.

Collected reviews are kept in `reviews.json` in the project folder, in the shape `business.ts` takes:
`{ "rating": 4.8, "count": 115, "url": "<all reviews on Google>", "fiveStar": [{ "author", "date", "text", "about"? }] }`,
newest first: up to 40, so each service has reviews of its own to lead with.
What was read from the profile is saved as `capture/gbp.txt`, so the fact check can cite it.

## Not indexed by default

`robots.txt` disallows everything and every page is `noindex`. That is right while the redesign sits anywhere but
the business's own domain.

## Checks

| Changed | Run |
|---|---|
| Anything | `npm run check` (lint, typecheck, text scale, build, links, photos) |
| A photo | `npm run check:photos` fails a page that shows one photo twice (a related block repeating the cards above it, a section photo repeating the hero), and lists same-named sizes to look at |
| How a page looks | `npm run check:look`, then look at the pages (`npm run serve`, `npm run shoot`, and `npm run tiles -- <shot.png>` to cut a tall shot into screens) |
| Tokens | `npm run tokens:text-scale` |

## A redesign's own files and tools

| File | Written by | Holds |
|---|---|---|
| `capture/` | `npm run capture`, `npm run inventory` | the original site ([capture.md](capture.md)) |
| `plan.json` | the plan | pages, redirects, jobs, brand. `npm run check:plan` fails one that loses a page or a job |
| `src/content/redirects.json`, `public/images/`, `public/resources/` | `npm run assemble` | the plan's redirects, and each photo and document the site names, copied from the capture |
| `.built/` | `npm run built-text` | the built site as a visitor reads it, a text file a page |
| A page file | a writer | `npm run check:page -- <file>` checks one page against the contract and the plan, without building |
| `claims.json`, `fact-check.json` | the fact check | what the owner must settle and what must change, each with the original's words for it. `npm run check:claims` fails a quote it cannot find |
