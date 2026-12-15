# Roadmap

What is still to do. Nothing here is a commitment.

## Tools

- Report only: check an existing site against the catalogue and list the changes with their sources, without redesigning it.
- The profile audit's next steps: the build's reviews step on the audit's shared snippet (`references/gbp/reviews.js`, with a mode that keeps the newest 60 five-star reviews), retiring `reviews-extract.js`; then the research tools it came from switched over to the plugin's.
- Run a full build, a carry-on and a new site (`build-site`) end to end on the workflows, and test resuming a stopped run.
- Reset the preview estimate's constants after three carry-ons, and estimate a shop's catalogue from its feed.
- A start quiz for redesigns: products, the main action, booking, address, prices, photos, page groups, look, GA4.
- Update the old css-what the template's dev tools pull in through cheerio, once cheerio accepts css-what 8.1.
- Move the template to TypeScript 7 once typescript-eslint, which Next's lint config uses, supports it (8.75 stops at 6.0).

## Kinds of business

- Decide the categories of business beyond services, each with its own template.
- A shop's header: a Browse panel of every department, the search field and links to the main categories.
- Products shown but not sold online, with pages that end in an enquiry, a call or a visit.

## Outside services

- Decide the default services for a function that can't stay on its own service, and for a new site.
- Proposed: one contract for every connection (link or embed only, documentation named, no secrets, a fallback, a preview never triggers it).
- Connect the business's own chat on going live; test Shopify Inbox off Shopify.

## Large sites

- Fill a group from a template: an agent writes the template and a rule, a script applies it to the rest.
- A page kind for groups that share one layout, and a note when groups share one (a blog split by category).
- A cleaner `named_services` list, including services named only in a sentence.
- Keep a table's rows and columns in the captured text.

## Components

- Plan blocks for a timetable, a document list, a product grid and a booking embed.
- A date and article markup for a post; the hours strip's days before the script runs.
- A check that every form, booking and download has a working place on the built site.
- A page for each person where a site lists its people.

## Data and analytics

- Search Console as an optional input to the plan and writers, and after launch as proof; how to read it is undecided.
- Shop analytics: product views, add to cart, and a Shopify sale joined to the visit.
- A consent banner for sites outside Australia.

## Going live

- A `launch` command: checks before the switch (the domain's email records first), the person's checklist, checks after, a re-check later.
- Test the newsletter sign-up against a real Shopify shop.
- Offer hosting help at the start of a run, and again at launch.
- A small Git-based admin for the owner after going live, and an editing guide in every site for any Claude.

## Legal

- Take the country from `region` in the library (structured data, phone formats) instead of assuming Australia.
- Source the topics in each country's `not-yet-sourced.md`.
- The optional legal pass is not yet tested on a real site.

## To decide

- Run levels by token budget, and which model the agents run on.
- Which catalogue checks a plugin build can't meet, and how strict the fact check is with reworded text.
- Hero photos from the business's Google profile.
