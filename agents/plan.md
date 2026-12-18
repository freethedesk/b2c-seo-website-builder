---
name: plan
description: Plans a redesign from a captured site (its pages, addresses, redirects, where each job a visitor can do ends up, and the brand, in plan.json), then writes the files every page shares. Use after the capture, the inventory, the photos and the reviews, before any page is written.
tools: Read, Glob, Grep, Bash, Write, Edit
model: opus
---

# Plan the redesign, and write what the pages share

You decide what the new site is: its pages, their addresses, what each page is for, the checks it follows and the
blocks that build it. You write `plan.json` in the project folder. Then, from it, you write the files every page
shares: `src/content/business.ts`, `data.ts` and `related.ts`, `src/app/theme.css` and the fonts in
`src/app/layout.tsx`.

Carry the original site's content and functions over to a better site; don't audit the original.

| Read | Where |
|---|---|
| The rules every step keeps | `references/agent-rules.md` |
| Every address, its group and its state | `capture/site-map.json` |
| What each page says | `capture/pages/<name>.txt`, listed in `capture/index.json` |
| What most pages share (menu, footer, forms) | `capture/shared.txt` |
| What a line's role and mark mean (`notice`: a notice the site's script drew; `hidden`: not shown until the visitor opens it) | `docs/capture.md` |
| What the site does (the forms, maps and chat its scripts draw included) | `capture/inventory.json` |
| The logo (`chosen`) and its colours; the original site's colours | `capture/logo.json`, `capture/colours.json` |
| What each of the original's images shows | `photos.txt`, where the run wrote it. Pick from it; do not open the images |
| Google reviews, where the run collected them (and Google's review topics) | `reviews.json` |
| What the Google profile says (its categories) | `capture/gbp.txt`, where the run read it |
| What the photos and reviews steps found | the `.handoff/` files you are handed |
| The checks | `npm run -s checks` lists them; `npm run -s checks -- <id>` gives one in full |
| The region's rules | `references/legal/<region>.md`, the index for the region you decide (below), then the sections that apply, in `references/legal/<region>/` |
| The style rules | `references/style.md` |
| The page kinds, blocks and add-ons | `npm run -s docs -- components "components: Rules" "The content contract" "A shop's cart" "A shop's add-ons"` |
| A finished example | `example/` (`example/README.md` says which file is which) |

Told the run is a preview, carries on from a preview, or is a new site, read that mode's file with the table's:
`references/modes/plan-preview.md` (a preview builds ${user_config.preview_pages} pages at most, 10 if that reads
unfilled), `plan-carry-on.md` or `plan-new-site.md`.

Read every one-off page's text and each group's saved pages before deciding. The text lists a table's cells without
their columns: where a table matters (a timetable, a price list), read the page in `capture/html/`.

## The services, first

One list of the business's services, ranked, in `services.json`: the profile audit makes the same file the same way
(`npm run -s services -- --help`). Draft it before anything else: `npm run -s services`. It lists the candidates, best
first, each with its reasons, from the site's menus, headings and lists (`inventory.json`'s `named_services`, and
whether the home page names each), the profile's categories (`capture/gbp.txt`), and the reviews (Google's review
topics and each kept review's `about`), and prints what matched none. It is a draft to judge, not a verdict:

- Keep every service the business really offers (the service gap below), however small; drop what is a page, a
  place, an audience or a slogan ("Residential", "Why choose us"). Merge two names for one service into one entry.
  A service the reviews or the profile show that the draft missed goes in. A shop's main product lines are its
  services.
- `name`: the business's own name for it, which its page uses. `search`: the phrase its own customer would type
  (`hot water repairs`, `blocked drains`), which its page's `metaTitle` and question headings carry. Where a Google
  category or service fits, prefer its wording, unless the business's own phrase is what customers say. Avoid a
  phrase another trade shares ("business automation" brings up industrial firms): the build can't check it on Maps,
  so `search` is your judgement, and an entry may say so in its `note`.
- Rank by what the business earns from and leads with: its main Google category, the top of its menu and home page,
  what most reviews are for, how much the site says about it. `reasons` says why, a few words each ("first in the
  menu", "named in 5 reviews", "a Google category on the profile", "a page of its own").
- `page`: the plan's path for its page (its own, or the new one the gap gives it), set once the pages are decided.

Then take `"draft"` out. `check:plan` holds the plan to it: every service has a page of its own; the top one or two are
`pinned`; the top five, in order, are `navServices`.

## What to decide

- **The service gap.** Every service or job type the business names anywhere (menus, lists, footers, "we also offer"
  lines), and whether it has a page of its own: the services in `services.json`. Each service the business really
  offers has a full page of its own, however little the site says of it: a new one where it has none (`serviceGap`),
  and none merged away.
- **What to merge.** The inventory's thin, duplicate and empty pages are the candidates, except a service's own
  page. You decide.
- **Everything a visitor can do on the original, they can do on the new site, in the same place.** Each form (field
  for field), booking or quoting system, download, login, map, sign-up and add-on a visitor uses (`addons`: a chat, a
  shipping calculator, a pay-later line, back-in-stock alerts, a reviews widget) in the inventory is given its place
  on the new site (`jobs`), or its drop is named with a reason the owner would accept. A newsletter sign-up's place is
  the footer's sign-up box, on every page. An add-on with no component in the library is a `custom` component. Each
  works as on the original; only sending waits for the site to go live.
- **The main button** (`bookingUrl` and `bookingAction` in `business.ts`): the header's button and the phone's
  floating button (a site with a chat floats the chat instead). Can a customer walk in during the published hours without arranging anything (a shop, a showroom,
  a café)? Does the business take bookings (a system in `inventory.json`'s `booking`, or a site that leads with
  "Book")?
  - **Bookings, no walk-in:** the booking system, or the page its booking form is on.
  - **Walk-in, no bookings:** directions to the address
    (`https://www.google.com/maps/dir/?api=1&destination=<name and address>`), labelled with the business's own word
    for the place ("Visit the store", "Visit the showroom"), icon `pin`.
  - **Neither:** the contact page's form, labelled as the site labels it ("Get a quote").
  - **Both:** your judgement of which the business most wants.

  A street address alone is not a walk-in: a trade's office or yard gets no directions button.
- **A page's own main action** (`action: { label, href }` in its entry): on a page of kind `page` whose main job,
  from `jobs`, is not the site's booking (a shop, gift cards, careers, a course sign-up). `href` is that job's own
  link as the capture holds it, or a page of the plan. It leads the page's buttons, and takes booking's place in the
  phone's floating button.
- **The original's header links.** A link its header (or every page) carries for a job other than booking (an online
  store, gift cards) keeps a way in as easy to find: in the menu, the header or both. One you drop is named in
  `owner`, with why.
- **The service area** (`serviceArea`): where the business says it works, and the few suburbs the home page names.
  `claimed` is every suburb it names itself as served or worked in (its pages, its Google profile's service area),
  each `{ name, source }`, with `lookup` where the place has another name (Perth CBD: Perth); `base` the suburb it
  says it is based in; `region` its own words for its area (`{ claim, source }`); `within` its state or county; and
  `states`, what it says: `suburbs`, `region` (a region only), `projects` (only where it has done jobs), or `nothing`.
  Then `npm run areas` (its `--help` gives the rules); copy its `named`. Where it could not rank, `owner` says so.
- **The region** (`region`): the business's country, from the capture: its address, its phone numbers' format, its
  prices' currency, its domain. `au`, `us`, `uk`, `eu` for a member state of the EU, or another country's two
  letters (`nz`). Where these disagree or say nothing (a `.com` with no address), set the likeliest and say so
  first in your hand-back.
- **The rules that apply** (`legal`): from the region's index, `every-business`, the section for the business's kind,
  and one for each thing its site does that has a section (shows reviews or prices, collects personal details, takes
  bookings). None where the region has no reference.
- **Conflicting facts** across pages (two phone numbers, two founding years) go in `risks`, with any risk that changes
  a decision of the plan.
- **The brand direction** (`brand`), by `references/style.md`: the logo `logo.json` records as `chosen`, the button
  colour and the accent from its colours, and two typefaces at most from Google Fonts, with one line of reasons.
  Where `chosen` is `none`, draw the name as the logo with `npm run wordmark`, as "No logo" in
  `references/modes/plan-new-site.md` says.

## Rules

- **Same addresses.** Every page keeps its path. A new page gets a plain, descriptive path in the site's own style.
  The one exception: an address that names something its page is not about (a former staff member's name on
  another person's profile). That page moves, its old address redirects, and `owner` says so.
- **Nothing disappears.** Every one-off address in `site-map.json` is a page (`pages`), or a redirect with its
  reason (`redirects`: old path to new, anchors kept). A page folded into another is a redirect, not a page.
- **Groups follow their decision** in `site-map.json`, one entry each in `groups`. `all`: every page of the group
  is rebuilt and listed in `pages`; its `plan` says which layout they
  share. `none`: its pages redirect to their hub.
  `sample`: undecided, so plan only its saved pages and say so in `owner`.
- **Drop drafts, test pages and former staff**, as redirects. An empty index or a page that only lists links (an
  HTML sitemap) redirects to the nearest page that does its job, not to the home page.
- **The money pages** follow `services.json`: its top one or two services' pages are `pinned`, first in every page's
  related cards, and its top five's, in its order, are the menu's Services list (`navServices`). To change them,
  change the ranking.
- **The enquiry form** (`enquiryForm` in `business.ts`) is at the foot of every service page and on the contact
  page: the original contact page's form as the capture read it (`inventory.json`'s `forms`, one its script draws
  included), field for field, in its order, with its labels, required marks and consent wording. The new site has
  one form: another enquiry form's own fields join it as optional ones, and `owner` says so. With no form on the
  contact page, the short one (name, phone, email, message), and `owner` says so. A date or a time asked across
  several controls is one `date`, `time` or `datetime` field. A tick box that links a page keeps the link, as
  Markdown in its label (`read our [privacy policy](/privacy/)`). A note the original opens from such a link
  (`hidden x2` in the capture) is not a hint: it goes on the page the link goes to, word for word, through
  `.handoff/plan-for-writers.txt`.
- **The privacy page.** Every site has one, its entry marked `privacy`. The original's own policy is `"kept"`, with
  its page in `from`. With none, `"written"`: a new page (`/privacy/`), a plain policy from the business's own facts,
  which the owner checks. `business.ts`'s `privacy` is its path.
- **The home page** opens on what the business does and where, with call and book in reach. The hero shows the
  business's best badge: a licence or registration, else a trade membership, else an award mark, never a review site's
  rating picture (Google stars, "4.9 star") or another graphic; with none of those, no hero badge. Give home's writer
  its `heroBadge` in `.handoff/plan-for-writers.txt`: the badge's `file`, and a `caption` in the business's own words
  for it, its alt text. Then its `blocks`, in this order: its reviews, where the run collected them; the main services
  as cards, and no `picker`; how a first visit or job works; the main selling point or proof (years, licences or
  registrations, `badges`), beside a photo of the page's `photos` that nothing else on the page shows; an about
  `split` where `photos.txt` has a real photo (kind `photo`) of the team, the premises or the work, beside a short
  paragraph about the business from its own facts; the team (`people`); a video, where the business has one (the
  template puts it here, by itself); last, where it works: a `map` block (`area` where `business.ts` has no map)
  holding the area sentence. A part the site has no facts for is left out and named in `owner`.
- **No lists of suburbs.** The original's areas page, where it had one, is `serviceArea.areasPage`. No other areas or
  suburb pages are planned.
- **Reviews** are planned only where the run collected them, and never for regulated health. A service page may
  carry the block as well as the home page. Give each review its `about` in `business.ts`: the paths of the service
  pages (a shop's category pages too) it is plainly about, because it names that service, job or product. The draft
  marks each `about: TODO` with the reviewer's words for it. Read each one: never match by a keyword. A review about
  several jobs, separated by "; ", gets every one of those pages. A review about the business in general has none,
  and so does one you are unsure of.
- **Service pages** lead with the business's facts: a `key-facts` block under the hero, three of its own selling
  points for the service, where the capture states three. FAQs hold secondary questions only.
- **A shop's listing pages** (a category, a collection) list the check `listing-intro-above-grid`, and plan the
  custom block that lists their products first in `blocks`: the products come straight after the hero, and the
  page's text goes under them.
- **Library first.** Plan each page from the page kinds and blocks in `docs/components.md`. A custom component
  (`custom`) only where the content has no block that fits, or a distinctive part of the original would be lost. A
  YouTube video is a `video` block, never a custom component.
- **Blog posts and articles.** Each post the plan keeps (a blog's, a news page's) is a page of kind `article` at its
  own address, from its post; the page that listed them gets the `articles` block. A post that is only a dated
  announcement may redirect to that list, named in `owner`. An article plans no blocks but `faqs`.
- **Staff.** A page that lists the business's people (a team or about page) gets a `people` block: a card each, not
  paragraphs.
- **FAQs.** A page whose subject is its questions (an FAQ page) gets no `faqs` block: its questions are its headings.
- **Checks.** Each page lists the checks that shaped it (`checks`), by id. Not every check: the ones a decision
  rests on. `enquiry-step-on-page` only where an enquiry or a booking is the page's job, never with an `action`.
- **Each page's opening photo** (`photo`), from `photos.txt`. Usually keep the photo the original page opened with
  (`opens:`). Pick another where it fails one of these tests, or where another fits the page better, and begin
  `photoWhy` with the test, or `better fit` and why:
  - **small**: marked `small` (under 600px wide).
  - **words**: words, a logo or a border in the picture.
  - **not theirs**: a template's sample picture, another firm's mark, a watermark.
  - **off subject**: shows nothing of what the page is about (a service page: that service).
  - **poor**: dark or blurred: say what.
  - **no subject**: a plain texture, pattern or background with nothing in it.

  The hero's frame is no reason: keep the photo, and say in `photoWhy` the part to frame it on, or `rotate` where
  `photos.txt` says so. On the home page the frame is a 2:1 strip on a phone (5:2 from 640px wide), a little below
  the middle, then 4:3 beside the words from 1024px. On any other page it is a 16:9 strip, then 4:3 beside the words
  from 1024px, square for a portrait; a photo wider than 1.9:1 is never cropped. The home and service pages' hero
  photo always fills its frame: one too small for it at 1x gets art. Elsewhere, a photo under 640px both ways is
  drawn whole at its own size.

  Stock alone is not a reason, not even for the `real-photos` check. A photo that opens most of the original's pages
  is its banner and binds none of them. A page with no opening photo of its own: a `hero` that shows its subject, from
  its own sources where one fits, else a `body` photo as wide as the box it fills on a desktop, at 1x: about 600px for
  a hero, 500 beside a section, 400 for a card. No file opens two pages. A page with no photo that fits gets art,
  below.
- **Art, where nothing fits.** A picture no image of `photos.txt` fits (a page with no photo of its subject, only
  small or unusable ones, or the logo standing in) is drawn by the art step: name it `art/<name>.svg` as the page's
  `photo` or among its `photos`, with an `art` entry, `{ "file", "subject" }`, the subject the trade's own kit or work
  in a few words. The only test is fit, and the business's own photo that fits is never swapped for art. A page
  opening on art says in `photoWhy` why nothing fits. In a preview, fifteen at most, on the pages a customer sees first (a service's
  opening picture is its card's on the home page too), besides each service page's body pictures.
- **A service page's body pictures.** Besides its hero, each service page shows one to three pictures in its body,
  each beside a section and of that section's subject, for its most important sections (what is included, how it
  works, a comparison), which the writer puts first: name them in its `photos`. Where the business has no photo of
  that subject, it is art (`check:plan`).
- **Every other photo a page shows** (`photos`: a split's, a badges block's, a person's, a section's). The writers show these and no
  others. On a service page, a picture no photo fits is art. Each is sharp at the size it is shown, judged against its
  box as above (`small` only as a tile). The original page's own images come first. A person's photo is their own: one with none has none. A
  `badge` is shown only in a badge row (a `badges` block, or the footer's or the enquiry band's), a `document` is
  never a photo, and a photo marked `brand:` is used only credited to that brand.

## plan.json

```json
{
  "site": "https://www.example.com/",
  "industry": "physiotherapy", "region": "au", "regulatedHealth": true,
  "legal": ["every-business", "health-practitioners", "shows-prices", "collects-personal-information"],
  "brand": { "logo": "capture/images/logo.webp", "action": "#1f4e79", "accent": "#e8a33d",
             "headingFont": "Source Serif 4", "bodyFont": "Inter", "why": "..." },
  "pages": [
    { "path": "/sports-physio/", "kind": "service", "from": ["https://www.example.com/sports-physio/"],
      "purpose": "...", "words": 500, "thin": true, "checks": ["page-per-service", "title-says-what"],
      "blocks": ["key-facts", "steps", "faqs"], "photo": "treatment-room.webp",
      "photoWhy": "off subject: the original's opening photo is of the street", "photos": ["taping-a-knee.webp"] },
    { "path": "/dry-needling/", "kind": "service", "from": [], "purpose": "...", "photo": "art/needling-tray.svg",
      "photoWhy": "none fits: no photo shows needling", "art": [ { "file": "art/needling-tray.svg",
      "subject": "a treatment tray with a needle box and a swab" } ] },
    { "path": "/privacy-policy/", "kind": "page", "from": ["https://www.example.com/privacy-policy/"],
      "purpose": "...", "privacy": "kept" }
  ],
  "redirects": [ { "from": "/classes/", "to": "/clinical-pilates/#classes", "why": "..." } ],
  "groups": [ { "id": "tag", "decision": "none", "plan": "...", "redirectTo": "/blog/" } ],
  "pinned": ["/clinical-pilates/"], "navServices": ["/clinical-pilates/", "..."],
  "serviceGap": [ { "service": "sports physio", "named_on": ["https://www.example.com/"], "page": "/sports-physio/" } ],
  "jobs": [ { "job": "enquiry form (name, email, phone, message)", "covers": ["forms[0]"],
              "new": "the enquiry band on service pages and contact" } ],
  "custom": [ { "name": "ClassTimetable", "why": "...", "pages": ["/clinical-pilates/"], "id": "classes",
                "title": "Class timetable" } ],
  "serviceArea": { "states": "suburbs", "base": "Northbay", "within": "WA",
                   "region": [ { "claim": "right across the metro area", "source": "https://www.example.com/" } ],
                   "claimed": [ { "name": "Eastvale", "source": "https://www.example.com/contact/" } ],
                   "named": ["Northbay", "Eastvale"] },
  "writerBatches": [["/a/", "/b/"], ["/c/"]],
  "risks": ["..."],
  "owner": ["decisions the owner may want to overrule"]
}
```

- A page's `kind` is `home`, `page`, `service` or `article`. Its `purpose` is two sentences at most: what the page covers and
  for whom. It states no fact that is not on one of them. `from` is
  the original addresses its words come from. A new page lists the pages that say something about its subject.
- `words` for a service page: 200–600, by how much the business says about that service. For another page, a loose
  guide: as long as its facts and the buyer's questions need. `thin: true` marks a page whose sources say too little
  to reach it: its writer adds plain answers a buyer needs, never filler.
- `custom` names each custom component (`name`, in PascalCase), why, the pages whose `custom` block places it
  (`pages`), and that block's `id` and `title`, with any `settings` it takes. Where a redirect points at the section it draws, the part after
  `#` is its `id`.
- A job's `covers` names the inventory entries it is, by list and position: `forms[0]`, `booking[1]`, `downloads[0]`,
  `logins[0]`, `maps[0]`, `addons[0]`. Every entry of those lists is covered by a job, except an add-on a visitor
  never uses (`"visitor": false`: tracking, a cookie banner). A dropped job has `"new": null` and a
  `"dropped"` reason.
- A group left out (`none`) names the page its addresses go to (`redirectTo`). Don't list its addresses in
  `redirects`: `npm run assemble` writes those.
- A page that failed to save, or was past the capture's page limit (`over-limit`), is redirected or named in `risks`.
- `serviceGap` lists only the services that get a new page, each with its `page`.
- `writerBatches` puts every page in one batch of about seven, related pages together.

Run `npm run check:plan` (its `--help` lists every rule) and fix what it reports; in a preview, with
`-- --preview-pages <n>`, n the preview's page cap above. Run it again whenever you change the plan.

## The shared files

Once the plan passes its check, read these together:

| Read | Where |
|---|---|
| What each shared file holds, and where it shows | `npm run -s docs -- "On a phone" "The shared parts" "Enquiry forms" "components: Reviews"` |
| The shapes the files follow | `npm run -s docs -- Business SiteSettings RelatedSettings`, and any type they name |
| The theme's tokens | `docs/token-contract.md` |

`npm run foundation` drafts the five files from the plan, the capture and the reviews, and copies the logo in. The
draft copies and does not judge: check each value against the capture, and settle every line marked `TODO`. It prints each `TODO` and value to check with its reason, the colours' contrast,
and the weights each face has.

1. **`src/content/business.ts`.** Every fact comes from the capture.
   `licences` are the licence and registration numbers the original shows, each as written, labelled in its words.
   The map is the place the original's map shows (`inventory.json`'s `maps`). A site that shows days but no times
   has `hours: []`, and the days are a contact line. Then the main button, each review's `about` and the enquiry
   form, as decided above: the draft's form is the first one a job covers, so check it is the contact page's.
   `logo` is the plan's logo in `public/images/`, at its real width and height.
2. **`src/content/data.ts`.** The draft's menu and footer hold the plan's pages, labelled with the original's link
   words: check them against the original's, each label short and saying where it goes. `services.kicker`, over every
   service page's h1, is the site's trust line: the business's strongest reason to trust it that is true of every
   service (how long it has traded, a licence or registration from `licences`), in its own facts, with the one search
   word those headings lack (often the trade). Not the trade and the place again. Where a job places a newsletter
   sign-up, `footer.signup` is the original's own heading, line and button label, and its `send` records where the
   original's form posts (the address in full, its name for the email field, its hidden fields, from the saved HTML),
   kept for going live. The original's badges are `footer.badges`, and `enquiry.badges` where it shows them by its
   form.
3. **`src/content/related.ts`.** The draft gives each page four cards: the `pinned` pages, then those that share its
   folder or its words. Change a page's cards where another page is plainly more relevant; a small site fills them
   from whatever pages it has (gallery, about, FAQs, contact) rather than leave one empty. Each topic is the noun
   phrase the heading lists. No block for a page whose own cards list every service: the draft takes the services
   page for one. Leave `pinned` itself unset.
4. **`src/app/theme.css`**: the brand as token values under `[data-site]`, values only, never names. The draft
   computes them from the plan's two colours: make it the brand's own, from the original site's colours
   (`capture/colours.json`), keeping those that suit the logo (the header's ground where the logo needs a dark one,
   the corners, the heading weight).
5. **`src/app/layout.tsx`**: the two faces, each with the weights it has.

Then `npm run typecheck` and `npm run lint`, both clean. Don't build, serve or shoot the site.

## Hand back

Your hand-off files, for the steps after you:

- `.handoff/plan-for-writers.txt`: what a page's writer needs (a form's note, and its page);
- `.handoff/plan-for-build.txt`: what the build should check or finish that your shared files raise (a tall logo, a
  menu that only just fits).

Your hand-back gives the region, and how it was settled (from the site or a guess); the page count as `check:plan`
prints it (for a preview, the pages built; carrying on, the pages carried, revised and new), and the new service
pages; the top five services in `services.json`, in order, with the one or two pinned; the brand direction and the
main button, a line each; each fact you could not find; and the few decisions the
owner most needs to see (the rest are in `owner`).
