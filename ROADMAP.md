# Roadmap

Ideas and plans, written down so they aren't lost. Nothing here is a commitment.

## The three tools

1. **Full redesign.** The main tool, and the only one being built right now. Takes a URL and rebuilds the whole site.
2. **Preview redesign.** Built: the main pages, and every other page says it isn't built yet. It is recommended
   for sites above about 20 pages, and ends with an estimate of the full build's tokens and time from its own
   figures. The full build carries on from its folder (`redesign <folder>`), keeping its capture, plan, design and
   built pages; it may change any built page it needs to. The preview asks what to change, and the full plan takes the
   changes in, a redesign's as a new site's (the owner, 11 Dec 2026). A preview has no fact check, so the full build
   checks every page, the preview's too (the owner, 10 Dec 2026); the estimate counts it. Next: set the estimate's
   constants again after three carry-ons, and estimate a shop's catalogue (a feed), which it leaves out today.

   **One way in (the owner, 11 Dec 2026; built, not yet run end to end).** Every build is a front that ends with a
   finished `plan.json`, then one shared workflow, `make`, that builds what the plan lists (components, writers, build
   and look, the fact check beside the look). `redesign-front` (scope `preview` or `full`) and `carry-on-front` run
   `make` inside them, so a stopped run resumes as one; `build-new-site`'s front stays in the conversation and starts `make`.
   `rebuild-site <address>` asks one question, whether to stop at a preview (recommended); `--full` answers no, and
   `preview-rebuild-site <address>` answers yes.
3. **Report only.** Not being built yet. Checks an existing site against the catalogue and outputs the recommended changes with their sources, without redesigning anything. This suits people who want the research-backed recommendations but don't want to adopt our style and design. The full redesign does not audit the original site: its goal is to carry the site's content and functions over to a better site, so this tool is where "what was wrong with the old site" belongs.

## A new site, with no old one

Built (9 Dec 2026), not yet run end to end: `build-new-site`, also reached from `rebuild-site` or `preview-rebuild-site` with no address.
The person sees five steps: a few questions, the preview question among them; three local competitors that rank,
found in their own Chrome, to approve; the questions the planned pages need, mostly boxes to tick; a preview to
review, where they want one; the full build.

- **The business's own words are the only source of claims about it:** its answers (`capture/answers.txt`), its
  Google profile, its social pages and any old site, each cited by the fact check as a captured page is. Where it says
  little, the pages are filled with general explanation of each service that promises nothing about the business.
- **The competitors give structure, never content.** They are captured outside `capture/`, and the report explains
  the site from what they do (the plan's `learned`).
- **No logo:** the colours and type are the agent's, and the name is drawn as a wordmark (`npm run wordmark`).
- **Assumed for now, to confirm:** the business owner runs the plugin in their own Claude Code; and the run ends as
  the full build does, with no hosting work.

## The start quiz

Every build starts with a short quiz of what the person wants and the details the build needs. Giving only an address and having that site made better always stays possible: the quiz then asks only what the site cannot answer. The same quiz serves a build from competitor examples.

Questions so far. Add one whenever a run shows it is needed.

1. **Where do we start?** Your own site's address, or the addresses of sites you want yours to be like.
2. **Products.** Do you want products shown on the site? Can customers buy them online?
   - Bought online: the shop runs on Shopify (see Business types). Which shop is it?
   - Shown only: how does someone buy (call, enquire, visit)?

Suggested from the runs so far, where the build had to guess or left it for the owner to confirm:

3. **What should a visitor do?** Call, send an enquiry, book online, visit, buy. Which comes first? The answer sets the header's main button (see Business types).
4. **Booking.** Do you use a booking system? Its address.
5. **Where you work.** A street address shown to the public, or an area served with the address kept private.
6. **Reviews.** Your Google Business Profile, and whether your industry may show reviews (regulated health may not).
7. **Prices.** Which prices may be shown.
8. **Photos and logo.** Your own photos and a logo file, where the site's are few or poor.
9. **Pages in bulk.** For each group of similar pages (posts, suburb pages): rebuild, merge or leave out.
10. **Sites you like the look of.** For the design, not the words.
11. **What you change yourself.** Deals and banners, featured products, opening hours, posts: which do you edit on your site today, where, and how often? Anything changed often has to stay editable without a rebuild.
12. **Measuring.** Your GA4 measurement ID, if you have one. With it the site measures calls, enquiries, bookings and directions from the first visit.
13. **Colours and look (the owner, 10 Dec 2026).** Are there colours or a look you want kept or avoided? Colours and fonts can also change cheaply at the end, because they are set in one place (see Design direction).

## Business types

- **Service businesses first.** The component library was built on service businesses (trades, clinics, professional services), so the first version is for them.
- **Other kinds of business, later.** The library is meant to cover all businesses in time. A business that sells products needs a different setup from one that sells a service. The plan is a few categories of business, each with a template to match. Which categories is still to be decided.
- **Shops that sell online: our pages in front, Shopify behind.** The redesign draws the browsing pages (home, listings, products, search). Products, stock, the cart, the checkout, payments and orders stay on Shopify, read through its storefront feed. The shop templates are designed around Shopify. The cart and the wish list are built (8 Dec 2026): they live in the visitor's browser, and until the site goes live, Check out says nothing was ordered and offers the phone. The sign-in and create-account pages are the original's forms, field for field, and send nothing (the owner: a full build, it just does not submit). Going live connects them to the shop's own accounts.
- **A shop's home page: up to three product rows.** Each row is a Shopify collection, with a plain name as the heading and a link to the whole collection, so the owner changes a row by editing the collection. The rows are filled from the lists the shop's own home page features, in its order, then topped up from categories (the pinned ones first, then the largest by products in stock). A row needs at least four products in stock; one with fewer is skipped. Where no rows are possible, the home page keeps the service layout and its pinned-pages section. With rows that section is dropped, and the pinned departments go first in the department grid. A preview reads the owner's lists from the rows on their live home page. Nothing in a row moves by itself.
- **What a shop's owner changes often stays in Shopify.** Our pages replace the theme, so the theme editor no longer controls them. The agreed route for content such as deals and banners, if a build ever needs it: custom content entries in Shopify (an image, a link, optional dates), which the owner edits there and the page reads in the visitor's browser, so a change shows without a rebuild. This needs one access key from the owner; without a key, a blog used as the list does the same job. A deals strip is not part of the shop template: it does not need to be built.
- **The header's main button follows what the business most wants a visitor to do.** The same choice is the second action in the phone's bottom bar, beside Call. A business that takes bookings: Book. A place customers walk into without arranging anything (a shop, a showroom), with no bookings: Visit the store, which opens directions and reads "Directions" in the phone bar. Neither: the enquiry or quote form. Both: the agent judges, unless the person has said in the start quiz. A street address alone does not earn the directions button: a trade's office is not a place customers walk into. Built: the plan step decides it.
- **A shop's header.** The menu row is the business: Contact, the main button, the phone number, account and cart. No About. Under it a shop row: a Browse button and the search field, with links beside it to the few categories the plan most wants found (`navServices`): no popular searches. Browse pulls a panel out from the side with every department, an icon each, under the name its page carries; the same list on a phone and a desktop. On a phone the search field sits under the logo, always there, and the menu runs: the main button, Contact, the business's own pages, Browse, with an icon on every row and no phone number (the call button is beside it). Any list in the phone menu, Browse included, drops open in place when pressed: no second screen. A site with no shop has no second row. Search goes through the shop's own Shopify. Being built on the first shop.
- **Products shown but not bought online.** A different case, picked by the start quiz: the product pages end in an enquiry, a call or a visit.

## Outside systems (bookings, embeds)

A redesign copies a site and improves it, so everything the original does must still work.

- **Keep the same service.** Where a function runs on an outside service (a booking widget, a payment link, a sign-up form), the new site carries on with that service. This is usually possible: what works on one site can nearly always be made to work on another.
- **Where it cannot be kept, the person decides.** Nothing is swapped for another service silently.
- **Defaults come in only in two cases:** a function that cannot be matched on its own service, and a site built from scratch (see "A new site, with no old one"). Which defaults is still to be decided. Bookings have no single obvious one the way products have Shopify: the systems are split by what is booked (appointments, classes, nights, tables, hire, tours).
- **No list of supported integrations.** The plugin does not say it works with services X, Y and Z. An agent reads the service's own documentation and walks the person through connecting it.
- **Proposed, not yet ruled on:**
  - The agent goes as far as a link or an embed by itself. Anything that needs a key or a server goes on the
    going-live checklist (decided, see Going live and backends).
  - The agent names the documentation page behind each thing it connects.
  - Every connection meets one contract: the visitor can finish the job, a preview never triggers the real thing, no secret goes in the site, a phone or form fallback exists, and the built page is checked with the widget on it.
  - In a preview, a booking button opens a "not built yet" page (the owner, 8 Dec 2026: fine for a preview). A full
    build connects the business's own booking service.
- **Built (8 Dec 2026):**
  - The inventory lists add-ons: every outside script and embed, named where known (a chat, a shipping calculator,
    a pay-later line, back-in-stock alerts, a reviews widget, share buttons, video), by its host where not. Tracking
    and cookie banners are listed but marked as not a visitor's.
  - The plan must place every add-on a visitor uses, or drop it with a reason the owner would accept.
  - The rule (the owner's): an add-on is still there and works as on the original; it just cannot send until the
    site goes live. A send says nothing was sent and offers the phone and email, as a form does.
  - Chat is the first add-on with a pattern: its service and the original's greeting are in the business details,
    and its button opens a chat window. A message sent there is marked "Not sent", on a live site too: it has no
    address to answer, so it does not go through the enquiry form's worker. Going live is meant to connect
    the business's own chat, but that is not built. Shopify Inbox is made for Shopify's own storefront, so it is
    untested off it.
- **Next:** the same pattern for the other add-ons that recur (pay later, a shipping calculator, back-in-stock
  alerts), once a second site shows which recur.

## Large sites and page groups

- **Capture lists every page and groups them.** One-off pages are read one by one. Pages that share a layout (posts, products, suburb pages) form a group: a few are saved and read, and a full build rebuilds every group. Nothing is dropped silently. This part is built.
- **Filling a group from a template, later.** An agent reads a few pages of a group and writes its template and a rule for pulling each page's parts. A script applies the rule to the rest and lists the pages that did not fit. The words come across unchanged, and the improvements come through the template.
- **A kind of page for groups, later.** The component library has fixed pages and services. It needs a third kind for a group that shares one layout.
- **Groups that are really one, later.** A blog filed under category folders shows up as one group per category. Capture should say when groups share a layout.
- **A cleaner list of named services, later.** The inventory's `named_services` is mostly headings (policy sections, product and staff names) and misses services named only in a sentence. The plan agent checks the pages itself.
- **Tables keep their rows, later.** A page's text lists a table's cells one by one, so a timetable loses which class is on which day. Until this is fixed the plan sends the writer to the saved HTML.

## The component library

Found on the first full run, on a clinic's site of about 60 pages.

- **Blocks for what that run built by hand, later.** A timetable, a list of documents, a product grid and an embedded booking system each became a custom component, though the library already draws the first three. As blocks, that site would have needed no custom code.
- **A custom component is told where it sits, later.** It is given the site and the page, not its own id or the background band it lands on.
- **Smaller gaps.** A timetable with any number of days. Prices as cards, not only as a table in the text. Captions and links on a section's photos. A date and article markup for a post. Which part of the home photo is kept when it is cropped. The strip above the header shows the first row of hours without its days until the page's script runs.
- **A check that every job can be done, later.** The plan gives each form, booking and download its new place. Today an agent finds each one on the built site by hand.

## Search Console and analytics

- **Optional inputs, later (the owner, 10 Dec 2026).** A run works on the public site alone, but businesses often have Search Console data, and when the person can give access it should shape the build. The plan keeps the addresses and words of pages that earn impressions and clicks, and redirects old addresses that still get traffic. Writers get the searches people actually use, to choose each title's and heading's search term (`keyword-in-headings`). Pages that show often but are rarely clicked get their titles looked at first. How to read it (the person's export, an API key, or the browser with their sign-in) is not decided.
- **Proof afterwards, later.** The same data after launch shows whether the redesign worked.
- **Analytics in the new site: built** (see Going live and backends). The template knows where the call button, the form and the booking link are, so every site measures them the same way.

## Design direction

- **The logo is fixed, the rest is inspiration.** The logo is used unchanged and the palette is built from its colours. The original site's colours, fonts and look are inspiration, not something to copy.
- **No design options before building (the owner, 10 Dec 2026).** The plugin does not show two or three looks up front. Fewer choices are better, and an owner cannot judge a layout on SEO or conversion. Colours and fonts sit in one central file, the theme (`src/app/theme.css`), so changing them at the end, on request, is the cheap path.

## Reviews

- **Collecting Google reviews, untested.** The command has a step for it that needs a browser tool and the business's Google profile. It has not been run yet: the first test site was a health business, which may not show reviews.

## Content

- **How strict the fact check is.** The owner's view, as a note and not a ruling: holding the new text to the
  original's wording may be too limiting, since AI keeps a sentence's meaning well when it rewrites it. Today the fact
  check reads every claim but writes down only what is wrong or uncertain, and treats a page carried mostly word for
  word by its changed sentences only (a typo or a dash fixed is no change; a figure or a "not" is).
- **FAQ markup stays (the owner, 10 Dec 2026).** Google stopped showing FAQ rich results for every site on 7 May
  2026. The template keeps its FAQPage markup on purpose: it does no harm.

## Country and legal checks

- **Country as a fact: started (9 Dec 2026).** The plan records the business's country (`region`, from its address,
  phone format, currency and domain; the likeliest where it is unclear), and the plan, writers and fact
  check keep to the sections of `references/legal/<region>/` that the plan names as applying (`legal`): Australia,
  the USA, the UK and the EU so far. With no reference for the country, the run holds to inventing no claims and
  says so at the end. Still to do: the component library assumes Australia in places (the country in the structured
  data, phone number formats), which could come from `region`.
- **The reference files, next.** Most of the Australian file's topics came over from the first notes without a
  source ("to add"): each needs its instrument, section and address, read from the register.
- **An optional legal pass: built (9 Dec 2026), not yet run on a real site.** Offered at the very end of a full build,
  default no, never in a preview. The `legal` agent treats the reference file as a guide only and researches the
  business's own country: every concern rests on a source saved that day (`npm run legal:source`), the law first and
  a regulator's guidance second, quoted word for word (`npm run check:legal` finds each quote in its source). It
  writes numbered issues, each with the issue and pages, why, a recommendation and the sources, and a short "not
  verified" list. The person names the numbers to apply; the changed pages are checked and fact-checked again. Not
  legal advice: it never says a site complies. A PDF cannot be saved as a source (that needs a dependency the
  template does not carry), so the agent uses a register's HTML version of the same text.

## Going live and backends

- **The goal (the owner, 10 Dec 2026).** Someone with no web development skills runs one command and has the site
  built in under an hour and live in under two, on as few tokens as possible.
- **Levels by token budget (to decide).** A run may need levels set by the person's token budget, from a lean run to a
  thorough one. A preview has no fact check (the owner, 10 Dec 2026).
- **A redesign is a preview until it goes live.** It is not indexed, and its forms send nothing.
- **The switches sit in the site's own facts file** (`src/content/business.ts`, the `live` block), beside the hours and the address. Nothing secret goes there, because every value ends up in the pages. A private key lives on the host.
- **Two switches.**
  - *Measuring* is switched on by the GA4 measurement ID alone (`live.analyticsId`), so the events can be tested on a preview. Built: see below.
  - *Live mode* (`live.mode: 'live'`) is everything else. Built (10 Dec 2026): the no-index mark comes off (a cart or account page keeps its own), the build adds the Search Console verification tag (`live.searchConsole`), and `robots.txt` allows crawling and names the sitemap. The enquiry form and the sign-up box send for real (`live.forms`: where each one sends).
- **Built into every full build, live or not (the owner, 8 Dec 2026; built 10 Dec 2026):** the sitemap, `robots.txt`, `llms.txt` and a web app manifest, written for the business's real address. `llms.txt` stays though Google ignores it: it costs nothing, and other AI tools may read it. Until live mode, the pages' no-index mark is what keeps the site out of search.
- **The build refuses a half-set live site: built (10 Dec 2026).** Live mode with no form destination (`live.forms` for the enquiry form, `footer.signup.send` for the sign-up box), no real address, a page still a stub, or more old addresses than Cloudflare's 2,000 redirects fails the build before it starts.
- **The switch changes what is built, not what is published.** Putting the site on the real address stays a separate, deliberate step.
- **The host: Cloudflare (decided 10 Dec 2026).** It is free for business use; it reads a plain redirects file, and the
  plan's redirects are already a list (built 10 Dec 2026: every build writes `out/_redirects`); its functions run the enquiry form; Turnstile, the spam fallback, is built in;
  and the domain's DNS can sit in the same account. Vercel's free plan is for personal, non-commercial use only. The
  plugin supports one host properly, not several loosely. Built (10 Dec 2026): the site is a Worker with static
  assets (`wrangler.jsonc`), which Cloudflare recommends over Pages for a new site; the pages are served as files, and
  only `/api/*` runs code.
- **The going-live guide: built (10 Dec 2026).** A full build's finish runs `npm run launch-guide`, which writes
  `LAUNCH.md` into the project from the site's own files (business.ts, the sign-up box, the plan's redirects and the
  ones Cloudflare's file can't hold, the pages): that site's steps in the order below, each one the person must do
  saying what doesn't work until it is done, and the steps it has no use for left out. A script writes it, so it costs
  no agent tokens. It looks up the domain's email records once and makes them a hard stop before the domain moves.
  The person, or their own agent, follows it; a preview's finish says only that a preview isn't meant to go live.
- **A `launch` command (decided 10 Dec 2026, not built).** Run once a full build is done. The guide above does the
  telling; `launch` adds the checks a script can run.
  - *Before the switch:* it checks the build is complete and ready to go live, and reads the domain's current DNS
    records.
  - *The person's part:* the going-live checklist (below).
  - *After launch:* every old address leads to the right page, the sitemap loads, no page is no-index, a test enquiry
    arrives, and the analytics events fire.
  - *Run again,* it re-checks a live site.
  - *The order:* a private GitHub repo connected to Cloudflare; the site staged on the host's free address, still
    no-index; live mode on; the domain attached; the checks above; Search Console (verify, send the sitemap, request
    indexing); the old site kept for a few weeks before its hosting is cancelled.
- **The email trap is a hard check.** Many small businesses get their email from the company that hosts their old
  site. `launch` reads the domain's DNS first, lists the email records (MX, SPF, DKIM), and won't go ahead with the
  switch until they are carried over. It also says not to cancel the old hosting until email has moved.
- **Measuring, built.** With the ID set, every page loads Google's tag and sends an event for a press on a phone number, an email address, a map link or a booking button (each with where on the page it was), for a sent enquiry and for a newsletter sign-up. No event carries what a visitor typed. With no ID nothing is loaded or sent. Creating the property and marking the events as key events are steps in the owner's own Google account. Still to do: a shop's product views and add to cart, joining a sale on Shopify's checkout to the visit, and a consent banner for a site outside Australia.
- **The newsletter sign-up.** The footer's sign-up box is built, and in a preview it sends nothing. Each site records where its original's form posts (`footer.signup.send`), and in live mode the box posts there (built 10 Dec 2026), so the list stays on the service the business already uses. For a Shopify shop that is a plain form post to the shop's own address, with no key and no server. Unproven: it has not been run against a shop, and three things are unknown (whether the shop accepts a post from another site, what the visitor sees afterwards, and whether it still works once the shop sits behind our pages). A test shop would settle them.
- **Where an enquiry goes (decided 8 Dec 2026, built 10 Dec 2026).** The form posts to a small function on the host
  (`worker/enquiry.ts`), in live mode with `live.forms` set (`to`: the inbox; `from`: an address on a domain the
  sending account has verified; the key is the host's secret `RESEND_API_KEY`). It runs
  the checks below, then sends the enquiry through one email-sending account (Resend's free tier is enough for many
  sites) to the business's own inbox, with the customer's address to reply to. The business sets nothing up. Nothing
  is stored but the email itself. A preview sends nothing.
- **Spam (decided 8 Dec 2026, built 10 Dec 2026).** Every form gets a honeypot (a hidden field only a bot fills in) and a time
  check (sent within a few seconds of the page opening is a bot); the function also checks lengths, required fields
  and links. No limit per sender for now: it needs a shared counter the function does not have. If spam gets through
  on a site, an invisible challenge (Turnstile, built into Cloudflare) is switched on for that site.
  - Turnstile is not built: the form and the worker mark where it goes (`TURNSTILE`).
- **A going-live checklist (the owner, 8 Dec 2026).** The plugin cannot open accounts, make keys or change DNS.
  `launch` gives a list of what only the person can set up, each item saying what does not work until it is done and
  roughly how to do it; their own agent does the rest. For example: the email-sending account and its DNS records,
  its key on the host, the analytics property, Search Console, each outside service's connection, the domain.
- **Help offer, said twice only.** At the start of a run the person is told the plugin will walk them through hosting,
  or they can arrange for FreeTheDesk to do it for them. It is not mentioned again until `launch`, after the full
  build: many users are web developers who won't need it.
- **Ownership.** The business owns its domain and accounts. Someone helping is added as a member of the business's
  Cloudflare account, rather than hosting the site in their own.
- **Anything that needs a backend.** The enquiry form needs somewhere to send to. Other kinds of site will need more, such as products for a business that sells them. These should be designed together.

## Owner editing

- **A small admin, for the full build only (agreed, not built).** Never in a preview, and the last step: it comes after
  going live, since it needs the site in a repo and on a host. A Git-based editor (such as Pages CMS or Decap CMS)
  edits the site's own files, with no database.
- **What gets a box:** anything that changes often, shows in more than one place, or must be exactly right.
- **The first set:**
  - an announcement bar with start and end dates, which replaces the info bar above the menu while it is on;
  - holiday closures;
  - everyday facts (hours, phone, address);
  - prices per service: fixed, "from", a range or "on enquiry", with a short note such as "incl. GST";
  - specials;
  - team members.
- **How the fields are found (decided).** The standard ones (hours, phone, address, closures, the announcement bar)
  come from the data files the components already read, which a preview has too. The writers mark the rest in the full
  build, by the rule above (to be added to `write.md`): each in its own pages or hand-off, since they run at the same
  time, and a script merges them into the admin file. No agent sweeps the whole site. Writers will likely mark too
  much, so a later audit of the admin file trims it and tidies how it is organised.
- **Page text:** one text editor per page. Page addresses are locked, and the search title has a length counter.
- **Out of reach:** design controls, layout, and turning pages on or off. Those stay a developer or Claude Code job.
- **Safety:** the checks run on every save before it goes live, and a daily rebuild ends dated items.
- **An editing guide, later.** Every site carries a short instructions file for any Claude: where the facts live, which
  checks to run, and what not to touch. With the checks gating every change, "ask Claude to change X" works for
  anything, and gets more useful as AI tools reach more owners.

## To decide

- Which catalogue checks apply to a plugin build. Some depend on what the business's platform can do (a shop's stock and restock dates come from Shopify) or on things outside the site. Go through the catalogue and mark the ones a build cannot meet.

- A page for each person (the owner, 8 Dec 2026: yes; not built). Where a site lists its people (physios, psychologists, music teachers), customers search for them by name. Keep the list page, and give each person their own page that can be indexed.
- Hero images: a page keeps the photo its original opened with unless it fails a named test (decided 8 Dec 2026;
  `agents/plan.md`, checked by `check:plan`). Stock is not such a test: a real photo beats stock only as a
  tie-breaker, never over the original's own choice (the owner, 9 Dec 2026). A page with no photo fit to use has none (the owner, 8 Dec 2026):
  the hero is its words on the band, never a stock or made-up picture. A card with no photo keeps the logo in the
  picture area: the person running the plugin can see that more photos would fill it. Later, maybe: the photos the
  owner posted on their Google Business Profile, where the capture can get them.
- Videos in captured text (a YouTube embed) stay a plain link to the video for now (the owner, 8 Dec 2026).
- A stock-photo fallback through Openverse (`template/scripts/stock.mjs`: CC0 and the public domain mark only, each
  photo's source, creator and licence in `photos.txt`) is on trial, wired into no step. The owner decides after
  seeing it on a preview.
- Before release: how the capture introduces itself to a site (today as a desktop browser) and whether it follows `robots.txt` rules (today it does not).
- Which model the agents run on. Each agent names `opus` today, the owner's preference for now (Opus 5.5); leaving it out would use whatever the person's session uses. Later.
- Who applies the fact check's findings: the fact check itself, the clear-cut ones, leaving what the owner must confirm (the owner, 9 Dec 2026). It starts while the build looks, and checks again the pages the build changed after. Since 10 Dec it writes each fix as exact edits and `npm run apply-findings` makes them; it is resumed only for the pages the build changed and the fixes the script could not make (the owner, 10 Dec 2026).
