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
| The article layout | `src/components/guides/` (`ArticlePage.tsx` puts it together), `src/lib/guide.ts`, `guideView.ts`, `author.ts` |
| The site shell (header, footer, menu, trail) | `src/components/layout/`, `common/`, `marketing/`, `seo/` |
| The content contract and its checks | `src/lib/site-content.ts` |
| Page plumbing (links, images, buttons) | `src/lib/site-helpers.ts` |
| A link to a page of the site | `src/components/common/Link.tsx`: a plain `<a>`, so a click loads the page whole. `npm run build` then deletes the page data Next writes for changing pages in place (`scripts/drop-route-data.mjs`): nothing asks for it, and it is about half of a large site's upload |
| The business's facts | `src/content/business.ts` (`Business`: "The shared parts", below) |
| Site-wide settings | `src/content/data.ts` |
| The related-pages plan | `src/content/related.ts` |
| The pages | `src/content/pages/*.md`, `src/content/services/*.md`, `src/content/articles/*.md` |
| Old addresses to redirect | `src/content/redirects.json` |
| The host (Cloudflare) and the enquiry form's sender | `wrangler.jsonc`, `worker/` ("Enquiry forms") |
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
| `src/content/articles/*.md` | every blog post or article the plan keeps |
| `src/app/theme.css` | the brand, as token values |
| `src/app/layout.tsx` | the brand's fonts (next/font), passed to `SiteLayout` |

`src/app/page.tsx` and `src/app/[...path]/page.tsx` are a few lines each and change only to pass custom components.

## The content contract

Every frontmatter is strict: a key the library does not read fails the build. Paths are the live site's own.

**Every page** (`pages/*.md` and `services/*.md`): `title`, `path`, `metaTitle` (70 characters at most),
`metaDescription` (170 at most), `h1`, `lead`, `image` and `imageAlt` (empty or absent for no photo), `imageShape`
and `imageFocus` (the hero photo's frame: below), `kicker`, `sections` (the body's h2 and h3 ids in order), `photos`
(`{ file, alt, section, focus? }`, each under its h2), `blocks`, `faqsTitle` and `faqs` (`{ q, a }`), `formDefaults`
(a form field's starting answer, in the enquiry band's form and a `contact` block's), `enquiry` (`false` for none, or
`{ id?, title?, text? }`). The six from `title` to `lead` are required.

**A fixed page** adds `summary`, `buttons` (default true), `action` (below), `rating` (home only), `heroBadge` (home
only: the badge on the hero photo, below), `panel` (default true: the body beside the call panel) and
`alts` (one alt per photo for the whole site). Home needs an `image` and a
`kicker`, and has no body: its content is its blocks. `heroVisual` names a `custom` component drawn in the hero in
place of the photo.

**A page's own main action** (`action: { label, href }`), for a page whose job is not the site's booking
(a shop, gift cards, a course sign-up): `href` is a page of the site or the business's own link, as the capture holds
it. It is the page's filled button in the hero, the call panel and the enquiry band, with booking and Call outlined
after it. It takes booking's place in the phone's floating button.

**A service** adds `menuLabel`, `order` and `summary`, all required.

**An article** (`articles/*.md`: a blog post, a news item, a guide) keeps the original post's address and words. It
takes every page's keys but `kicker` and `imageShape`, and no blocks but a bare `- type: faqs`, and adds:
`published` and `updated` (`YYYY-MM-DD`: the post's own dates, from its text or its markup's `published:` line in the
capture, or the business's; none where neither states one, never the day it was written), `author` (`{ name, role?,
image?, bio?, url? }`: a real person the post or the business names, their role and bio in its words, `image` their
own photo; none, and the business is the author, never a made-up name), `tag` (the post's own category), `takeaways`
(its own main points, for "The short answer") and `summary` (its card's line). Its `h1` is the hero's heading, its
`lead` the standfirst under the hero. It is drawn in the article layout: the hero with the trail (Home, the page that
lists the articles, the article), the tag, the date ("Updated" where it has both), the reading time and the byline,
beside its photo (a plain card with a book mark on a wide screen where it has none); then "In this article", its h2s,
sticky beside the body on a wide screen and folded above it on a phone; the standfirst, the short answer, the body
(its `photos` under their h2s, a Markdown quote as a pull quote), the author's box and a link back to the list; its
questions; its related cards (related.ts, an article drawn with its date and reading time); and the enquiry band. Its
markup is a BlogPosting whose `author` is the byline's name (a Person working for the business, or the business), its
dates only those it has, and the trail as a BreadcrumbList. The page that lists the articles is a fixed page with the
`articles` block; each article is linked from there and from related cards, never the menu or the footer.

**A page is drawn in the plan's order, and nothing else moves a block.** Its hero; the blocks with `after: hero`;
its Markdown body, with each block placed `after: <h2 id>` under that section; its other `blocks` in the order
listed; its `faqs` (at `#faqs`); its related block; then the closing enquiry band. To put a block first (the
reviews, a form), list it first with no body, or give it `after: hero`. A shop's listing page shows its products
straight under the hero: the custom block that lists them is its first `after: hero`, and its text goes under them
(`check:page`). The page's `faqs` come after the last block,
unless a `faqs` block with no `items` stands in the list: they are drawn there. The bands under the hero alternate
between the page and muted surfaces, from page. A block's `band` sets its own, and the bands after it alternate
from there. A body beside the call panel is on the page surface. A body heading is written as `<h2 id="...">` so
links and photos can name it.

**A picture** is a WebP, PNG or JPEG named `/images/<name>`, or an illustration the art step drew where the plan
marks one (`agents/art.md`): an SVG named `/images/art/<name>.svg`, sized by its viewBox and placed like a photo, in
any frame (`image`, `photos`, a `split`'s), its alt beginning "Illustration:". An SVG anywhere else fails the build.
The build serves every photo as WebP, at the widths each page draws it (`scripts/sized-images.mjs`), whatever its
format in `public/images/`; the files there stay as they are. A custom component draws a photo with next/image's
`<Image>` and gives it a `sizes` that says how wide it is drawn (`sizes="(min-width: 1024px) 33vw, 100vw"`), so a phone
fetches a phone's copy; the opening photo, the page's largest paint, also gets `priority` and `fetchPriority="high"`.
A link or button is at least 24x24px, 44 where the design has room.

Frontmatter text is plain: no Markdown, no links. FAQ answers (`faqs`, and a `faqs` block's `items`) are the
exception: they take Markdown links, and no other Markdown.

Every link to another site opens in a new tab with `rel="nofollow noopener"`: the library's links get it from
`outside(href)` (`src/lib/outside.ts`), and a Markdown link gets it by itself. One in a custom component is a `Link`,
which adds both, or spreads `{...outside(href)}`; one written as HTML writes the two itself. Lint fails a component's
`<a>` to another site or a new tab without nofollow, and `npm run check:links` any link in the build without it.

**What the library adds around the words.** The hero: the `kicker` over the h1 (a service page's is `data.ts`'s
`services.kicker` unless it sets its own), then Call and the main button (`buttons: false` drops them; a button to the
page it is on is left off); on home, the site's badges ("Badges", below). On home a long h1 is set smaller, so it
stays at three or four lines beside the photo: from 41 characters at 60/72 of `--site-hero-size`, from 50 at 52/72
(`src/lib/hero-title.ts`). The body: every section has an h2. A service page is drawn in a fixed order: the hero, the
key facts, its first (headline) section, its `reviews` and `video` blocks (whatever their `after`), its other
pictured sections, then the sections without a picture beside the call panel. Each pictured section (one to three
pictures in all) is across the page beside its picture, in a 4:3 frame, sides alternating with the page's other
splits; two photos of one section with a `caption` each are a pair (a before and an after), one above the other,
captioned, and count as one picture. A section with a picture after one without fails the build. On home, a `video`
block is drawn near the end, by itself, before a closing `map`, `area` or `service-area` block. On a fixed page, beside the call panel unless `panel: false`, each of its `photos` in a grid under its h2. An h2
with the id `photos` gathers them all, on any page. The page's `faqs`: under "Common questions" unless `faqsTitle` says otherwise. The closing
band (id `enquiry`, unless `data.ts` sets another): on a service page "Ask us about" its `menuLabel`, the first letter
lowered; on a fixed page `data.ts`'s `enquiry.title`. A `contact` block's id is `enquiry` too unless it sets one, so
its page sets `enquiry: false`. A card in a `cards` block shows its page's title, `summary` (a fixed page with none:
its whole `lead`) and hero photo; a related card's line is the `summary`, else the shorter first sentence of the
`lead` and the `metaDescription`.

### Blocks

Each has a `type`, and may have an `id` and a `band` (`page` or `muted`; not `reviews`).

| type | keys | draws |
|---|---|---|
| `split` | `title`, `paragraphs`, `image`, `imageAlt`, `shape?`, `focus?`, `link?` | words beside a photo. Every band that sets words beside a picture (a `split`, a `video`, a `badges` block with an `image`, a `people` block of one person with a photo and a bio, a service page's pictured section) takes its side from the page: the first picture on the left, mirroring the hero's on the right, then alternating down the page; bands without a picture between them neither count nor reset it. No block sets its own side |
| `video` | `title`, `youtube` (the id), `videoTitle` (its title on YouTube), `paragraphs`, `quote?`, `cite?`, `image?`, `portrait?`, `link?` | a YouTube video beside its words: a lead in the business's own words (who speaks, what the job was), a quote from the video's caption or transcript where the capture has one, `link` a button. The video plays from youtube-nocookie only when tapped, over `image` (the business's photo) or the video's own still; on a phone the words come first. data.ts `loads.frames` lists `https://www.youtube-nocookie.com`, and `loads.images` `https://i.ytimg.com` where there is no `image`, or the build fails. Every video is this block, never a custom component |
| `picker` | `title`, `lead?`, `items` (`{ label, href }`), `closing?` | needs in the customer's words, each a tile to its page |
| `cards` | `cards` (paths), `title?`, `lead?`, `columns?` (3; or 2 or 4), `shape?` (4/3), `link?` | a card per page: its title, summary and photo (a page's `imageFocus` kept) |
| `reviews` | `label?` | the Google reviews carousel (at least five reviews) |
| `key-facts` | `items` (exactly three `{ icon?, title, text }`), `title?` | three of the business's own selling points for the page, each an icon on a disc, a bold title (40 characters at most) and one line (100): across from a tablet, stacked on a phone. Placed `after: hero` it is the hero's foot, on its surface, unless it names a `band`, with 24px above and below. `icon`: `check` (default), `clock`, `calendar`, `pin`, `phone`, `quote`, `award`, `shield`, `badge`, `wrench`, `hammer`, `car`, `truck`, `home`, `users`, `percent`, `file`, `star`, `droplet`, `leaf` |
| `steps` | `title`, `lead?`, `steps` (`{ title, text }`) | numbered steps; the columns follow the count, never one card alone in a row: 3 across from a tablet, 5 as 3 + 2 then one row from 1280px, 4 and 6 in pairs then 4 or 3 across |
| `photos` | `photos` (a file, or `{ file, alt?, caption?, href?, focus? }`), `title?`, `lead?`, `shape?` (4/3; `own`: each whole, in columns), `link?` | a photo grid |
| `area` | `title`, `text`, `lines` | where the business works, beside contact lines: the home page's area sentence (below) where `business.ts` has no `mapEmbed` |
| `faqs` | `title`, `kicker?`, `items`; or none of them | questions; with no `items`, the page's own `faqs`, here |
| `contact` | `title`, `text`, `formLabel`, `details` (`{ id, title, lines }`) | the form beside the contact details, every location (`business.locations`) and the business's badges (as the enquiry band's) |
| `map` | `title`, `text` | the business's map beside a line. On the home page, the line is the area sentence: where the business is based and the main area it serves, naming at most ten suburbs (plan.json `serviceArea.named`, from `npm run areas`), never a list |
| `cart` | `link` (back to the products), `shipping?` (the shipping calculator: below) | a shop's cart: lines, quantities, subtotal, Check out |
| `wishlist` | `link`, `share?` (the words of a share-by-email link) | the saved products, each with Add to cart and Remove |
| `account` | `action` (`sign-in` or `create`), `fields` (`{ label, type, required?, autocomplete? }`), `button`, `title?`, `text?`, `forgot?`, `aside?`, `link?` | the original's sign-in or create-account form, sending nothing |
| `people` | `people` (`{ name, role?, image?, imageAlt?, focus?, line?, bio? }`), `title?`, `lead?`, `shape?` | a card each: the photo over the name, role and `line` (one short line, 120 characters at most). The columns follow the count, so a row has no empty place: 3 or 4 across from a tablet, 5 as 3 + 2 then one row from 1280px; one or two keep about the size of a card four across. A person with no photo gets a tinted card of words as tall as the others in its row, never a stand-in face. Where anyone has a `bio` (Markdown: paragraphs and links), each photo beside the name, role and bio instead |
| `badges` | `items` (`{ file, alt, href? }`), `label?`, `title?`, `lead?`, `image?`, `imageAlt?`, `shape?`, `focus?` | small logos in a row, each at its own size; `href` opens in a new tab, nofollow. With an `image`: the title, lead and logos beside the photo, framed as a split's, stacked on a phone |
| `service-area` | `areas` (a name, or `{ name, href }`) or `groups` (`{ title, areas }`), `map?` (`true`: the business's map; or an embed address), `note?`, `title?`, `lead?` | the suburbs served, in columns, beside the map from a laptop up. Only on the original's own areas page (plan.json `serviceArea.areasPage`): `check:plan` and `check:page` fail it anywhere else, and any paragraph, list or line naming more than ten of the claimed suburbs, as Google's spam policies count such lists as keyword stuffing |
| `articles` | `title?`, `lead?` | every article as a card, newest first: its photo over its date, reading time, title and `summary`. On one fixed page, the list the articles' trail leads back to |
| `custom` | `name`, `title?`, `settings?` | a custom component, by name (below) |

Every block takes `after`: `hero`, or a body section's h2 id. `cards`, `photos`, `people`, `badges`,
`service-area` and `custom` placed after a section sit inside the body's column, under that section and its
photos, and drop their `title`, `lead`, `link`, `id` and `band`. Any other block placed there breaks the body (so
does a `badges` block with an `image`): the
sections before it, the block in its own band, then the sections after it (the call panel stays beside the first
part). A contact line is `{ label, key }` for a fact of `business.ts` (`phone`, `email`, `address`, `facebook`,
`instagram`, `youtube`, `linkedin`, `x`, `tiktok`) or `{ label, value, href? }` (`href` a `tel:`, `sms:`, `mailto:`
or another site's address). `address` is `business.address` on one line, linked to `business.mapLink` where set.
The `contact` block shows the address only as such a line or from `business.locations` (one location will do).

**A photo's frame.** `shape` is `own` (the photo's own shape, never cut), `1/1`, `4/5`, `3/4`, `4/3`, `3/2` or
`16/9`. `focus` is the part a cut keeps: `center`, `top`, `upper`, `lower`, `bottom`, `left`, `right`, or `"30% 20%"`
(across, down). A landscape photo in a hero, a split or a person's frame beside a bio is shown whole unless a
`shape` is set; a portrait one is framed (inner hero 1:1, split and person 4:5). On a phone a tall frame becomes a
strip (16:9 in a hero, 3:2 in a split). Grids and cards default to 4:3, and a person's card to 4:5. These replace
`object-position` rules in `theme.css`. On the home page and a service page (both wear the home hero) `imageFocus` is the part kept by the phone's 2:1 strip (5:2
from 640px) and the 4:3 frame (`imageShape`) beside the words from 1024px; default `lower`. The home hero's photo always
fills its frame, whatever its size. On other pages, a photo under 640px both ways is never cut.

### Settings

**The footer's sign-up box** (`footer.signup`, `FooterSignup`): a newsletter sign-up at the top of the footer on
every page, for a site whose original has one: `title` and `text?` (the original's own words), `label?` (the email
field's, default "Email address"), `button?` (default "Subscribe"), and `send?` (`action`, `emailName`, `fields?`:
where the original's form posts). Until the site goes live a submit sends nothing and says so, as the enquiry form
does, and `send` is in no page. In live mode (`live.mode: 'live'`) the box is a plain form post to `send`, so the
list stays on the service the business already uses, with no key and no server; the visitor sees that service's own
page after. Unproven: it has not been run against a real service.

**Measuring** (`business.live.analyticsId`, `Measure`): with a GA4 measurement ID set, every page loads Google's tag
and sends an event when a visitor presses a phone number (`call_click`), an email address (`email_click`), a map link
(`directions_click`) or a booking button that leaves the site (`booking_click`), sends the enquiry form
(`generate_lead`), uses the sign-up box (`newsletter_signup`) or opens the chat (`chat_open`). A link is measured by where it goes, so one in a
custom component or in body text counts too. Each press says where it was (`area`): `strip`, `hero`, `bar`,
`enquiry`, `contact`, else `header`, `footer` or `page`. A custom component names its own with `data-area` on its
wrapper. No event carries anything a visitor typed. With no ID nothing is loaded or sent, and a wrong ID fails the
build.

**Chat** (`business.chat`, `ChatButton`): where the original has a chat (the inventory's `addons`, kind `chat`), the
new site keeps it: a button in the bottom corner with the original's words (`label`, default "Chat with us"), that
opens a chat window with the original's opening message (`greeting`, word for word).
A visitor can write and send, but nothing is sent: the message is marked "Not sent", with the phone and email. That
stays so in live mode: a chat message has no address to answer, so it does not go through the enquiry form's
sender. It is the site's one floating button: the pages draw no `FloatingAction`, and on a phone it looks and hides as
that does (over the hero, the enquiry band and the contact block), never while its window is open; on a desktop it
stays. Going live is meant to connect the business's own service (`provider`, `script`): not built yet. Shopify Inbox is made for Shopify's own storefront, so test it on the new host before promising it.

**Badges** (`footer.badges`, `enquiry.badges`: `{ label?, items: [{ file, alt, href? }] }`, `BadgeRow`): a
membership, health funds accepted, an award, as the original shows them: small in a row across the footer's whole width,
centred, and in the enquiry band and the contact block beside the form, which show all of the business's: the enquiry
band's own, then the footer's, each once, wrapping (`label` only where the enquiry band's own are all). A page with a
`badges` block of its own leaves them out there. The home hero shows one, the business's best (a licence or registration, then a trade membership, then
an award), alone on a small white card: on a desktop over the photo's bottom edge, on a phone on the
photo strip's bottom corner, so Call stays where it was; on the left, or the right where the photo's `imageFocus` is
left of centre; under a `heroVisual`. `heroBadge: { file, caption }` in home.md sets it: `file` one of the site's
badges (the footer's, the enquiry band's, a home `badges` block's; default the footer's first, else the enquiry band's),
`caption` the business's own words for it, read as the badge's alt text, never shown (default its alt). `heroBadge: false` leaves it out; a site with none has no
card. A badge file is WebP, PNG or JPEG, never SVG: the build reads each one's size and fails on an SVG.

The menu, the footer, the other settings and the related block: "The shared parts", below.

### What fails the build

Two pages at one path. A body section missing from `sections`, or out of order. A photo, `after` or link that names
a section or page that does not exist. Two `faqs` blocks with no `items`, or one on a page with no `faqs`. A
`service-area` map with no `business.mapEmbed`. A photo, badge or person with no alt. A photo alt that differs from
the site's `alts`. A `formDefaults` answer the
form does not offer. A related topic or list that names no page. A related block with fewer than four cards, where
the site has four other pages it could link (every other page, where it has fewer; home and stubs aside). A missing
image file. The `articles` block on two pages, or on a service or an article. An article with a block other than a
bare `faqs`, a date that is not `YYYY-MM-DD`, after today, or an `updated` before its `published`. In live mode, a
site not fully set ("Preview or live"). Dangerous HTML in a page's text, its body or its frontmatter, listed by file
and line: a script, style sheet, frame, object or embed, inline SVG, a `meta`, `link`, `base` or form tag, an `on...`
attribute, a link or file address that is not http(s) (a link may also be tel:, mailto: or sms:), or hidden content (a
`hidden` or `aria-hidden` attribute, a hiding class or inline style, `noscript`). Markdown would put it on the page as
it is, and it is most likely from a hacked original: remove it (a genuine embed is a block or custom component, its
site in data.ts `loads`) and record it in `.handoff/site-findings.md`, `- <the original page's address>: <what it
held>`, which the hand-over tells the owner. Ordinary formatting passes (bold, a line break, a heading, a table, a
plain link or image, a comment), but write it in Markdown. A map that is not a Google Maps embed address
(`business.mapEmbed`, a `service-area` block's `map`). A page that loads from another site the security headers
block (below).

## The pieces

| Piece | Where | Props (defaults) |
|---|---|---|
| `defineSite({ business, settings, related })` | `lib/site-content.ts` | returns `helpers`, `entries()`, `services()`, `at(path)`, `alt(file)`, `relatedBlock(path)` |
| `siteHelpers(business, options?)` | `lib/site-helpers.ts` | `href(path)`, `asset(file)`: addresses as served; `pic(file, alt)`, `smallPic` (its 800px copy): `{ src, alt, width, height }`; `tile(file, alt, { caption?, to?, focus? })`: a `PhotoGrid` tile; `md(text)`: Markdown as html for `Prose` (`pages.tsx`); and `canonical`, `crumb`, `size`, `pageButtons`, `buttonsFor(action?)`, `ownAction`, `onDark`, `keepPhone`, `prose`, `faqItems` |
| `SiteLayout` | `SitePages.tsx` | `site`, `fonts`, `children` |
| `homeRoute`, `contentRoutes` | `SitePages.tsx` | `site`, `{ custom? }` |
| `HomeHero` | `heroes.tsx` | home and service pages: `crumbs?` (a service page's), `eyebrow?`, `title`, `lead`, `buttons`, `image?`, `visual?`, `note?`, `textLink?`, `credential?` (`{ badge, caption }`, the caption its alt), `aspect` ('4/3'), `focus` ('lower') |
| `InnerHero` | `heroes.tsx` | every other page: `crumbs`, `eyebrow?`, `title`, `lead?`, `buttons?`, `image?`, `shape?`, `focus?`, `children?` |
| `Section`, `SectionHeading` | `sections.tsx` | `band` ('page'; or `muted`, `tint`, `dark`), `id?`, `foot` (false: the foot of the band above, its padding inside); `title`, `lead?`, `eyebrow?`, `heading` (true) |
| `PhotoGrid` | `blocks.tsx` | `photos`, `narrow` (false), `shape` ('4/3') |
| `PickerTiles` | `blocks.tsx` | `items`, `closing?` |
| `ServiceCards` | `blocks.tsx` | `cards`, `columns` (4), `title` ('p'), `fallback?`, `closing?`, `shape` ('4/3') |
| `Steps` | `blocks.tsx` | `steps`, `title` ('p') |
| `KeyFacts` | `blocks.tsx` | `facts` (`{ icon?, title, text }`), `title?` |
| `ContactLines`, `CallPanel` | `blocks.tsx` | `items`; `title`, `line?`, `buttons`, `email?` |
| `ContactSplit`, `MapSplit`, `SplitText` | `blocks.tsx` | the form beside the details (`details.extra` under them); the map beside a line; words beside a photo (`paragraphs?`, `shape?`, `focus?`, `children?` under the words) |
| `People` | `blocks.tsx` | `people` (`{ name, role?, image?, focus?, line?, bio? }`, bio as html), `shape?`, `name` ('h3'), `narrow` (false): `PeopleCards` unless anyone has a bio |
| `PeopleCards` | `blocks.tsx` | `people`, `shape` ('4/5'), `name` ('h3'), `narrow` (false: three across at most); columns by count (`PEOPLE_COLUMNS`) |
| `BadgeRow` | `blocks.tsx` | `badges` (`{ src, alt, width, height, href? }`), `label?`, `onDark` (false), `small` (false), `tight` (false: 32px tall on a phone, as `small` from lg), `end` (false: lined up on the right), `className?` |
| `ServiceArea` | `blocks.tsx` | `places?` or `groups?`, `map?` (`{ embed, title }`), `note?`, `group` ('h3'), `narrow` (false) |
| `LocationList` | `blocks.tsx` | `locations` (`{ name, address, note?, phone?, hours, mapLink? }`) |
| `CallMenu` | `CallMenu.tsx` | `lines`: the nav bar's Call, with a list of the header's numbers |
| `EnquiryBand`, `EnquiryCard` | `EnquiryBand.tsx` | `id` ('enquiry'), `heading` (true), `note?`, `defaultValues?`, `badges?`; the band's `pageAction?` |
| `FloatingAction` | `FloatingAction.tsx` | `href`, `label`, `external?`, `icon?`: `mainAction(business)` or the page's action; drawn by each page, but none on a site with a chat (`ChatButton` floats instead); `SiteLayout` keeps its room |
| `FaqBand` | `FaqBand.tsx` | `title`, `kicker`, `items`, `band` |
| `RelatedPages` | `RelatedPages.tsx` | `block`, `band`, `heading` (true) |
| `ReviewCarousel` | `ReviewCarousel.tsx` | `business`, `heading` (true), `path?`, `title?`, `kicker?` |
| `Button`, `buttonVariants` | `common/button.tsx` | `variant`: `primary` (default), `secondary`, `onDarkPrimary`, `onDark`; a link that looks like a button takes `buttonVariants({ variant })` as its class (`BUTTON`, `site/buttons.ts`, is the same classes by name) |
| `Input`, `Textarea`, `Select`, `Checkbox`, `Label` | `common/input.tsx`, `select.tsx`, `checkbox.tsx`, `label.tsx` | the form controls every library form draws: the field box, a tap high, the strong border, danger-coloured where `aria-invalid`; `Label`'s `required` adds the * |
| `StatusBanner`, `FormErrorSummary` | `common/status-banner.tsx`, `form-error-summary.tsx` | `tone` (`danger`, `warning`, `success`, `info`); a form's list of problems at its top, each a link to its field, with `useErrorSummary` |
| `ArticlePage`, `ArticlesBand` | `guides/ArticlePage.tsx` | `site`, `entry`: an article's whole page; `site`, `block`, `band`: the `articles` block |
| `GuideArticle` | `guides/GuideArticle.tsx` | `guide` (`GuidePage`), `author`, `trail`, `tag?`, `imageStyle?`, `placeholder`, `backLink?`, `children` (the body) |
| `GuideContents` | `guides/GuideContents.tsx` | `sections` (`{ id, text }`): "In this article", a dot on the section being read; none under two sections |
| `GuideByline`, `GuideAuthorBio` | `guides/GuideAuthor.tsx` | `author` (`{ name, person, role, bio, photo }`): the hero's byline, the box at the end; no photo, the initial on a disc |
| `GuideCards`, `GuideIndex` | `guides/GuideCards.tsx`, `GuideIndex.tsx` | `related` (`{ kicker, title, links }`), `guides`, `icon`; `guides` (`GuideCard[]`) |
| `GuideTrail` | `guides/GuideTrail.tsx` | `trail` (`{ href?, label }`, the page itself last, with no `href`) |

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

**Another site's frame or script.** The build writes `out/_headers`, security headers for the host with a
Content-Security-Policy that lets in only the site itself and what its settings name: the map, Google Analytics (with
`live.analyticsId`) and, live, the sign-up box's post. A custom component that loads from another site (a video's
frame, a booking system's frame or script) names each origin in data.ts `loads`, by what it loads:
`loads: { frames: ['https://www.youtube-nocookie.com'] }`; `scripts`, `connect`, `images`, `media` and `styles` the
same way. The build fails a page whose frame, script, image or form goes elsewhere, naming the origin to add; a script
the component adds as it runs isn't in the page to read, so list its origin too.

## On a phone

A business with a phone number has a call button in the nav bar. The site's main button (the header's, or the page's
own action) floats in the bottom-right corner, and hides while the hero, the enquiry band or the contact block is on
screen, where the same button is already in view. Both come from the library; a site never removes them.

**Two numbers in the header** (`business.phones`, each `{ label, number, href, header: true }`, labelled as the
original labels them: "Office", "Mobile"): on a desktop the header shows each number under its label; on a phone the
nav bar's Call has a small arrow and opens a list of them, one tap each (`CallMenu`). With one number nothing changes.

**Several locations** (`business.locations`, each `{ name, address, phone?, hours?, mapLink?, geo? }`): the
contact block lists every one, with its address, phone, hours and directions. The markup then has the business as
the organisation and one entry for each location, with its own address, phone and hours. `address` stays the main
one (the info bar, the footer, the map block).

## The shared parts

What `business.ts`, `data.ts` and `related.ts` hold, and where each part shows. Their exact shapes, each field with
its comment: `npm run -s docs -- Business SiteSettings RelatedSettings`, and any type those name.

### The business's facts

`Business`, in `business.ts`. A fact the original does not give is left out where its field is optional (`?`), else
left empty.

| Field | Holds | Shows in |
|---|---|---|
| `slug`, `url` | the site's key (the draft sets it); the live site's address | the markup's addresses |
| `name` | the name as the business writes it | the logo's alt, the footer's last line, the markup, the form's sent note |
| `phone`, `phoneHref` | the main number as written, and as a link (`tel:+61...`) | every Call button: the header, the heroes, the call panel |
| `phones?` | each line as the original labels it: `{ label, number, href, header?, kind? }` | the footer, and the enquiry band as "Call <label> <number>" (`kind: 'call'`: "Call <number>"; `kind: 'text'`, an `sms:` line: "Text <number>"). Two or more with `header: true`: the header ("On a phone") |
| `email?` | the business's own mailbox | the footer, the call panel, the enquiry band |
| `licences?` | each licence or registration number the original shows, as it writes it: `{ label?, number }`, `label` in its own words ("Electrical contractor licence"), absent where it gives the number alone. One the capture lacks is left out | the footer, under the contact details; the trust line (`services.kicker`) may name one |
| `bookingUrl?` | where the main button goes: a booking system (in a new tab), or a page of the site (`/contact/#enquiry`) | the header, the heroes, the phone's floating button. Without it the heroes have Call alone and the header's button is "Contact us", to `/contact-us/` |
| `bookingAction?` | that button's `{ label, icon, callFirst? }`: icon `calendar`, `quote` or `pin` | absent: "Book online", a calendar, before Call. `callFirst`: Call is the filled button in the heroes and panels; the phone's floating button is still this one |
| `address` | `{ street, suburb, state, postcode, note? }`: `street` empty where the site shows none; `note` a post office box | the info bar, the footer (with no street, the locality under "Contact"), the map block, the markup. `note` shows only in a location's card and `LocationBlock` |
| `locations?` | every location, the main one too: `{ name, address, phone?, phoneHref?, hours?, geo?, mapLink? }` | "On a phone" |
| `geo?`, `mapEmbed?`, `mapLink?` | the place, its map's embed address and its link (the original's own Google Maps link where it has one) | the `map` block, a `service-area` map, directions; `mapLink` links the address in the info bar, the footer, the contact panel and a contact line `{ key: address }` |
| `hours` | rows of `{ days, dayCodes, opens?, closes?, label, appointment? }`: `days` and `label` as a person reads them ("Monday to Friday", "7am – 5pm"), `dayCodes` from `Mon` to `Sun`, `opens` and `closes` as `HH:MM`; `[]` for none | the info bar, the footer, the markup. A row without times is a closed day, unless `appointment: true` |
| `timeZone` | `Australia/Perth` and the like | `LocationBlock`'s open-now line |
| `social?` | profile addresses: `facebook`, `instagram`, `youtube`, `x`, `linkedin`, `tiktok` | the footer, with `footer.social: true`; a contact line, by `key` |
| `logo` | `{ src, width, height }`, its real size | the header, 40px high (48px from 1024px; `header.logoSize: 'tall'`: 56px and 64px, inside the default header), and the footer, 48px |
| `schemaType` | the schema.org type (`Plumber`, `Dentist`, `LocalBusiness`) | the markup |
| `regulatedHealth` | a registered health profession | true: no reviews and no rating |
| `privacy` | the privacy page's path: the plan's page marked `privacy` (a stub in a preview) | every form that asks for details ("Enquiry forms"), and the footer's last line where no column links it |
| `reviews?`, `enquiryForm?`, `chat?`, `live?` | "Reviews", "Enquiry forms", "Chat", "Measuring"; `live.forms`, `live.turnstileSiteKey`: "Enquiry forms"; `live.mode`, `live.searchConsole`: "Preview or live" | |

### The header and the menu

The header holds the logo, which links home; the menu; the phone, or each header line; and the main button. On a
desktop, the info bar above it gives the hours and the address (`infoBar: false` for none). From 1024px the logo
keeps its size: a menu too long for the row puts the phone, then the button, on a small line above the links. On a
phone, the menu folds behind a button beside Call.

`nav` is a list of `{ label, href }`. An item with `items` opens a list (a dropdown on a desktop, a section on a
phone) and draws no link of its own: its `href` is only a key, so the list holds the hub's link too.

### The footer

Top to bottom: the sign-up box (`footer.signup`); the logo (`footer.logo`, else the business's), the `blurb`, the
social links and the badges; the link `columns` (`{ label, links: [{ label, href }] }`); a column made from the
facts: the address under `addressLabel` ("Visit", or "Contact" with no street), linked to `mapLink` where set, the
hours, each phone line and the email, and the licences; then "© <year> <name>.", with the privacy page where no
column links it. The columns hold links only.

### The other settings

`SiteSettings`, in `data.ts`, beyond `nav` and `footer`:

- `services`: `kicker`, over every service page's h1 unless the page has its own; `crumb?`, the trail's middle step
  on a service page (`{ name, path }`: the services page); `area?`, the city in a service's markup.
- `panel`: the call panel beside a page's words: `title`, `line?`.
- `enquiry`: the band that closes every page whose `enquiry` is not `false`: `id?` (default `enquiry`), `title` (a
  service page's is "Ask us about <its menuLabel>"), `text`, `note?` (a line under the form), `badges?`.
- `header.logoSize?`; `favicon?`; `schema` (`logo?`, `image?`, `areaServed?`: the markup's extras); `paths`
  (`canonicalPath?`, `linkPath?`, where the live site writes its paths differently).

### The related block

`RelatedSettings`, in `related.ts`. The block closes every page but home, before the enquiry band. Its cards: the
`pinned` pages, then the page's own list in `by`, then `fill`; never the page itself; four. A page with no list in
`by` has none, unless `pinned` or `fill` is set: then every page but home has one, the contact page too.

A card is its page's `title`, one line (a service's `summary`; else the page's `summary`, or the shorter first
sentence of its lead and its meta description) and its hero photo (`images` names another; a photo the page already
shows is left off). The heading lists the cards' `topics` ("Hot water systems, gas fitting and the team"), so a topic
is a noun phrase in lower case, with no " and ". `kicker?` is the label over it (default "Related pages"). Write each
path as its page's `path` is written, trailing slash and all: a card is matched exactly.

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
[terms](/terms/)`. A label is the field's words alone: the form marks a required field with * and adds a "* Required"
line, so a label holds no asterisk, "(required)" or colon. A `select` opens on a blank "Choose one"; a radio group
starts with none picked. The form is drawn in the enquiry band and the `contact` block, with `submitLabel` on its
button.

**The form checks itself before it sends**, with the worker's own rules (`fieldProblem`, `lib/forms.ts`), so a visitor
sees the worker's words before anything goes. A failed submit lists every problem in a box at the top of the form,
which takes the focus; each line is a link to its field, and each field says its problem under it too
(`aria-invalid`, `aria-describedby`). What was typed stays. Each typed field has a most length by kind (`FIELD_MAX`,
`fieldMax`): 120 characters for a name, 150 an email address, 40 a phone number, 255 any other line, 5,000 a text
box. The box stops typing there (`maxLength`), and the worker refuses past the same number.

**In a preview it sends nothing.** A submit that passes the form's checks is replaced by a note saying nothing was sent, with the phone
number to call (`sentNote` words it otherwise, for a business whose original has no form).

**In live mode it sends** (`live.mode: 'live'` and `live.forms` set: `enquiryEndpoint`, `lib/forms.ts`). The form
posts to the site's worker on Cloudflare (`/api/enquiry`, `worker/enquiry.ts`), which emails it through Resend to
`live.forms.to`, from `live.forms.from`, with the visitor's email address to reply to. Nothing is stored but the
email. Sent: a note says so (and `generate_lead` is measured then, not before). Refused: the worker's reason in the
box at the top, beside its field where it names one; otherwise with the phone and email. The form stays filled in
to try again. `live.forms` is `{ to, from }`: `to` the business's own
inbox, `from` an address on a domain verified in the Resend account whose key is the host's secret
`RESEND_API_KEY`. The worker reads `business.ts` when it is built, so where an enquiry goes is never taken from the
post. The build refuses live mode with a form and no `live.forms`.

The spam checks. The live form adds a trap field only a bot fills in (`_website`: visually hidden, `aria-hidden`,
out of the tab order, no autofill) and how long the form was open (`_elapsed`). The worker refuses a post whose
Origin (or, without one, Referer) is not the site's own, and more than 5 a minute from one visitor's address (the
`ENQUIRY_LIMIT` rate limit in `wrangler.jsonc`: a 429 asking them to wait a minute); it drops a filled trap quietly,
refuses a send within three seconds, and checks the form's own required fields, choices, an email address that looks
like one, lengths (the form's own, above), files (the field's `max`, 10 MB each and in all, and each
file's extension and type against the field's `accept`: with none, photos, PDFs and office documents; never SVG or
HTML) and links (three at most). Any other field posted is ignored. Each refusal is JSON, `{ ok: false, error, message,
field? }`.

**Turnstile**, Cloudflare's check that a person is sending, is on where `live.turnstileSiteKey` is set (the widget's
public site key; `turnstileSiteKey`, `lib/forms.ts`) and its secret is the host's `TURNSTILE_SECRET_KEY`. The live form
then loads Cloudflare's script and widget above the button (a preview loads nothing), and the worker checks each token
with Cloudflare's Siteverify: no token, a refused one, or the site key without the secret, and nothing is sent. The
build's Content-Security-Policy allows `challenges.cloudflare.com` then. LAUNCH.md walks the owner through it.

A custom component that draws `EnquiryForm` itself passes `send={enquiryEndpoint(site.business)}`,
`turnstile={turnstileSiteKey(site.business)}` and `email={site.business.email}`, or it stays a preview's form on the
live site.

Every form that asks for a visitor's details links the privacy page (`business.privacy`) inside it: the enquiry form
under its button, unless a field's label or hint links it already; the sign-up box, a stock alert and the account
forms too. A custom component's form adds `<PrivacyLine href={site.business.privacy} />`
(`components/site/PrivacyLine.tsx`). `check:links` fails a form without one.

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

Collected reviews are kept in `reviews.json` in the project folder:
`{ "rating": 4.8, "count": 115, "url": "<all reviews on Google>", "topics"?: [{ "topic", "count" }], "fiveStar": [{ "author", "date", "text", "about"? }] }`,
newest first: up to 40, so each service has reviews of its own to lead with. There, `about` is what the review is
about in its own words; the plan makes it pages in `business.ts`. `topics` are Google's review topics, which the plan's
services list (`services.json`) ranks by.
What was read from the profile is saved as `capture/gbp.txt`, so the fact check can cite it.

## Preview or live

A site is a preview until `business.live.mode` is `'live'` (`src/lib/live.ts`). The switch changes what is built,
not where it is published.

- **A preview** (`mode` absent or `'preview'`): every page is `noindex` and `robots.txt` disallows everything. That
  is right while the redesign sits anywhere but the business's own domain.
- **Live**: the `noindex` comes off every page but the private ones (a cart, a wish list, an account page keep theirs),
  every page carries Google's verification tag (`live.searchConsole`: the tag's `content` value, from Search
  Console's HTML-tag method), and `robots.txt` allows crawling and names the sitemap. AI crawlers and answer engines
  (GPTBot, ClaudeBot, PerplexityBot, Google-Extended and the rest in `AI_USER_AGENTS`) get a group of their own: the
  whole site but `/api/`, the enquiry form's sender.
- **Every build, preview or live**, writes into `out/`, at the real address (`business.url`): `sitemap.xml` (every
  page but stubs and private pages, home first, each with its `lastmod`), `robots.txt`, `llms.txt` (the business,
  how to reach it, and each page with one line, services first) and `manifest.webmanifest` (the name, the home page's
  description, the favicon), from the routes `src/app/sitemap.ts`, `robots.ts`, `manifest.ts` and `llms.txt/route.ts`.
  A site keeps no `public/robots.txt`: it would clash with the route.
- **The day a page last changed** (`src/content/dates.json`, `scripts/page-dates.mjs`, run first by `npm run build`):
  for each page, a digest of its file and a day. A page whose file is unchanged keeps its day; a new or changed one
  takes the day its file was last written, in `business.timeZone`. So a rebuild, or a fresh copy of the project on a
  host that builds it, moves no date, and no date is made up. The sitemap's `lastmod` and the page's `dateModified`
  come from it. Commit it with the pages. An article's are its own `updated`, else `published`, else none: never the
  day it was rebuilt; it shares as an Open Graph `article` with those dates and the byline's name.
- **Share tags** (`src/lib/page-meta.ts`): every page has Open Graph and Twitter card tags: its meta title and
  description, its address, the business's name, `en_AU`, and a share image at `/og/<path>.jpg` (home's
  `/og/index.jpg`), 1200x630. A preview's point at the live address, as its canonical does: a shared preview link
  shows the title and description, and the image once the site is live.
- **Share images** (`scripts/share-images.mjs`, run last by `npm run build`, into `out/og/`): a page's own hero photo
  (its 1600-px copy) cut to 1200x630 at its `imageFocus`; a page with no photo, or one under 600x315, gets a card: the
  logo on the header's colour (`--surface-page`), the page's h1 on the hero's (`--site-hero-bg`), an `--accent` rule
  and an `--action-primary` bar, in the heading font where the machine has it. About a second for 80 pages.
- **The markup graph** (`src/lib/schema.ts`): every page carries the business (`<home>#business`, its locations
  pointing at it) and the website (`#website`, published by it) once, from the layout, and its own `WebPage`
  (`<page>#webpage`: part of the website, published by the business, its `dateModified` where recorded). Every page but
  home adds its `BreadcrumbList` (`#breadcrumb`, which the page names); a service page its `Service` (`#service`, the
  page's main entity, provided by the business, described by its `lead`, which the page shows); questions are `FAQPage` at the page's own `#webpage`, so they join
  the page rather than make a second one. Nodes point at each other by `@id`, never a second copy.
- **The host's redirects**: after the build, `out/_redirects` holds the plan's old addresses
  (`src/content/redirects.json`), one `<from> <to> 301` line each, in Cloudflare's format. Cloudflare takes 2,000 lines
  at most; each address is written as given, then without or with its last slash while there is room. Left out, and
  listed: an address with a query string (Cloudflare matches none), one holding `*` or `:` (a pattern there), and one
  that is still a page, letter case and all (an old `/Tall-Fences/` beside the page `/tall-fences/` is a redirect,
  though macOS finds one folder). An escape in an address is kept as it is: `%3F` stays `%3F`.
- **The build refuses a half-set live site.** In live mode `npm run build` (so `npm run check`) fails, before
  building, with a line for each: `url` is not the real address (an example, a local name or an IP), the site has an
  enquiry form and no `live.forms`, it has a sign-up box with no `footer.signup.send`, a page is still a stub, or the
  plan has more old addresses than Cloudflare's 2,000. `node scripts/live-check.mjs` runs the same check alone.
- **The going-live guide.** `npm run launch-guide` writes `LAUNCH.md` in the project: this site's steps to go live, in
  order, from its own files (business.ts, data.ts, `src/content/redirects.json`, wrangler.jsonc), for the person or
  their own agent. A private GitHub repo; the Worker on Cloudflare (Workers Builds: `npm run build`, then
  `npx wrangler deploy`) at its free address, still a preview; the domain's email records carried over before it
  moves (a hard stop: it looks up the MX, SPF, DMARC and common DKIM records once, `--no-dns` not); Resend and
  `RESEND_API_KEY` where there is an enquiry form; the `live` block to set; the domain; the checks after (old
  addresses, the sitemap, robots.txt, llms.txt, no `noindex`, a test enquiry, a sign-up, the analytics events); Search
  Console; the old site kept a few weeks. A step the site has no use for is left out. It sets wrangler.jsonc's Worker
  name to the slug while it is still `site`. A full build's finish runs it; run it again after business.ts or the plan
  changes.

## Checks

| Changed | Run |
|---|---|
| Anything | `npm run check` (lint, typecheck, text scale, build, links, photos) |
| A link | `npm run check:links` fails a link or old address that goes nowhere, a link to a section (`#id`, `/services/#gas`) whose page has no such id, an id given twice on one page, and a page or a form asking for details that does not link the plan's privacy page |
| A photo | `npm run check:photos` fails a page that shows one photo twice (a section photo repeating the hero; a logo in a badge row is no photo), and a picture of the site's own a page draws that is not WebP, is over 1920px wide, or is wider than its srcset says. It lists to look at: same-named sizes; photos that look alike in a product grid (a box marked `data-area="products"`, or cards with Add to cart); one alt on different photos; one photo with different alts |
| How a page looks | `npm run check:look`, then look at the pages with `serve`, `shoot` and `tiles` (below) |
| Tokens | `npm run tokens:text-scale` |

The npm scripts: `check`, `lint`, `typecheck`, `build`, `dev`, `serve`, `test`, `check:look`, `check:links`,
`check:photos`, `check:text-scale`, `tokens:text-scale`, `check:page`, `check:plan`, `check:claims`,
`apply-findings`, `checks`, `capture`, `inventory`, `sheet`, `shoot`, `tiles`, `assemble`, `foundation`, `brief`,
`built-text`, `log`, `estimate`, `chrome`, `wordmark`, `legal:source`, `check:legal`, `docs`, `launch-guide`, `handover`,
`page-dates`, `share-images`, `sized-images`. Each one in `scripts/` prints its
options and rules with `npm run <name> -- --help`: that, and these docs, are the reference, not the scripts' source.
`npm run -s docs -- "<heading>"` prints one section of these docs; with no heading, it lists them.

### The build's tools

| Run | Does | Options |
|---|---|---|
| `npm run assemble` | writes the redirects from the plan and a page for each stub of a preview, and copies every photo and document the pages name from `capture/` into `public/` | `--force`: rewrite the stub pages changed since it wrote them |
| `npm run check` | lint, typecheck, text scale, build, links, photos | |
| `npm run build` | checks a live site is fully set (`scripts/live-check.mjs`) and records the day each page last changed (`scripts/page-dates.mjs`), builds `out/`, then turns `.html` folders into files, drops Next's page data, writes `out/_redirects` and makes each page's share image in `out/og/` ("Preview or live") | |
| `npm run serve` | serves `out/` with the redirects, as a host would, until stopped, on 4400 or the next free port | `--port <n>` (that port only), `--open` (opens the default browser), `--root out`, `--redirects <file>`; `--free` prints a free port for a step to serve on, and stops |
| `npm run launch-guide` | writes `LAUNCH.md`, this site's going-live guide ("Preview or live") | `--no-dns` (no email records lookup), `--out <file>` |
| `npm run -s handover` | a full build's hand-over: writes `handover/` from the run's own files, then prints the chat's summary and its numbered menu | `--legal offer\|always\|never` (the legal pass setting), `--at <address>` (where the site is served), `--project <folder>` |
| `npm run check:look` | every page on a 390px phone and a 1440px desktop: overflow, images, the phone's call button, contrast, headings, and tap targets on the phone; dead space warned. The full results go to `.look/look.json` | `--port <n>`: the build served there, else served there; `--only <checks>`; `--json <file>`; `--root <build>`; `--url <live site>` |
| `npm run shoot` | a whole-page shot in headless Chrome, named by page and device in `.look/shots/`. Over 16,384 device pixels it is drawn in parts and joined; it stops at 40,000 CSS pixels | `--url <page>`, or `--list <jobs.json>`: `[{ url, out?, device?, width?, viewport?, selector?, pad?, scale?, clip?, still?, hide?, click? }]`; a url is a full address, or a site path (`/about/`) with `--port <n>`, the port the build is served on. `--out <png>`; `--device phone` (390px at 2x) or `desktop` (1440px, the default); `--width 320,1024` (under 1024 a phone); `--viewport`: the first screen only; `--selector <css>`: one element (`--pad`, `--scale`), an embed too; `--clip x,y,w,h`; `--still`: no animation; `--hide <css>`; `--click <css>`, or `--click menu`: the phone menu open, one screen |
| `npm run tiles -- <shot.png>` | cuts a tall shot into screens, `<shot>-1.jpg` and on, beside it | `--height 1600`, `--width 900` |
| `npm run art` | checks each SVG in `public/images/art/` is shapes and fills only (no text, script, image or outside file; a viewBox; 40 KB at most), renders each into `.look/art/` at 1200px wide, and the set on `.look/art/sheet.png` | `--zoom <name> <x> <y> <w> <h>`: that box at twice the size, to look at a join |
| `npm run wordmark -- "<name>"` | draws the name as a logo into `capture/images/`, and prints its width to its height | `--font "<face>"`, `--weight 700`, `--colour <hex>`, `--tracking 0.02`, `--stack [N]`: the first N words large over the rest (`wordmark-stacked.png`), `--out <png>`, `--fontfile <ttf>` |
| `node scripts/chrome.mjs <url> --eval "<expression>"` | a probe: the expression's value on the page, as JSON, at each width. For more, a script of your own: `launch()`, then `connect(wsUrl)` gives `send`, `once` and `on`; `close()` (`--help`) | `--width 390,1440` (under 1024 a phone; default 1440), `--wait <ms>`. Its profile in `.look/`, removed when it closes |

## A redesign's own files and tools

| File | Written by | Holds |
|---|---|---|
| `capture/` | `npm run capture`, `npm run inventory` | the original site ([capture.md](capture.md)) |
| `services.json` | `npm run services`, then the plan | the business's services, best first: `{ "services": [{ "name", "search", "reasons", "page" }], "notes" }`. `name` is the business's own name for one, `search` what its customers type (its page's `metaTitle` and question headings carry it), `reasons` why it ranks where it does, `page` its page of the plan. Every service has a page; the top one or two are `plan.json`'s `pinned`, the top five its `navServices` (`npm run check:plan`). The profile audit makes the same file. `npm run services -- --help` |
| `plan.json` | the plan | pages, redirects, jobs, brand, the business's country (`region`), and the sections of its rules that apply (`legal`, in `references/legal/<region>/`). `npm run check:plan` fails one that loses a page or a job |
| `src/content/dates.json` | `npm run build` (`scripts/page-dates.mjs`) | the day each page's text last changed, by a digest of its file: the sitemap's `lastmod` and the page markup's `dateModified`. Commit it with the pages |
| `src/content/redirects.json`, `public/images/`, `public/resources/` | `npm run assemble` | the plan's redirects, and each photo and document the site names, copied from the capture |
| `public/images/art/`, `.look/art/` | the art step | the illustrations the plan marks, drawn as SVG; and the set's style (`style.md`), the script that draws it and the renders looked at |
| `.look/brief/` | `npm run brief -- write <batch>` | everything a writer batch needs, in parts for one Read each. `npm run -s brief -- build` prints the part of the plan a build uses |
| `.built/` | `npm run built-text` | the built site as a visitor reads it, a text file a page. `--parts 25` splits a large site's fact check into parts; `--new` leaves out the carried pages an older preview checked, where their words have not changed (a preview has no fact check: with no check recorded, it leaves out none); `--changed` keeps only the pages whose words changed since the last check; `--checked` records the words as checked, and later `--new` and `--changed` runs compare against that record |
| A page file | a writer | `npm run check:page -- <file>` checks one page against the contract and the plan, without building |
| `claims.json`, `fact-check.json` | the fact check | what the owner must settle and what must change, each with the original's words for it, and each fix as `edits`. `npm run check:claims` fails a quote it cannot find; `npm run apply-findings` makes the edits |
| `handover/` | `npm run -s handover` | a short file for each thing to look at after a full build, for the business owner, each item numbered with its pages and what to do: `confirm.md`, `wording.md`, `seo.md` (opportunities, each tied to a file of the run), `left-out.md`, `choices.md`, `problems.md`, `going-live.md`, `legal.md`; `README.md` lists them with counts; `tokens.md`, what the run used beside its estimate. It reads `.handoff/finish.json`, the fact check's result and why there are no reviews, which the finish writes, and `.handoff/site-findings.md`, signs the old site was hacked, which go first in `problems.md` |
| `legal/` | the optional legal pass | `report.md`, numbered concerns for the person to choose from; `report.json`, the same for the check; `sources/`, each law or guidance page quoted, saved as text with its address and the date read (`npm run legal:source`). `npm run check:legal` fails a quote it cannot find in its source |
| `run.json` | `npm run log` | each run (a preview, a full build): its steps' start times, when it finished, the main session's tokens. `npm run -s log` prints the last run |
| `run-agents.jsonl` | the plugin's hook | one line for each agent that finished: its name and id, model, token counts, replies, start and end times, and the path of the Claude Code session file. Nothing else from its transcript |
| `competitors/`, `questions.json` | a new site's run; the plan | three competitors that rank, captured as sites are, for their structure only; what the plan asks the business |
| `estimate.json`, `plan-preview.json` | `npm run estimate`; the full build | what the full build should take, from the preview's figures; and the preview's plan, which the full plan carries on from |
