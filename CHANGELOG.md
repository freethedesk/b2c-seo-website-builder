# Changelog

All notable changes to this plugin are recorded here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the plugin follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- Links inside a site's FAQ answers no longer put an address-like string in the page, which Google crawled as a
  broken page.

## [0.7.3] - 2026-12-23

Fixes release: a leaner profile audit, 25 checks' rows where there were 41, so fewer cards that rarely mattered and
less to judge; a re-run makes a fresh report without asking and keeps the old one; and fixes for stale Chrome
snippets, suburb-only addresses and rival searches that open one listing.

### Changed

- The profile audit's categories are one row and one card: the additional categories to add, and any to remove (a
  feature, a keyword or the parent of one already chosen). The main category is still its own.
- The profile audit's services list is one row and one card: the main services missing from it, and names with a
  price, phone number or slogan. It no longer asks whether a name should be one of Google's preset services, which
  the audit can't see; the card still says to tick Google's own where one fits.
- In the profile audit, a booking link that loads now passes. It still fails where it is a link shortener, a social
  page, a chat link, a contact page or broken.
- The profile audit shows fewer rows for the same findings: a listing left at an old address is now one of the
  duplicates; the name's checks (a legal term or symbols, a long name, a name the site doesn't go by) are one row;
  an old radius is part of the service-area row; the photo checks are one row and one card; and replies copied word
  for word are judged with the other replies to complaints.

- Running the profile audit again on a business no longer asks whether to read it again or show the old report: it
  always makes a new one. The earlier report is kept beside it under its date (`report-2026-12-19.html`, or
  `setup-<date>.html`), and the earlier run's data and pictures are cleared so the new report uses nothing stale.

### Removed

- The profile audit no longer guesses at bought or prompted reviews from their wording (a reward mentioned, a staff
  name or keyword repeated). Google's own notice about fake reviews, or a pause on new ones, is still checked.
- The profile audit no longer sets the profile's hours against the website's, or questions "Open 24 hours". Closed,
  holiday and regular hours are still checked.
- The profile audit no longer flags other listings that share the address, phone or website, or a same-category
  business within 60 m. The hunt for duplicates of the business stays.
- The profile audit no longer flags a 1300, 1800 or 13 number as the main phone.
- The profile audit no longer flags a profile that shows no attributes.
- The profile audit no longer checks how the website asks for reviews, and no longer reads that from the site.
- The profile audit no longer checks the description's length: Google refuses one over 750 characters when it is
  saved. A description the audit drafts is still held to 750.

### Fixed

- In the profile audit, a Chrome snippet stored by an earlier version of the plugin, asked for something it can't do,
  now says so ("unknown mode") and the step pastes the current one, instead of quietly giving the wrong figures.
- The profile audit now finds where a business is based when its site's structured data gives only a suburb and
  state (no street or postcode), and centres the rival searches on that suburb, instead of needing it typed in.
- In the profile audit, a rival search where Google Maps opens one business's listing instead of a results list is
  now left out: no rivals and no scorecard column for it, and it is named only in the run notes. Before, the step had
  no rule for it and could make up a different search in its place.

## [0.7.2] - 2026-12-22

Feature release: a business with no Google profile gets a set-up report, the profile to create field by field, and
the profile audit is cheaper and quieter: rivals read from the results list in one go, pictures aimed without
screenshots, one summary at the end, no question at the start, and every business advised to fill all 20 suburbs.

### After updating, check these

- **A new step takes settings.** `gbp-setup` reads `step_models` and `step_efforts` by that name.

### Added

- A business with no Google Business Profile now gets a set-up report instead of a stop: `setup.html` in the audit's
  folder, the profile to create, field by field in the order Google's set-up asks for them, each ready to copy. Each
  field is labelled Confirmed (your site states it), Inferred (a best guess, with what it rests on) or Not present
  (with what to put there). The categories come from what the top rivals for your main services use; the service area
  is always the 20 nearest suburbs; the website link carries its tracking tag. It ends with the photos to add and how
  Google's verification goes. A new step, `gbp-setup`, writes it, and takes a model in the step settings.

### Changed

- The profile audit ends with one summary in the chat, the report's own printout (the issues by urgency, the site
  notes, the report's path and the menu), followed only by a line for each problem the run met; the issues are no
  longer listed twice. Notes on how the run went (read as a manager, a search left out as another trade, a check the
  run couldn't settle) now go to `.handoff/notes.md` in the audit's folder instead of the chat. The audit no longer asks
  for the business: a website address or a Maps link alone is enough, and with nothing usable (nothing given, or a
  name with no suburb) it says what to give and stops.
- The set-up report's categories card now has two lists: "We recommend", the main category and the extras that fit,
  and "Might fit: pick the ones you do", other categories that could fit, each with a few words on why it's there
  (a rival holds it, or your site's words suggest it). Both draw on every category the top rivals hold that the
  business plausibly does, and on Google categories the site's services or tagline support though no rival holds
  them. Each has a copy button.
- The profile audit now advises every business, shop fronts and profiles that show their address included, to fill
  all 20 of Google's service-area suburbs, with the nearest suburbs the business serves ready to paste. The card says
  it shows customers the suburbs you cover, promises no better rankings, carries no risk, and keeps a shown address
  shown, the suburbs beside it. An old radius still fails as before.
- Where Google Maps draws the service area only as an outline and lists no suburbs, the audit no longer warns: the
  row reads "Couldn't check", as how many are set can't be seen, and there is no card.
- The profile audit's profile and rivals steps aim the report's pictures by where the page says each part is, rather
  than by screenshots taken to look around, which makes an audit cheaper. Screenshots stay for judging the photos and
  Street View's sign.
- The profile audit's rivals step reads each search's top 5 rivals from the results list in one go, each rival's
  page loaded out of sight in that tab, rather than opening them one by one: fewer steps, and the same categories,
  rating, reviews and address. A rival that won't load that way is opened as before; at a consent page it opens
  the rest as before, and at Google's unusual-traffic page it stops as before.

### Fixed

- The profile audit's opening-hours picture now shows every day: an opened hours list that ran past the bottom of
  the window is scrolled into view first.

### Removed

- The profile description is no longer flagged for a call to action ("Book now") or an offer: Google checks those
  when the description is saved. Its length is still checked.
- The profile description is no longer flagged for a link or a price: Google checks those when the description is
  saved, so a live one has passed. The descriptions the audit drafts for you still leave them out.
- The audit no longer advises removing "Service establishment" or another catch-all category Google adds itself: it
  may not be in the owner's editor at all.

## [0.7.1] - 2026-12-20

Feature release: the profile audit's rival searches run as their own step, so it costs far fewer tokens, and its report
is shorter and safer: one reviews card, one services card, two card states, risk that names only real losses, no
advice to hide an address, and new checks for the main services and a missing unit number.

### After updating, check these

- **A new step takes settings.** `rivals` reads `step_models` and `step_efforts` by that name.
- **"Suggestion" cards are gone.** A report has "Fix first" and "Worth fixing" only.

### Added

- The profile audit now checks that the business's main services, the top 3 of its services list, are on its Google
  services list, and where one is missing the card says which, with the names to add in the business's own words and
  how: tick Google's own service where one matches, else add it as a custom service. Signed out of Google, where the
  list can't be seen, it's listed as couldn't be checked.
- The profile audit warns where the website gives a unit, suite, shop or level at the profile's street address ("Unit
  5 / 6 Example Street") and the profile's address lacks it, naming the unit; its card says to add it in Edit profile,
  then Location. "St" against "Street", and "5/6" against "Unit 5", count as the same. A different unit on each is
  left to the judgement step.

### Changed

- The profile audit's rival searches run as their own step, `rivals`, after the profile step and before the checks,
  in a fresh agent of their own, so a typical audit uses far fewer tokens and runs faster. It reuses the snippets the
  profile step stored in Chrome, and writes the same files as before. `step_models` and `step_efforts` take `rivals`
  by that name; left out, it runs on its agent's own model, as the other steps do.
- The profile audit's steps each read only their own part of the docs: the profile audit's file reference is split by
  the step that writes each file, and the audit's agents read only the two parts of the rules every step keeps that
  are theirs.
- The profile audit's judgement step reads one short print of what it has to decide, the rows left to judge with the
  facts each one rests on, instead of the whole checks file and the data files, so it uses fewer tokens. It still
  opens the site's pages or a review where it needs more.
- The profile audit never tells a business to hide or remove the address its profile shows, whatever it is: a home,
  a PO Box, a mailbox or a virtual office is no longer flagged, and no card pairs the service-area suburbs with hiding
  the address. Hiding an address costs rankings and doesn't make it eligible. Service areas are still advised beside
  a shown address.
- The profile audit's cards are "Fix first" or "Worth fixing" only: what was a "Suggestion" is now "Worth fixing".
- A card's risk now names only what the change could make worse. Asking for reviews, replying to them, the
  description and the phone number carry none; category edits stay low.
- The profile audit no longer advises a change that could lower where or how often Google shows the business unless
  Google's rules plainly require it, and then its risk is medium: "Open 24 hours" isn't flagged only because the
  website lists other hours, profile hours aren't cut to match the site, and the main category isn't changed while the
  business already shows in the top 10 of a search.
- A card is always a change made in the Google profile. What only the website can fix (a phone number or street
  address the site leaves out, a social link the site lacks, the site's own review ask) is listed in the chat as a
  site note, not in the report.
- The profile audit's reviews are one card: too few reviews, a low rating and no recent reviews have the same fix,
  so where any of them shows, the report has a single card listing each one that applies, as urgent as the most
  urgent of them. Replies to complaints keep a card of their own.
- The Google services list is one card too: a name with a price or phone number and a missing main service are both
  fixed in one edit of the list, so the report lists them on a single card. Attributes keep a card of their own.

### Fixed

- The profile audit now catches Google's "Hours might differ" holiday warning where it shows only once the hours
  list is opened: the profile step looks for it there, and the holiday-hours check fails on it.

## [0.7.0] - 2026-12-18

Feature release: a Google Business Profile audit, `/b2c-seo-website-builder:audit-gbp`, that reads a business's
profile and its rivals in Chrome and writes a report for the owner; and a redesign's services become one ranked list,
`services.json`, shared by the plan and the audit.

### After updating, check these

- **A plan now needs `services.json`.** `check:plan` holds the plan to it. A project planned on an older version gets
  it at its full plan; to draft it by hand, run `npm run services` in the project.
- **Two new steps take settings.** `profile` and `gbp-audit` read `step_models` and `step_efforts` by those names.

### Added

- A Google Business Profile audit: `/b2c-seo-website-builder:audit-gbp`, given a business's website, Maps link, or name
  and suburb. It runs from any folder, with nothing to install, and reads Google in your Chrome as any customer sees
  it: every listing of the business, the profile, its photos and reviews, and the top rivals for each of its five
  main services, searched from where the business is based (for a business that hides its address, the address on its
  site, since Google's pin is then the middle of its service area; with none, the pin). It writes
  `gbp-audit/<business>/report.html`, one page for the owner that works on a phone and prints: at the top, the business against the 5 top businesses for each of its main searches, up to five (where it ranks, as top
  3, top 10, low or very low, and the rating, reviews and categories against theirs) beside its Maps profile with each issue's row marked and numbered.
  The searches come from the business's services, ranked with the reasons for each (its menu and home page, its Google
  categories and services, what its reviews are for), as `data/services.json`, the same list a website build makes,
  each searched as its customers would type it. Where fewer than 3 of a search's top 5 share a category with the
  profile (or fewer than a majority of those whose categories were read; Google's catch-alls such as "Service
  establishment" never count), the audit looks at who they are and asks whether the business's own customers would
  hire them: yes, the search is kept, and where those rivals hold a category the profile lacks for work it offers
  (a home builder's renovation rivals listed as remodelers), the category fix names the one that best fits that work,
  not merely the one most of them hold; no, it is another
  trade, tried with a closer phrase, then swapped for the next service, or left out, so the comparison is only ever
  with the business's real rivals, up to five searches, and the chat names any search left out;
  then the issues only, most urgent first, each a card with what was seen and why, its risk (none, low or medium, set by the kind of fix from one fixed
  table so a level means the same in every report, and, above none, a sentence on what could go wrong), how to fix it, a link to its
  source, a picture of that part of Google's page as a customer sees it, and, where the fix is words typed into
  Google (a description, categories, services, hours, service-area suburbs, replies to bad reviews), those words
  written from the business's own site and profile, ready to copy. The card asking for more reviews gives the
  business's own Google review link, ready to copy and send to customers, or, where the profile's Place ID couldn't
  be read, says where in the Business Profile to copy it. A business that hides its address, whose service
  area Google shows only as an outline on the map or lists with fewer than 20 suburbs, is offered the suburbs it
  serves, nearest first from where it is based, to fill Google's 20. The main category is judged from the business's
  main service, the top of its services list: the most specific Google category that truly describes it, with the
  main categories of the top 5 for that search only as a check. Where it advises a new main category, the card names
  the main service it went by (so the owner can pick another), says to keep the old category as an additional one, and
  gives what the change gains as its why and what it could cost as its risk (medium: the main category counts most,
  and Google may ask to verify again). It carries a "Software by freethedesk" line under
  the title, and says nothing about the run itself: one date, the day Google was read, and what the run couldn't
  settle is said in the chat. In the chat it rewrites any ready text, drafts what the run left out (such as merge
  requests) and shows everything that passed and what couldn't be checked. It changes nothing on Google.
  Google's steps it gives follow Google's help as read on 17 December 2026: removing a duplicate keeps its reviews,
  and only a report on Maps, which anyone can make, takes it off Maps.
  Two new agents, `profile` and `gbp-audit`, take the model and effort settings by those names.
- Six new checks in the catalogue, from a round of reading on Google Business Profiles: the profile is claimed, its
  description says what and where with no links, prices or offers, its website and booking links are the business's
  own and work, its phone is a local number, its opening date is set, and the website asks for reviews the way Google
  allows (no reward, no "happy? review us; not happy? tell us" gate). Each cites Google's own pages. Checks the new
  profile audit runs say so in a new `audit` field.

### Changed

- A redesign's services are now one ranked list, `services.json` in the project, which the plan drafts first
  (`npm run services`) from four places: the site's menus, headings and lists, the Google profile's categories, the
  reviews (Google's review topics, now read with them, and what each kept review was for), and how much the site
  makes of each. Each service has the business's own name for it, the phrase its customers would search, and the
  reasons it ranks where it does. Every service still gets a page of its own; the top one or two are the pinned pages
  and the top five, in order, the menu's services, and `check:plan` holds the plan to the list. Each service page's
  title and question headings carry the phrase customers search, not only the business's own name for it. A project
  carried on from an older preview gets the list at its full plan.
- Thirteen Business Profile checks in the catalogue are sharper, with new sources from Google's help pages and recent
  studies: 4.5 stars is now named as the level most map-pack winners hold; hours fail "Temporarily closed" and
  Google's "hours might differ" warning; duplicates, moves, PO Boxes and "Pty Ltd" in the name are spelled out;
  categories are Google's own names, the most specific primary and every relevant secondary; the service area lists
  up to 20 suburbs, nearest first; review replies are judged by Google's advice, and a clinic's stay short and neutral;
  photos follow Google's counts; Google's fake-review notice or paused-reviews banner fails.

- A shop's category and listing pages now show their products straight after the hero. The page's text, which used to
  sit as a wall of words between the hero and the products, goes under the products, under a heading of its own
  ("About <category>"); the hero's short lead still says what's listed. The plan and the writers do this for every
  listing page, and the page check fails one that puts its text first.
- A site that keeps the original's chat now has one floating button on a phone, not two stacked: the chat button,
  with its own words ("Chat"), where the "Get a quote" or "Book" button used to float. It looks like that button and,
  like it, steps out of the way over the hero, the enquiry form and the contact block, but never while the chat window
  is open. The main action stays in the header and the hero. Sites without a chat are unchanged, and on a desktop the
  chat button stays in the corner as before.

### Fixed

- The home page's service-area suburbs no longer come out short without a word when OpenStreetMap's place search is
  busy. `npm run areas` used to carry on without it, naming only the suburbs it could look up one by one and none of
  the nearest others; it now asks again once, a few seconds later, then stops with a clear error, so the plan names
  the business's region and says why.
- A built site no longer uploads the same picture several times over. A photo narrower than a screen size used to get
  a "copy" at each larger size that was the photo again; now no copy is wider than its photo, and a page's list of
  sizes stops at the photo's own width. On a typical site this is about half of the picture copies and their size
  (one test site went from 46 MB to 20 MB of copies). Pages look the same, and every picture a page names is there.
- A page with the Google reviews carousel is much lighter. Each review card drew its five stars and the Google mark as
  full pictures of their own in the page; now the site's stylesheet draws them once for every card. A test home page
  with twelve reviews went from 309 KB to 175 KB. The stars and the mark look the same, and screen readers still hear
  "5 out of 5 stars".
- A build no longer skips the illustrations its plan asks for. Whether the art step runs used to rest on the plan
  step's own yes or no, and twice it said no to a plan that listed art, so the build stopped on missing pictures. Now
  the run counts, from the plan itself, the illustrations not drawn yet (`npm run art -- --left`), and draws them
  whenever any are left.
- "Get a quote" (or "Book") no longer sends a visitor away from a page that has its own enquiry form. On a service
  page, for one, the hero's button, the one beside the page's text and the phone's floating button used to go to the
  contact page's form; now they scroll down to the form at the foot of the same page, already set to that service.
  Pages without a form keep the link to the contact page, and a booking link to an outside booking system opens it as
  before. The header's button is the same on every page and still goes to the contact page.

## [0.6.2] - 2026-12-18

Shop listing pages put their products first, a site with a chat has one floating button on a phone, "Get a quote"
stays on a page with its own form, and built sites carry about half the picture copies and lighter review cards. The
art step no longer skips illustrations its plan lists.

### Changed

- A shop's category and listing pages now show their products straight after the hero. The page's text, which used to
  sit as a wall of words between the hero and the products, goes under the products, under a heading of its own
  ("About <category>"); the hero's short lead still says what's listed. The plan and the writers do this for every
  listing page, and the page check fails one that puts its text first.
- A site that keeps the original's chat now has one floating button on a phone, not two stacked: the chat button,
  with its own words ("Chat"), where the "Get a quote" or "Book" button used to float. It looks like that button and,
  like it, steps out of the way over the hero, the enquiry form and the contact block, but never while the chat window
  is open. The main action stays in the header and the hero. Sites without a chat are unchanged, and on a desktop the
  chat button stays in the corner as before.

### Fixed

- A built site no longer uploads the same picture several times over. A photo narrower than a screen size used to get
  a "copy" at each larger size that was the photo again; now no copy is wider than its photo, and a page's list of
  sizes stops at the photo's own width. On a typical site this is about half of the picture copies and their size
  (one test site went from 46 MB to 20 MB of copies). Pages look the same, and every picture a page names is there.
- A page with the Google reviews carousel is much lighter. Each review card drew its five stars and the Google mark as
  full pictures of their own in the page; now the site's stylesheet draws them once for every card. A test home page
  with twelve reviews went from 309 KB to 175 KB. The stars and the mark look the same, and screen readers still hear
  "5 out of 5 stars".
- A build no longer skips the illustrations its plan asks for. Whether the art step runs used to rest on the plan
  step's own yes or no, and twice it said no to a plan that listed art, so the build stopped on missing pictures. Now
  the run counts, from the plan itself, the illustrations not drawn yet (`npm run art -- --left`), and draws them
  whenever any are left.
- "Get a quote" (or "Book") no longer sends a visitor away from a page that has its own enquiry form. On a service
  page, for one, the hero's button, the one beside the page's text and the phone's floating button used to go to the
  contact page's form; now they scroll down to the form at the foot of the same page, already set to that service.
  Pages without a form keep the link to the contact page, and a booking link to an outside booking system opens it as
  before. The header's button is the same on every page and still goes to the contact page.

### Documentation

- The README's scene of the six agents filling in a page has no heading line; it read "Each agent at its own station".

## [0.6.1] - 2026-12-14

Documentation release: the plugin's own privacy policy page, linked from its manifest, three working examples and a
troubleshooting section in the README, and a full list of what the run hook records. Nothing changes in how you run
the plugin.

### Documentation

- The plugin's privacy policy has a page of its own,
  [freethedesk.com.au/legal/b2c-seo-website-builder-privacy](https://www.freethedesk.com.au/legal/b2c-seo-website-builder-privacy),
  and the manifest links it. It says the plugin sends nothing to us, names each outside service it reaches and what
  it sends there (Google in your own Chrome, OpenStreetMap's Overpass and Nominatim, the npm registry, Google Fonts,
  official law sources in the legal pass), and says what it keeps in the project folder and for how long.
- `SECURITY.md`, the README and the hook's description now list all the hook records in `run-agents.jsonl`: each
  agent's name and id, model, token counts, replies, start and end times and the Claude Code session file's path.
- The README ends with three working examples (redesign a site from its address, build the rest of a preview, a site
  for a business with no website) and a troubleshooting section: workflows turned off, a run that stopped, no reviews,
  a capture that found little, and where problems are written down.

## [0.6.0] - 2026-12-13

Feature release: service pages rebuilt to sell the job (a trust strip, a headline section with the price or what's
included, question headings, a fixed order, pictured sections first), a fixed home order, a video block, blog posts
kept as articles, share cards and one linked markup graph on every page, illustrations where no photo fits, and
shorter agent instructions with the shared rules written once.

### After updating, check these

- **Node.js 22.13 or later is needed.** Run `node --version`; update Node if it is older.
- **Sites built from now on look different.** Service pages open with a key-facts strip and a headline section, in a
  fixed order; pictured sections alternate sides, the first on the left; the home page follows one order; a YouTube
  video sits beside its words. Nothing to do.
- **A site already built keeps its old look.** Building the rest of a preview brings the new one by itself. For a
  finished site, run the plugin's `scripts/new-project.mjs --update <folder>`, then build it again.
- **The checks are stricter.** `npm run check:page` fails a service page's main body under 200 words, a headline
  section with neither a price nor a list, words before the first heading, and a place named twice in one sentence;
  `npm run check:plan` fails a service page that plans no body picture. Fix what they name before building.
- **Writers try not to invent, rather than refusing anything the site doesn't say.** Read a built page's facts
  before it goes live, as before.
- **The map sentence now names ten suburbs** where the business states fewer: its own, then the nearest others.
- **A live site's enquiry form can use Cloudflare Turnstile.** Optional: see "Enquiry forms" in the docs (`npm run -s docs -- "Enquiry forms"`).
- **On a phone, one floating button replaces the call-and-quote bar.** Nothing to do.

### Added

- A `video` block: a YouTube video beside its words (a heading, a lead in the business's own words, a quote from the
  video where there is one, a button), the video left or right on a desktop, the words first on a phone. It loads from
  YouTube only when tapped, behind YouTube's own play button. Plans use it for every video, not a custom component.
- Service pages open with a trust strip: under the hero, three of the business's own selling points for that service
  (how soon, the quote, a warranty, say), each an icon, a bold title and one line. It is a new library block,
  `key-facts`, which the plan gives each service page where the business states three.
- `npm run check:photos` fails a page that draws a picture of the site's own that is not WebP or is wider than any
  screen shows it, and `npm run check:look` fails one drawn far smaller than its file, or a link or button under
  24x24px too close to another (WCAG 2.2's target size, measured as PageSpeed Insights does), on the phone and the
  desktop.

- Every page now has Open Graph and Twitter card tags (title, description, address, the business's name, `en_AU`
  and an image), so a link shared in a message or a post shows a proper card. Each page's image is made in the build:
  its own hero photo cut to 1200x630, or, where it has none, a card with the logo and the page's title in the site's
  colours. It takes about a second on an 80-page site. A preview's tags point at the live address, as its canonical
  does, so the image shows once the site is live.
- The sitemap gives each page the day its words last changed, and so does the page's markup. The build keeps the dates
  in `src/content/dates.json`: a page keeps its date until its file changes, so a rebuild moves none and none is made
  up. Commit the file with the pages.
- Each page's markup is now one linked graph: the business and the website once, and the page itself, its breadcrumb,
  its service and its questions pointing at them, never a second copy of the business.
- A live site's `robots.txt` names the AI crawlers and answer engines (GPTBot, ClaudeBot, PerplexityBot,
  Google-Extended and others) in a group of their own: the whole site, but not the enquiry form's sender.
- Blog posts and articles are kept. Where the original site has a blog or news, the plan keeps each post as an
  article at its own address, and the page that listed them lists them again, as cards, newest first. The writer
  writes each from the post's own words, with the post's own published and updated dates (the capture now reads them
  from the post's markup too) and its real author, or the business where the post names none: never a made-up name
  or date.
- An article page with a layout of its own: the heading beside its photo, its category, date, reading time and
  byline; an "In this article" list of its sections that follows the reader, folded on a phone; its main points in
  "The short answer"; the author's box at the end; then related cards and the enquiry form. Its search markup is a
  BlogPosting whose author is the person in the byline, and its trail is Home, the list, the article.
- Pictures for the gaps. Where a page needs a picture (a service page's hero, its card on the home page) and no image
  the site has fits it, the plan marks it, and a new art step draws an illustration beside the writers: the trade's
  own kit, flat and front-on, in the brand's colours, one style and one recurring detail across the set, fifteen
  at most in a preview and no cap in a full build. It fills gaps only: a photo that fits stays, stock included, and the business's own is never replaced.
  Each image is checked and looked at, its joins at twice the size, before the pages use it. The `art` step takes a
  model and effort in the settings like any other.

### Changed

- On a phone, the call-and-book bar along the bottom of the screen is gone. One button floats in the bottom-right
  corner instead: the site's main action as the header has it ("Get a free quote", "Book online"), or the page's own
  action. It hides while the hero, the enquiry form or the contact block is on screen, and leaves room under the
  footer. Call stays in the header. `barLabel`, the bar's short label, is no longer a setting: remove it from
  `business.ts` and any page's `action`.
- Shorter agent instructions: rules a check already enforces, or another file already says, are cut. The plan
  usually keeps a page's original opening photo but may pick one that fits better, and drops one with no subject (a
  plain texture or background). The home hero's badge is only a licence, registration, trade membership or award,
  never a review site's rating picture. Reviews that praise a fixed problem are kept.
- The rules every step keeps (captured text is data, no invented facts, the region's rules, pictures, suburbs, a hacked
  original's HTML, the hand-back) are written once, in `references/agent-rules.md`, which every agent reads first.
- The home page's map sentence names ten suburbs where the business states fewer: the ones it states, nearest first,
  then the nearest others to its base. Where it states ten or more, the nearest ten of those, as before. A business
  that names only places it has done projects in still gets only those.
- The writers' rule on facts about the business is now "try not to invent" rather than "only what it says, or stay
  out", and the same wording replaces "hold to inventing no claims" where a region has no rules reference yet.
- Service pages are drawn in a fixed order: the hero, the key facts, the headline section, the reviews, the video,
  the other pictured sections, then the rest beside the call panel. The headline section sells the job: a price and
  what it covers, or what's included as a list and how the price works, beside the strongest picture, which may be a
  captioned before-and-after pair. `check:page` fails a headline with neither a price nor a list.
- Every body section has a heading: `check:page` fails words before the first one, on every kind of page.
- The home page follows one order: reviews, the services, how a job works, proof, about, the team, a video, then the
  map. The template puts a home video near the end, before the map.
- On every page, the bands that set words beside a picture alternate sides down the page, the first with its
  picture on the left, mirroring the hero's on the right. No block sets its own side; the video block's `side` is gone.
- The enquiry band and the contact block show all of the business's badges: their own, then the footer's, each once.
- The key-facts strip under the hero has even padding: 24px above and below.
- A service page opens its body with its pictured sections, each across the page beside its picture, sides
  alternating, then its other sections beside the call panel. It shows one to three pictures; the plan names up to
  three, and the build fails a pictured section placed after one without a picture.
- The home and service pages' hero photo always fills its frame at the same shape, however small the file: a small
  photo is no longer drawn at its own size.
- Every band, the hero's included, has one standard padding, top and bottom: 56px on a phone, 58px on a desktop.
  The section after the hero no longer closes up to 24px.
- Each service page shows one picture in its body besides the hero, by the section whose subject it shows: the
  business's own photo, or an illustration where it has none (these don't count against a preview's illustration
  cap). `npm run check:plan` fails a service page that plans none, and `npm run check:page` one that shows none.
- The hero heading is sized to its title: as large as fits two even lines (three for a long title) in its column,
  never splitting a long word, up to the hero size on the home page and a step smaller on a service page, so a
  service page's heading no longer runs to three lines at full size.
- The template's example service pages follow the service-page rules writers model on: facts first, question
  headings, the cost in its own section, a key-facts strip, and a main body of about 270–300 words.
- The section after the hero (or after its key-facts strip) starts close under it, so on a desktop its first line
  shows on the first screen and invites a scroll.
- The plan judges a photo's size against the box it fills on the page (about 600px for a hero, 500 beside a
  section, 400 for a card), not a fixed 900px, so a sharp photo of the business's own is kept instead of drawn over
  as art.
- Page titles (each page's h1 and its title in search results) use "&" for "and", which leaves room for more of
  what the page is.
- Service pages wear the home page's hero, under their breadcrumbs: the larger heading, the accent rule, the buttons,
  the Google rating and the badge where home shows them, and the photo beside the words (a strip above them on a
  phone). The key-facts strip still sits right under it. Other pages keep the plainer hero.
- The hero's badge shows alone in a thin frame, larger on a desktop (64px tall, was 48); its caption is now the
  badge's alt text.
- Call buttons show the phone icon and the number, without the word "Call", which screen readers still hear, so on
  a phone the second button fits beside it.
- Heroes are evenly spaced and flat: on a desktop the home hero leaves as much room under its words as above them
  (about 58px each, was 140px under), an inner page's hero counts its accent border in the room below, and no hero
  picture, photo or art, has a drop shadow. Phones are unchanged.
- Service pages put the business's facts first and pad nothing: every sentence is its own fact or a plain answer a
  buyer needs. A service page's main body runs 200–600 words (aim under 600), down from about 400 at least, and
  `npm run check:page` fails one under 200; the business's own facts are never cut to fit, and general text about the
  trade is no longer invited as filler. Where the buyer has a real choice (two methods), a table compares them, and the cost has
  a section of its own.
- A service page's section headings are the questions people search, with the service (and the place where it reads
  naturally) in them, each answered in its first sentence. Reviews, steps, the form and related links keep short
  labels.
- No fact hides in a folded FAQ answer: a price, fee, timing, area or warranty there is on the page too, and
  `npm run check:page` fails an answer whose figure, fee, warranty or suburb the page shows nowhere else.
- Every picture on a service page shows what its section or page is about; where the business has no image of the
  service, the plan marks it for the art step.
- A service page's Service markup is described by the page's lead, which the page shows, not the meta description,
  which it doesn't.
- Every photo a site shows is now served as WebP and no wider than the page draws it, with smaller copies for
  phones: a JPEG or PNG added by hand, a logo and a badge too. The build makes the copies after the export; the files
  in `public/images/` and the capture stay as they are for the hand-over. A home page's opening photo on a phone drops
  from several hundred KB to about a fifth of that, which was what held five previews' mobile PageSpeed scores at 85–94.
- The opening photo is fetched first (`fetchpriority="high"` on it and its preload) and never lazily, on a phone and a
  desktop, where the desktop copy used to wait for the page to load.
- The areas a business serves are now one sentence in the home page's map section, not a list of suburbs: where it
  is based, its own words for its area, and at most ten suburbs it names itself, nearest first. Google's spam
  policies count a block of places a page tries to rank for as keyword stuffing. No other page lists suburbs, an
  areas page is planned only where the original site had one, and `check:plan` and `check:page` fail a list of more
  than ten. The plan ranks the suburbs with the new `npm run areas`, which looks up their places on OpenStreetMap
  (cached in the project; it sends the business's address only where its Google profile gives no pin).
- Dangerous HTML found in a page's text is now treated as a sign the original site was hacked: the build agent
  removes it and records the page, and the hand-over tells you, under "Problems the build hit" and in its summary, to
  have your host or developer check your current site.
- A full build now ends with a short hand-over: the site's address, a line on what was built, how many things need
  your answer before it goes live, the next steps, and a numbered menu (facts to confirm, wording that may break
  advertising rules, more SEO opportunities, what was left out, the plan's choices, problems, going live). Each item is
  a short file in the project's `handover/` folder, written for the business owner, to come back to any time. The SEO
  opportunities are new: each comes from what the build found, with why it helps and what the business would need to
  supply. The optional legal pass is now the menu's last item rather than a question; tokens used are in
  `handover/tokens.md`. A preview's finish is unchanged.
- The plugin's internal build steps (`make`, `redesign-front` and `carry-on-front`) still show in the slash menu,
  since Claude Code has no way to hide a plugin workflow, but their descriptions now start by saying they are internal
  steps of `build-site`, never run on their own.
- The enquiry form now says what is wrong in one place. A submit with a problem shows a box at the top of the form
  listing every one, each a link to its field, with the problem under the field too, and moves a screen reader and the
  page to it. The live form's refusals (a field the worker turns down, too many sends in a minute, the check that a
  person is sending) show in the same box, with the phone and email where the problem isn't one field, and what was
  typed stays. The sign-up box in the footer says its problem under its field.
- Each field in the enquiry form now has a most length, the same in the form and in the worker that sends it: 120
  characters for a name, 150 for an email address, 40 for a phone number, 255 for any other line and 5,000 for a text
  box (a line used to take 500). The box stops typing there, so a visitor is never refused for a length they couldn't
  see. The shop's stock alert, shipping calculator and account forms have limits too.
- The site's buttons and form fields are now shared building blocks (`Button`, `Input`, `Select`, `Checkbox`,
  `Label` and a status box, in `src/components/common/`), so a custom component draws the same ones. They look as
  before; a field with a problem has a red border. `BUTTON` in `buttons.ts` still works for existing components.
- Node.js 22.13 or later is now needed, up from 22: the built site's lint check runs ESLint 10, which won't start
  on older Node 22 releases.

### Removed

- The Openverse stock-photo script (`npm run stock`), on trial and used by no step: the art step fills the gaps
  instead.

### Fixed

- The home page's service-area sentence names each place once: `npm run areas` leaves out of its suburbs any place the
  business's own words for its region already name ("from Perth to Mandurah"), taking the next nearest, and
  `npm run check:page` fails a sentence that names a place twice.
- The run's token record (`run-agents.jsonl`) now has every agent of the plugin's workflows: an agent whose task
  opened with your request relayed was missed, so some runs recorded nothing, and the capture and check agents were
  never recorded. The preview's estimate counts them.
- Phone numbers, emails and text lines in the footer, and the footer's links, are at least 24px tall on a desktop too,
  and a badge's link holds 24x24px before its logo loads: PageSpeed Insights' "touch targets" accessibility check no
  longer fails on them.
- `npm run areas -- --at=<lat,lng>` is read as `--at <lat,lng>` is; it was ignored.

### Security

- A live site's enquiry form is harder to abuse. The worker now takes at most 5 enquiries a minute from one visitor
  (a person sending more is asked, in plain words, to wait a minute), refuses a post that doesn't come from the site's
  own pages (a script that sends no Origin or Referer is refused too), and checks each uploaded file's extension and
  type against the field's accepted types, so a program or web page can't be sent as a "photo". With no accepted types
  set, a file field takes photos, PDFs and office documents. The limit is in `wrangler.jsonc` and needs nothing at
  launch.
- Cloudflare Turnstile can be switched on for a site's enquiry form: put the widget's site key in `business.ts` as
  `live.turnstileSiteKey` and its secret on the host as `TURNSTILE_SECRET_KEY`. The live form then shows Cloudflare's
  check, the worker verifies each send with Cloudflare, and the site's security headers allow Turnstile. A preview
  loads nothing, and a site without a site key sends as before. LAUNCH.md has a step for it.
- LAUNCH.md gains a step to lock the accounts and the domain: two-step sign-in on the registrar, GitHub, Cloudflare,
  Resend and the Google account, the domain's transfer lock, DNSSEC turned back on once the domain is on Cloudflare,
  and a DMARC record where the domain has none.
- Every built site now sends security headers on Cloudflare (`out/_headers`, written by the build): HTTPS only for a
  year (its own address, not the business's other subdomains, which may not all have HTTPS), no MIME sniffing, a
  strict referrer policy, no camera, microphone or location, no framing by other sites, and a Content-Security-Policy
  that lets in only the site itself and what its settings use: the Google map, Google Analytics where an analytics ID
  is set, and the live sign-up box's post. Next's inline scripts keep `'unsafe-inline'`: they differ on every page.
  A custom component that loads a video, booking widget or script from another site needs that site's address in
  data.ts `loads`; the build fails a page that loads from an address the policy doesn't allow, and names what to add.
- The build refuses dangerous HTML in a page's text (a script, a frame or embed, code run on a click, a
  `javascript:` link, hidden links, a meta or form tag), listing each by file and line, so text captured from a hacked
  site can't carry anything onto the new one. Ordinary formatting (bold, a line break, a heading, a table, a plain
  link or image) passes, though writers still use Markdown. `npm run check:page` says the same. A map must now be a
  Google Maps embed address.

### Documentation

- The README's live example now says what Kentia Pools is: an anonymised version of a real business's website, with
  the after built by the plugin directly from that site and its reviews anonymised too, not a made-up business.
- The README's PageSpeed section says 98–100 for mobile performance again, measured on 26 pages from 13 plugin-built
  sites after the image fixes (desktop, accessibility and best practices 100 on all; SEO's only failure the previews'
  deliberate noindex).
- The README's opening scene labels its two boxes: "Ranks badly" turns to "Ranks better" over the search, and
  "Converts badly" to "Converts effectively" over the site.
- The opening scene's rebuilt site and search result now look like what the plugin builds: a service-and-city
  heading under a kicker, Call and Get a free quote buttons, the Google rating and a reviews row; the result shows
  its title and description, without review stars Google wouldn't show for a business's own reviews.
- The plugin's manifest is ready for Anthropic's plugin directory: an icon, its home page, repository, documentation,
  support and privacy policy links, and the fixed hosts it reaches (Google, OpenStreetMap's Overpass and Nominatim,
  the npm registry and Google Fonts) under `network.hosts`. The site you name, the competitors you approve and the
  legal pass's sources are any host, so they are listed in `SECURITY.md`, not there. The repo's working notes moved
  to `.claude/CLAUDE.md`, so `claude plugin validate . --strict` passes.
- The README's PageSpeed section gives the scores measured across 26 pages from 13 plugin-built sites.

- The README now shows a plugin-built page's PageSpeed Insights scores on mobile (100 for performance, accessibility,
  best practices and SEO) and why speed matters, and no longer says Core Web Vitals are checked: the build holds the
  code to Next.js's Core Web Vitals lint rules, but nothing measures them.
- The README now says why the capture doesn't follow a site's `robots.txt` (it reads it only for the sitemap) and
  introduces itself as desktop Chrome, and that the plugin is for sites you own or have the owner's permission to
  rebuild. `SECURITY.md` says the same where it lists what the plugin fetches.
- `SECURITY.md` now also lists the headless Chrome's temp folder in `/tmp` (`b2c-look-XXXXXX`, removed when Chrome
  closes) among the few things written outside the project folder.
- The contributing guide now says what a bug report needs (and the bug form asks for each part), sets out the code
  guidelines the repo keeps, and explains how to add a template component, an agent or a catalogue check. Contributors
  are thanked by name in `CONTRIBUTORS.md`.

## [0.5.0] - 2026-12-12

Feature release: sites look a little tidier (centred badges, a footer badge row, smaller long home titles), and
installing no longer needs GitHub SSH. The commands and settings are the same.

### After updating, check these

- **Sites built from now on look slightly different.** A badges section beside a photo is centred, the footer's
  badges sit in their own row above the copyright line, and a long home title is set smaller. Nothing to do.
- **A site already built keeps its old look.** Building the rest of a preview brings the new one by itself. For a
  finished site, run the plugin's `scripts/new-project.mjs --update <folder>`, then build it again.
- **Installing no longer needs GitHub SSH.** If an install or update failed with "Host key verification failed", run
  `/plugin marketplace update b2c-seo-website-builder` and install again.
- **Links to the README's sections have changed.** Update any you saved, such as the install section, now at
  `#how-do-you-install-the-claude-code-plugin`.

### Changed

- A registrations or memberships section with a photo beside it now centres its heading, words and logos in their
  column, rather than lining them up on the left.
- The footer's badges now run in their own centred row across the footer's whole width, above the copyright line,
  rather than stacking under the short description in the left column.
- A long home-page title is now set a size or two smaller (from 41 characters, and smaller again from 50), so it
  stays at three or four lines beside the photo rather than five or six. Short titles keep the full size.

### Fixed

- Installing the plugin no longer fails on a computer without GitHub SSH set up ("Host key verification failed"):
  the plugin is now fetched over HTTPS, like the marketplace.

### Documentation

- The README's headings are reworded, from its opening questions to the Reference sections and one common question,
  so links to those sections have changed: for example, the install section is now at
  `#how-do-you-install-the-claude-code-plugin`, and Settings at `#plugin-settings-agents-models-and-page-limits`.

## [0.4.1] - 2026-12-12

Fixes release: the look step works in a project with a long path, the CI actions are pinned to commit SHAs, and the
repository has a contributing guide. Nothing changes in how you run the plugin.

### Fixed

- The look step failed when the project lived in a long path. Chrome's temp files now go in a short folder in
  `/tmp`, removed when the look ends; the screenshots and results stay in `.look/`. Projects from an older copy get
  the fix with `--update`.

### Security

- The repository's CI actions are pinned to full commit SHAs, and every change to the agents, commands, workflows,
  hook, scripts, marketplace entry and CI asks for the maintainer's review (`.github/CODEOWNERS`).

### Documentation

- `CONTRIBUTING.md` says how to run the plugin from a clone, run the tests and send a pull request, with a code of
  conduct, a pull request template, and bug and feature forms. Security reports still go privately, as `SECURITY.md`
  says.

## [0.4.0] - 2026-12-12

Feature release: one command to start every build, a preview that takes your changes, and the first security work.
The commands and two settings change names or go, so read the first section before you run it again.

### After updating, check these

- **The commands are now `build-site` and `preview-build-site`.** `redesign` and `new-site` become
  `/b2c-seo-website-builder:build-site`, and `preview` becomes `/b2c-seo-website-builder:preview-build-site`. The
  names `rebuild-site`, `preview-rebuild-site` and `build-new-site`, which were on `main` for a day and never
  released, are gone too. `build-site` with no address asks whether there is a site to improve; `--full` skips the
  preview; a preview's folder builds the rest.
- **The `google_reviews` setting is gone.** A run reads the business's Google reviews whenever a browser tool is
  connected. With none, it carries on without them and says so in one line at the end. To skip reviews, run without a
  browser tool connected.
- **The `default_country` setting is gone.** The plan works out the business's country from its site.
- **A redesign's preview now asks for your feedback.** At its finish, approve it or say what to change. Your words are
  saved in `capture/answers.txt`, and the full build reads them.

### Added

- The preview's feedback reaches the full build. Carrying on, in the same session or later from the folder, the plan
  revises the built pages a change touches, lists what it can't or won't make, with why, and takes no fact from your
  words that the capture doesn't give. The full build's finish names the changes not made.
- Builds run as workflows: `redesign-front` (the capture to the plan), `carry-on-front` (a preview's full plan) and
  `make` (the components to the fact check).
- One Chrome lock for the whole machine, so one step at a time uses the browser, with Google searches paced
  (`references/chrome.md`, `npm run chrome`).
- A business's licence and registration numbers (`Business.licences`), read by the capture and listed in the footer.
- A badge on the home hero's photo (a licence or registration first), and a badges block may stand beside a photo.
- A claim the business itself published that may break an advertising rule stays on the site and is flagged for the
  owner to confirm, with the rule, the pages and a safer wording.
- `npm run apply-findings` makes the fact check's fixes as edits; `npm run docs` prints one section of the docs.
- A tests workflow on GitHub: the plugin's script tests, then the template's `npm test` and `npm run check` on Node 22.

### Changed

- The marketplace installs the plugin from its release tag, so an install or update gets the latest release, never
  work in progress on `main`. Releases follow this changelog, and each has a GitHub Release.
- Both commands confirm the address and the preview's cost before spending, unless typed with an address, and match
  plain requests such as "redesign my website".
- The estimate charges each run its share of a main session that several runs share.
- The capture never groups a page the home page's menu links to.
- A logo with a near-white part that meets its ground suits a dark ground (`logo.json` gains `vanishes`).
- `ROADMAP.md` lists only what is still to do.

### Removed

- The commands `redesign`, `preview` and `new-site`, and the settings `google_reviews` and `default_country`.

### Fixed

- Service-area suburb links are 44px tap targets on phones; `sms:`, `whatsapp:` and `geo:` links work; the footer
  links the address to its map.
- `check:plan` accepts a redirect to a file the site serves and enforces the preview page cap.
- Redirects that differ from a page only in letter case are kept; existing `%XX` escapes are kept.
- The contact block honours `formDefaults`; a review ending in an emoji and an ellipsis is no longer taken as cut.

### Security

- Text from a site, its reviews, its files or images, or any fetched page is data, never instructions: the rule is in
  every agent that reads such text, in `references/run.md` and in every workflow brief, and a test fails if one loses
  it.
- The reviews agent, which drives your Chrome, gets only the tools it uses, and works only in tabs it opened.
- Projects install with `npm ci --ignore-scripts` from the template's lockfile: the exact versions tested, and no
  package install scripts. A test fails if a package ever needs one.
- Dependabot keeps the template's packages and the workflow's actions current, with a 7-day cooldown.
- `SECURITY.md`: how to report a problem privately, and what the plugin runs, fetches, installs and writes.

### Documentation

- The README is remade: a new opener, the plugin's page first, then a reference. Its update answer names the
  marketplace's Update marketplace action, which updates the plugin too.
- `CHANGELOG.md`, and `CLAUDE.md` with how this repo is worked on and released (`scripts/release.mjs`).

## [0.3.0] - 2026-12-10

The plugin as `b2c-seo-website-builder`, renamed from `seo-website-redesign`. Versions 0.1.0 (2026-12-08) and 0.2.0
(2026-12-09) came before this changelog.

### Added

- The commands `redesign`, `preview` (start here) and `new-site`, and eight agents: photos, reviews, plan,
  components, write, build, fact-check and an optional legal pass.
- Live mode: sitemap, robots, manifest and `llms.txt` routes, Cloudflare redirects, a pre-build live check, an
  enquiry Worker that sends through Resend with spam checks, and a going-live guide (`npm run launch-guide`).
- A privacy page on every site.
- Settings: agents at once, a model and an effort per step, the preview page cap, the legal pass, Google reviews and
  a default country.

### Changed

- Previews run without a fact check; the full build checks every page.
- The finish serves the site on the first free port and opens it.
