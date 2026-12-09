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
   the library does, never by hand, so the site still works when it is served from a folder of a domain. It links a
   page of the site with `Link` from `@/components/common/Link`, a plain `<a>`, never `next/link`: the build keeps
   none of the data Next needs to change pages in place.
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
| A link to a page of the site | `src/components/common/Link.tsx`: a plain `<a>`, so a click loads the page whole. `npm run build` then deletes the page data Next writes for changing pages in place (`scripts/drop-route-data.mjs`): nothing asks for it, and it is about half of a large site's upload |
| The business's facts | `src/content/business.ts` (`Business`, `src/lib/business.ts`) |
| Site-wide settings | `src/content/data.ts` |
| The related-pages plan | `src/content/related.ts` |
| The pages | `src/content/pages/*.md`, `src/content/services/*.md` |
| Old addresses to redirect | `src/content/redirects.json` |
| The theme and fonts | `src/app/theme.css`, `src/app/layout.tsx` |
| Custom components | `src/app/_components/` |
| Photos, logo, files | `public/` |
| Tokens | `src/styles/tokens.css` |
| Icons | `src/components/site/icons.tsx`; draw one with `Glyph`, a `<use>` of the sprite `/icons.svg` (`src/app/icons.svg/route.ts`) |
| A menu row's classes | named in `src/styles/layout.css`, so a page repeats one short name |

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
`metaDescription` (170 at most), `h1`, `lead`, `image` and `imageAlt` (empty or absent for no photo), `imageShape`
and `imageFocus` (the hero photo's frame: below), `kicker`, `sections` (the body's h2 and h3 ids in order), `photos`
(`{ file, alt, section, focus? }`, each under its h2), `blocks`,
`faqsTitle` and `faqs` (`{ q, a }`), `formDefaults` (a form field's starting answer), `enquiry` (`false` for none,
or `{ id?, title?, text? }`).

**A fixed page** adds `summary`, `buttons` (default true), `rating` (home only), `panel` (default true: the body
beside the call panel) and `alts` (one alt per photo for the whole site). Home needs an `image` and a `kicker`, and has
no body: its content is its blocks. `heroVisual` names a `custom` component drawn in the hero in place of the photo.

**A service** adds `menuLabel`, `order` and `summary`.

**A page is drawn in the plan's order, and nothing else moves a block.** Its hero; the blocks with `after: hero`;
its Markdown body, with each block placed `after: <h2 id>` under that section; its other `blocks` in the order
listed; its `faqs` (at `#faqs`); its related block; then the closing enquiry band. To put a block first (the
reviews, a form), list it first with no body, or give it `after: hero`. The page's `faqs` come after the last block,
unless a `faqs` block with no `items` stands in the list: they are drawn there. The bands under the hero alternate
between the page and muted surfaces, from page. A block's `band` sets its own, and the bands after it alternate
from there. A body beside the call panel is on the page surface. A body heading is written as `<h2 id="...">` so
links and photos can name it.

Frontmatter text is plain: no Markdown, no links. FAQ answers (`faqs`, and a `faqs` block's `items`) are the
exception: they take Markdown links, and no other Markdown.

### Blocks

Each has a `type`, and may have an `id` and a `band` (`page` or `muted`; not `reviews`).

| type | keys | draws |
|---|---|---|
| `split` | `title`, `paragraphs`, `image`, `imageAlt`, `shape?`, `focus?`, `link?` | words beside a photo |
| `picker` | `title`, `lead?`, `items` (`{ label, href }`), `closing?` | needs in the customer's words, each a tile to its page |
| `cards` | `cards` (paths), `title?`, `lead?`, `columns?` (2, 3 or 4), `shape?` (4/3), `link?` | a card per page: its title, summary and photo (a page's `imageFocus` kept) |
| `reviews` | `label?` | the Google reviews carousel (at least five reviews) |
| `steps` | `title`, `lead?`, `steps` (`{ title, text }`) | numbered steps |
| `photos` | `photos` (a file, or `{ file, alt?, caption?, href?, focus? }`), `title?`, `lead?`, `shape?` (4/3; `own`: each whole, in columns), `link?` | a photo grid |
| `area` | `title`, `text`, `lines` | where the business works, beside contact lines |
| `faqs` | `title`, `kicker?`, `items`; or none of them | questions; with no `items`, the page's own `faqs`, here |
| `contact` | `title`, `text`, `formLabel`, `details` (`{ id, title, lines }`) | the form beside the contact details, every location (`business.locations`) and the enquiry badges |
| `map` | `title`, `text` | the business's map beside a line |
| `cart` | `link` (back to the products), `shipping?` (the shipping calculator: below) | a shop's cart: lines, quantities, subtotal, Check out |
| `wishlist` | `link`, `share?` (the words of a share-by-email link) | the saved products, each with Add to cart and Remove |
| `account` | `action` (`sign-in` or `create`), `fields` (`{ label, type, required?, autocomplete? }`), `button`, `title?`, `text?`, `forgot?`, `aside?`, `link?` | the original's sign-in or create-account form, sending nothing |
| `people` | `people` (`{ name, role?, image?, imageAlt?, focus?, bio? }`), `title?`, `lead?`, `shape?` | each person's photo beside their name, role and bio (`bio` is Markdown: paragraphs and links) |
| `badges` | `items` (`{ file, alt, href? }`), `label?`, `title?`, `lead?` | small logos in a row, each at its own size; `href` opens in a new tab, nofollow |
| `service-area` | `areas` (a name, or `{ name, href }`) or `groups` (`{ title, areas }`), `map?` (`true`: the business's map; or an embed address), `note?`, `title?`, `lead?` | the suburbs served, in columns, beside the map from a laptop up |
| `custom` | `name`, `title?`, `settings?` | a custom component, by name (below) |

Every block takes `after`: `hero`, or a body section's h2 id. `cards`, `photos`, `people`, `badges`,
`service-area` and `custom` placed after a section sit inside the body's column, under that section and its
photos, and drop their `title`, `lead`, `link`, `id` and `band`. Any other block placed there breaks the body: the
sections before it, the block in its own band, then the sections after it (the call panel stays beside the first
part). A contact line is `{ label, key }` for a fact of `business.ts` (`phone`, `email`, `facebook`, `instagram`,
`youtube`, `linkedin`, `x`, `tiktok`) or `{ label, value, href? }`.

**A photo's frame.** `shape` is `own` (the photo's own shape, never cut), `1/1`, `4/5`, `3/4`, `4/3`, `3/2` or
`16/9`. `focus` is the part a cut keeps: `center`, `top`, `upper`, `lower`, `bottom`, `left`, `right`, or `"30% 20%"`
(across, down). A landscape photo in a hero, a split or a person's frame is shown whole unless a `shape` is set; a
portrait one is framed (inner hero 1:1, split and person 4:5). On a phone a tall frame becomes a strip (16:9 in a
hero, 3:2 in a split). Grids and cards default to 4:3. These replace `object-position` rules in `theme.css`.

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

**Badges** (`footer.badges`, `enquiry.badges`: `{ label?, items: [{ file, alt, href? }] }`, `BadgeRow`): a
membership, health funds accepted, an award, as the original shows them: small in the footer under the blurb, and in
the enquiry band and the contact block beside the form. A page with a `badges` block of its own leaves out the
enquiry band's.

**`SiteSettings`** (`data.ts`): `nav`; `infoBar?` (false: no strip above the header; the strip shows the hours and the address, on a desktop only); `header.logoSize?`; `footer` (`blurb`, `columns`,
`addressLabel?`, `logo?`, `social?`, `signup?`, `badges?`); `favicon?`; `schema` (`logo?`, `image?`, `areaServed?`); `services` (`kicker`,
`crumb?`, `area?`); `panel` (`title`, `line?`); `enquiry` (`id?`, `title`, `text`, `note?`, `badges?`); `paths`
(`canonicalPath?`, `linkPath?`, where the live site writes its paths differently).

**`RelatedSettings`** (`related.ts`): `topics` (a path to one noun phrase, with no " and "), `by` (a page's own cards
in order), `pinned?`, `fill?`, `kicker?`, `images?`. A page with no list in `by` has no related block,
unless `pinned` or `fill` is set: then every page but home has one. A block interlinks the site: four cards, the
money pages first, then the most relevant. A card whose photo its page already shows is drawn without it.

### What fails the build

Two pages at one path. A body section missing from `sections`, or out of order. A photo, `after` or link that names
a section or page that does not exist. Two `faqs` blocks with no `items`, or one on a page with no `faqs`. A
`service-area` map with no `business.mapEmbed`. A photo, badge or person with no alt. A photo alt that differs from
the site's `alts`. A `formDefaults` answer the
form does not offer. A related topic or list that names no page. A related block with fewer than four cards, where
the site has four other pages it could link (every other page, where it has fewer; home and stubs aside). A missing
image file.

## The pieces

| Piece | Where | Props (defaults) |
|---|---|---|
| `defineSite({ business, settings, related })` | `lib/site-content.ts` | returns `helpers`, `entries()`, `services()`, `at(path)`, `alt(file)`, `relatedBlock(path)` |
| `siteHelpers(business, options?)` | `lib/site-helpers.ts` | `href(path)`, `asset(file)`: addresses as served; `pic(file, alt)`, `smallPic` (its 800px copy): `{ src, alt, width, height }`; `tile(file, alt, { caption?, to?, focus? })`: a `PhotoGrid` tile; `md(text)`: Markdown as html for `Prose` (`pages.tsx`); and `canonical`, `crumb`, `size`, `pageButtons`, `onDark`, `keepPhone`, `prose`, `faqItems` |
| `SiteLayout` | `SitePages.tsx` | `site`, `fonts`, `children` |
| `homeRoute`, `contentRoutes` | `SitePages.tsx` | `site`, `{ custom? }` |
| `HomeHero` | `heroes.tsx` | `eyebrow`, `title`, `lead`, `buttons`, `image?`, `visual?`, `note?`, `textLink?`, `aspect` ('4/3'), `focus` ('lower') |
| `InnerHero` | `heroes.tsx` | `crumbs`, `eyebrow?`, `title`, `lead?`, `buttons?`, `image?`, `shape?`, `focus?`, `children?` |
| `Section`, `SectionHeading` | `sections.tsx` | `band` ('page'; or `muted`, `tint`, `dark`), `id?`; `title`, `lead?`, `eyebrow?`, `heading` (true) |
| `PhotoGrid` | `blocks.tsx` | `photos`, `narrow` (false), `shape` ('4/3') |
| `PickerTiles` | `blocks.tsx` | `items`, `closing?` |
| `ServiceCards` | `blocks.tsx` | `cards`, `columns` (4), `title` ('p'), `fallback?`, `closing?`, `shape` ('4/3') |
| `Steps` | `blocks.tsx` | `steps`, `title` ('p') |
| `ContactLines`, `CallPanel` | `blocks.tsx` | `items`; `title`, `line?`, `buttons`, `email?` |
| `ContactSplit`, `MapSplit`, `SplitText` | `blocks.tsx` | the form beside the details (`details.extra` under them); the map beside a line; words beside a photo (`shape?`, `focus?`) |
| `People` | `blocks.tsx` | `people` (`{ name, role?, image?, focus?, bio? }`, bio as html), `shape?`, `name` ('h3'), `narrow` (false) |
| `BadgeRow` | `blocks.tsx` | `badges` (`{ src, alt, width, height, href? }`), `label?`, `onDark` (false), `small` (false) |
| `ServiceArea` | `blocks.tsx` | `places?` or `groups?`, `map?` (`{ embed, title }`), `note?`, `group` ('h3'), `narrow` (false) |
| `LocationList` | `blocks.tsx` | `locations` (`{ name, address, note?, phone?, hours, mapLink? }`) |
| `CallMenu` | `CallMenu.tsx` | `lines`, `place` (`header` or `bar`): Call with a list of the header's numbers |
| `EnquiryBand`, `EnquiryCard` | `EnquiryBand.tsx` | `id` ('enquiry'), `heading` (true), `note?`, `defaultValues?`, `badges?` |
| `FaqBand` | `FaqBand.tsx` | `title`, `kicker`, `items`, `band` |
| `RelatedPages` | `RelatedPages.tsx` | `block`, `band`, `heading` (true) |
| `ReviewCarousel` | `ReviewCarousel.tsx` | `business`, `heading` (true), `path?`, `title?`, `kicker?` |
| `BUTTON` | `buttons.ts` | `primary`, `secondary`, `onDarkPrimary`, `onDark` |

More parts are there for a custom component to compose, so common content needs little new code. Their `image` and
`href` are as served (`helpers.asset`, `helpers.href`):

| Part | Where | Props |
|---|---|---|
| `PriceCards` | `sections.tsx` | `prices` (`{ name, price, note?, saving?, feature? }`) |
| `PersonGrid` | `sections.tsx` | `people` (`{ name, role, image, href?, note? }`), `size` ('m') |
| `CardGrid` | `sections.tsx` | `cards` (`{ href, title, text, image, imageAlt }`), `linkLabel` ('Learn more'), `fit` ('cover') |
| `LinkTiles`, `TickList`, `StepList` | `sections.tsx` | `items` (`{ label, note, href }`); `items`, `onDark` (false); `steps` (`{ title, text }`), `columns` (3) |
| `Timetable` | `pages.tsx` | `days` (`{ day, classes: [{ time, with }] }`) |
| `ProductGrid` | `pages.tsx` | `products` (`{ name, image, text }`) |
| `Panel`, `BookPanel`, `HoursTable`, `LocationBlock`, `CtaBand` | `pages.tsx` | a side panel, a booking panel, the hours, the address with its map, a closing band |
| `ResourceLibrary` | `ResourceLibrary.tsx` | `groups` (`{ group, items: [{ label, href }] }`): documents, with a search box |

A custom component named like the part it wraps would clash with it: give it a name of its own (`ClassTimetable`).

## A custom component

Its props (`CustomProps`, `SitePages.tsx`) are what a library block in its place is given:

- `site` and `entry`: the site (`Site`) and the page it is on (`ContentEntry`, its frontmatter in `entry.data`).
- `place`: `band`, `body` (placed `after` a body section: drawn inside the body's column, so no `Section`) or
  `hero` (a page's `heroVisual`).
- `band` and `id`: in a band only. `band` is worked out as a library block's is, the next in the page's alternation
  or the block's own `band`; the component draws its `Section` with both.
- `title`: the block's `title`, as written.
- `settings`: the block's `settings`, as written (any YAML). The component reads its own keys and checks them.

One component serves several pages by `entry.data.path` or by its `settings`. The words it shows come from the
capture, word for word, in the component or in `settings`.

```tsx
// src/app/_components/PriceTable.tsx
import type { CustomProps } from '@/components/site/SitePages';
import { PriceCards, Section, SectionHeading } from '@/components/site/sections';

// The original's prices, by the page they are on.
const PRICES: Record<string, { name: string; price: string; note?: string }[]> = {
  '/massage/': [
    { name: '30 minutes', price: '$60' },
    { name: '60 minutes', price: '$95', note: 'Health fund rebates on the spot' },
  ],
};

export function PriceTable({ site, entry, band, id, title, settings }: CustomProps) {
  const prices = PRICES[(settings.list as string) ?? entry.data.path] ?? [];
  return (
    <Section band={band} id={id}>
      <SectionHeading title={title ?? `Prices at ${site.business.name}`} />
      <PriceCards prices={prices} />
    </Section>
  );
}
```

Pass it to the routes by name: `homeRoute(site, { custom: { PriceTable } })` in `src/app/page.tsx`, and
`contentRoutes(site, { custom: { PriceTable } })` in `src/app/[...path]/page.tsx`. Then place it:

```yaml
blocks:
  - type: custom
    name: PriceTable
    id: prices
    title: Massage prices
    settings:
      list: /massage/
```

Compose it from the library's own pieces where they fit, so it sits in the page's rhythm and takes the theme.

## On a phone

A business with a phone number has a call button in the nav bar and a call-and-book bar along the bottom of the
screen. Both come from the library; a site never removes them.

**Two numbers in the header** (`business.phones`, each `{ label, number, href, header: true }`, labelled as the
original labels them: "Office", "Mobile"): on a desktop the header shows each number under its label; on a phone the
nav bar's Call has a small arrow and opens a list of them, one tap each, and the bottom bar's Call opens the same
list (`CallMenu`). With one number nothing changes.

**Several locations** (`business.locations`, each `{ name, address, phone?, hours?, mapLink?, geo? }`): the
contact block lists every one, with its address, phone, hours and directions. The markup then has the business as
the organisation and one entry for each location, with its own address, phone and hours. `address` stays the main
one (the info bar, the footer, the map block).

## A shop's cart, wish list and account

`ShopLists.tsx`, with `lib/shop-lists.ts`. The cart and the wish list work in the visitor's browser, stored under the
site's own folder, so sites that share an address keep separate carts. Their pages are the `cart` and `wishlist`
blocks; a product page places the rest:

| Piece | Props | Draws |
|---|---|---|
| `AddToCart` | `item`, `choices?` (`{ name, price?, outOfStock? }`), `choiceLabel?`, `outOfStock?`, `cartHref`, `notify?` (the stock alert: below) | the choices as radio buttons, the quantity, Add to cart, and what went in |
| `WishButton` | `item`, `variant` (`card`: a heart on a product card, outside its link; `panel`: a full button) | the heart |
| `CartCount` | none | the count on the header's cart icon (the icon's link must be `relative`) |

An `item` is `{ key, name, href, price?, image? }`, with addresses as the site serves them (`helpers.href`,
`helpers.asset`) and the price as the shop prints it. **Checkout and signing in send nothing.** Check out says nothing
was ordered and offers the phone, and the store where customers walk in (`bookingAction.icon: 'pin'`). The account
forms are the original's, field for field and in its words: sign-in's `forgot` is the reset form it opens in place
(`{ label, text, field, button, cancel }`), and `aside` the panel beside it that leads to creating an account. They
check what is typed as a live form would, then clear the password and say nothing was sent. Their fields have no
names, so not even a submit before the page has loaded carries anything.

## A shop's add-ons: stock alerts, labels, shipping

`ShopAddons.tsx`, with `lib/shop-addons.ts` (what they decide, tested in `scripts/shop-addons.test.mjs`). Each is
built from the original's app, in its words. What would send (an alert, a postcode) checks what is typed, then says
nothing was sent and offers the phone. No field has a name.

| Piece | Props | Draws |
|---|---|---|
| `StockAlert` | `words`, `product`, `choice?`, `country?` (default `AU`), `reach` | the alert box: Email or SMS (with the calling codes, `country` first), the button, the privacy line |
| `PictureLabels` | `labels`, `size` (`main` or `card`), `clear?` (a heart in the top-right corner) | round stickers in a picture's corners, inside its `relative` box and outside its link |
| `LabelBadges` | `labels` | a product page's badges under its title, each with its `hint` |
| `ShippingCalculator` | `words`, `countries`, `reach` | country, state and postcode, then the button |

- **Stock alert.** `AddToCart`'s `notify` (`{ words, reach, country? }`) shows it above the button when the product
  or the chosen choice is out of stock. Out-of-stock choices can then be chosen. `words`: `title`, `text`, `email`,
  `sms?`, `emailPlaceholder`, `phonePlaceholder?`, `button`, `privacy?`, `empty`, `invalidEmail`, `invalidPhone?`.
- **Labels.** A site writes the original's rules as `LabelRule`s: words, `tone`, `icon?`, `place` (`picture` or
  `badge`), `corner?`, `pages` (`product`, `collection`, `home`, `search`, `other`), and conditions (`stock`, `tags`,
  `notTags`, `products`, `price`). `labelsFor(product, rules, page, place)` gives the labels to draw. A listing
  written for the browser carries the tags `ruleTags(rules)` names.
- **Shipping.** The `cart` block's `shipping`: `title` (with `{location}`), `postcode`, `button`, `note?`, `country?`,
  `state?` and `countries` (`{ name, code, states?, state?, postcode? }`, `postcode` a pattern). It sits under the
  cart's lines.

## Enquiry forms

`EnquiryForm` draws the business's `enquiryForm` from `business.ts`: a visible label on every field, required
fields marked, the right input types and autofill hints, and tap-height fields. A field is `{ name, label, type,
required?, options?, hint?, placeholder?, autoComplete?, half?, accept?, max? }` (`EnquiryField`, `lib/business.ts`;
`half` sits beside the next `half` field on a wide screen). Its `type` is `text`, `email`,
`tel`, `textarea`, `select`, `radio`, `checkbox`, `checkboxes`, `date`, `time`, `datetime` or `file`. A `checkbox`'s
label, and any field's `hint` (one line under it), may link a page, written as Markdown: `I agree to the
[terms](/terms/)`. **It sends nothing.** A valid
submit is replaced by a note saying nothing was sent, with the phone number to call. Before a
site goes live, the form has to be connected to somewhere that receives it.

## Reviews

`src/lib/reviews.ts` holds the display rules and `ReviewCarousel` applies them: real five-star Google reviews, word
for word; the rating shown only at 4.7 or above and the count only at 30 or more; at least five reviews or no
carousel; labelled a selection, with a link to all of them. The label says "Recent" only where no review shown is a
year old or more. A regulated health business shows none (`regulatedHealth: true`).

**Each page shows its own reviews first.** A review may name the pages it is about (`about: ['/services/x/']`: a
service, or a shop's category), decided by reading it, never by a keyword; a review about the business in general has
none. A carousel holds twelve. On the home page they are the newest, drawn where the page lists the block (list it first
to put it straight under the hero). On any other page they are the reviews about that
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
| A link | `npm run check:links` fails a link or old address that goes nowhere, a link to a section (`#id`, `/services/#gas`) whose page has no such id, and an id given twice on one page |
| A photo | `npm run check:photos` fails a page that shows one photo twice (a section photo repeating the hero). It lists to look at: same-named sizes; photos that look alike in a product grid (a box marked `data-area="products"`, or cards with Add to cart); one alt on different photos; one photo with different alts |
| How a page looks | `npm run check:look` (`-- --port <n>` checks the build you already serve there), then look at the pages: `npm run serve` (it applies the redirects), `npm run shoot` (`--width 320,1024` for other widths; with no `--out`, files are named by page in `.look/shots/`), and `npm run tiles -- <shot.png>` to cut a tall shot into screens |
| Tokens | `npm run tokens:text-scale` |

The npm scripts: `check`, `lint`, `typecheck`, `build`, `dev`, `serve`, `test`, `check:look`, `check:links`,
`check:photos`, `check:text-scale`, `tokens:text-scale`, `check:page`, `check:plan`, `check:claims`, `checks`,
`capture`, `inventory`, `sheet`, `shoot`, `tiles`, `assemble`, `foundation`, `built-text`, `log`, `estimate`,
`legal:source`, `check:legal`. Each one in `scripts/` prints its options with `npm run <name> -- --help`.

## A redesign's own files and tools

| File | Written by | Holds |
|---|---|---|
| `capture/` | `npm run capture`, `npm run inventory` | the original site ([capture.md](capture.md)) |
| `plan.json` | the plan | pages, redirects, jobs, brand, and the business's country (`region`), whose rules are `references/legal/<region>.md`. `npm run check:plan` fails one that loses a page or a job |
| `src/content/redirects.json`, `public/images/`, `public/resources/` | `npm run assemble` | the plan's redirects, and each photo and document the site names, copied from the capture |
| `.built/` | `npm run built-text` | the built site as a visitor reads it, a text file a page. `--parts 25` splits a large site's fact check into parts; `--new` leaves out the pages a preview built and checked, where their words have not changed; `--changed` keeps only the pages whose words changed since the last check |
| A page file | a writer | `npm run check:page -- <file>` checks one page against the contract and the plan, without building |
| `claims.json`, `fact-check.json` | the fact check | what the owner must settle and what must change, each with the original's words for it. `npm run check:claims` fails a quote it cannot find |
| `legal/` | the optional legal pass | `report.md`, numbered concerns for the person to choose from; `report.json`, the same for the check; `sources/`, each law or guidance page quoted, saved as text with its address and the date read (`npm run legal:source`). `npm run check:legal` fails a quote it cannot find in its source |
| `run.json` | `npm run log` | each run (a preview, a full build): its steps' start times, when it finished, the main session's tokens. `npm run -s log` prints the last run |
| `run-agents.jsonl` | the plugin's hook | one line for each agent that finished: its token counts and times. Nothing else from its transcript |
| `competitors/`, `questions.json` | a new site's run; the plan | three competitors that rank, captured as sites are, for their structure only; what the plan asks the business |
| `estimate.json`, `plan-preview.json` | `npm run estimate`; the full build | what the full build should take, from the preview's figures; and the preview's plan, which the full plan carries on from |
