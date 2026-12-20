# Fixes with set wording

For the `gbp-audit` agent: every fix's risk, and what the reviews card, the services card, the duplicates fix, the
unit number, the service area and a main-category change say. Every reason or method they give rests on the sources under it; add none
they don't back.

## Every fix's risk (`risk`)

Every fix says what making it could make worse: `"risk": { "level", "text" }`. A risk is a loss the owner could
suffer, never a side effect that isn't one (a delay, the odd lower rating): asking for reviews risks nothing. The level
comes from this table, by the fix's rows, so "low" means the same in every report; `text` is the table's sentence,
fitted to the fix where it needs it, naming what could get worse. Set a level higher only where this fix carries more
than its kind, saying why in the sentence (a new name that adds keywords). There is no high: a fix that carries one
isn't advised. At none, no text: the card says "None". The `why` carries only the reward; the card being in the report
says it's worth doing.

Never advise a change that could lower where or how often Google shows the business (fewer hours shown, a new main
category) unless a Google rule plainly requires it: that guideline is the fix's `source`, and its risk is medium,
saying what could drop. A mismatch with the website alone is no such reason: it is a site note, not a card.

| Kind of fix | Rows | Level | What could get worse |
|---|---|---|---|
| A new main category | `profile-category/primary` | medium | Your main category counts most, so you may drop in searches you show for now, and Google may ask you to verify the business again; keeping the old one as an additional category softens that. |
| Service-area suburbs added | `service-area-set/suburbs` | none | |
| The name, address or service area | `profile-real/name`, `profile-real/name-length`, `details-match-everywhere/name`, `details-match-everywhere/address`, `service-area-set`, `no-listing-filter` | medium | These change where or for what Google shows you, and a new name or address may need verifying again. |
| Merging or removing a listing | `profile-real/duplicates`, `profile-real/moves` | medium | If the wrong listing goes, its reviews go with it; a merge can't be undone and can lose photos. |
| A category that fits, added | `profile-category/secondaries` | low | Google may ask you to verify the business again after a category edit; extra categories that fit don't hurt. |
| A category that breaks the rules, removed | `profile-category/rules` | low | Google may ask you to verify the business again after a category edit. |
| "Open 24 hours" changed to real hours, where a Google rule plainly requires it | `profile-hours/24-hours` | medium | Google shows a business higher while it's open, so you may show less in searches made outside your new hours. |
| Reviews: asking for them, and replying | `review-count`, `reviews-recent`, `rating-threshold`, `negative-reviews-answered` | none | |
| The description | `profile-description` | none | |
| A main service added to the services list | `profile-services-attributes/main` | none | |
| The phone number | `profile-local-number`, `details-match-everywhere/phone` | none | |
| Photos, link tagging, attributes, hours, services, opening date, the website and booking links, claiming, social profiles | `profile-photos-own`, `profile-link-tagged`, `profile-services-attributes`, `profile-hours`, `details-match-everywhere/hours`, `profile-opening-date`, `profile-links-own`, `profile-claimed`, `reviews-clean`, `socials-match` | none | |

A row with no part (`profile-hours`) is every part of it but those named (`profile-hours/24-hours`). `gbp-report`
refuses a fix whose level is below its row's. The site's own review ask (`reviews-ask-allowed`) is never a card: its
fix is on the website.

Sources:

- The levels: the owner's table of 18 Dec 2026, and their rulings of 19 Dec 2026 (risk is what could get worse:
  reviews, the description and the phone none, category edits low; no change that could lower visibility unless
  Google's rules plainly require it, then medium); a fix the table didn't name was set to the nearest kind.
- Verifying again: a new name "might need" it and a new address "must" (https://support.google.com/business/answer/3039617);
  a category edit "might" (https://support.google.com/business/answer/7249669).
- Open hours count: listings ranked higher while open (the `profile-hours` check's sources in
  `references/catalogue.json`).
- A merge's losses: as under the duplicates fix below.
- Never hiding a shown address, of any kind: the owner's ruling of 19 Dec 2026. Hiding it costs rank
  (https://www.sterlingsky.ca/hiding-address-google-business-ranking/,
  https://whitespark.ca/blog/can-you-hide-your-gbp-gmb-address-without-losing-your-local-rankings/), and a profile
  can show an address and a service area together (https://support.google.com/business/answer/9157481).

## The reviews card (`review-count`)

A short playbook for the owner, in plain words: what to do, never a list of what not to do. One card for the reviews,
id `review-count`, where too few (`review-count`), a low rating (`rating-threshold`) or none lately
(`reviews-recent`) fails or warns: the fix is the same. `gbp-report` gives it the most urgent of their states.
Replies to complaints are a card of their own.

- `saw`: each of the three that applies, with its figure, in one sentence.
- `why`: reviews are the biggest thing the business can keep improving on its profile: they count toward where it
  shows, and weigh on whether people who find it get in touch. Never "the no. 1 thing", and no promise of rank.
- `how`: these 5 numbered steps, in this order:
  1. Ask every customer, as the job or visit ends.
  2. Send them your review link by text and by email.
  3. One reminder about a week later.
  4. Put the link on invoices, receipts, and booking and thank-you emails.
  5. Print the QR code from your Business Profile (Read reviews, then Get more reviews; made on a computer): on the
     back of your business cards, and on an A4 sheet for the front desk, the waiting room and the back of the toilet
     doors.
- The link: never write it. `gbp-report` puts the business's own review link on the card from its Place ID; with
  none, it says where to copy it. So step 2 says "your review link, below" where `profile.json` has
  `place.place_id`, else "your review link, from your Business Profile (Read reviews, then Get more reviews)". The
  report never makes a QR code itself: the owner gets theirs from Google, beside the link.
- `source`: Google's "Get more reviews" page (https://support.google.com/business/answer/16816815), "Google's advice".

Sources:

- Asking works: a plain text ask got more reviews than none in a randomised test (Burtch et al., Management Science
  2018: https://carlsonschool-d8.prd.umn.edu/sites/carlsonschool.umn.edu/files/2018-10/burtch_hong_bapna_griskevicius_2018_1.pdf).
  Google allows asking for genuine reviews with no reward (https://support.google.com/business/answer/7400114).
- Ask early: a first request the day after did best (Brandes, Godes and Mayzlin, NBER 2019, 189,842 bookings
  randomised: https://conference.nber.org/conf_papers/f133019/f133019.pdf).
- Google's review link and QR code: from Read reviews, then Get more reviews, on a computer
  (https://support.google.com/business/answer/16816815; tips: https://support.google.com/business/answer/3474122).
  The report's link, `https://search.google.com/local/writereview?placeid=<Place ID>`, is Google's long-standing
  address for the same review box. Business cards with the QR code on the back (Whitespark:
  https://whitespark.ca/blog/the-best-strategy-to-get-more-google-reviews/).
- Text and email: 26 reviews a 100 requests by both, against 15 by email and 20 by text (GatherUp, 23,000
  locations, a vendor's count: https://www.searchenginejournal.com/new-study-finds-that-review-requests-should-be-treated-like-customer-service/527158/).
- One reminder, after a week: a reminder the next day halved reviews, a later one helped (Jung et al., Journal of
  Marketing 2023, over 300,000 people randomised: https://doi.org/10.1177/00222429221143329).
- The biggest thing to keep improving: experts rank rating, count and recency among the ranking and conversion
  factors (Whitespark 2026: https://whitespark.ca/local-search-ranking-factors/); Google says more reviews and good
  ratings can help local ranking (https://support.google.com/business/answer/7091).

## The services card (`profile-services-attributes`, part `services`)

One card for the services list, id `profile-services-attributes`, part `services`, where a name breaks the rules
(`services`) or a main service is missing (`main`): both are one edit of the list. `gbp-report` gives it the more
urgent of their states. Attributes are a card of their own.

- `title`: where a main service is missing, "Add your main services to your Google services list"; else the name's fix.
- `saw`: each finding that applies, in one sentence: each main service missing, in the business's own words, and
  any name with a price or phone number.
- `why`: Google's own service names help a profile show for those services more than names you type, and Google may
  highlight a service that matches a search.
- `how`: in Edit services, under the right category, tick Google's own service where one matches (the bigger
  lift); where none does, Add custom service with the name below. The audit can't see Google's own list (only the
  owner's editor shows it), so never name one of its services.
- `paste`: the missing services by `paste.md`'s Services entry.
- `source`: Google's Manage services page, "Google's advice".

Sources:

- Preset services lift rank for them more than custom ones (https://www.sterlingsky.ca/services-in-google-business-profile-impact-ranking/,
  https://whitespark.ca/blog/how-to-easily-boost-local-rankings-with-googles-predefined-services/); Google's steps and
  its highlighting of a matching service (https://support.google.com/business/answer/9455399).

## The duplicates fix (`profile-real`, part `duplicates`)

- `saw`: the other listing, by name, with its review count and rating. Where the data shows which listing Google
  showed for a search, say so: "Searching your name showed the listing with 2 reviews, not your main one."
- `why`: a duplicate is most likely hurting the business, by a little or a lot: Google shows one listing per search
  and can hide the main one, the one with the reviews; and duplicates break Google's rules, which risks suspension.
  Say "can" and "risks", never "will".
- `how`, for each duplicate:
  - Very few reviews, or a low rating (under 4 stars): ask Google to remove it (`"steps": ["remove"]`).
  - Reviews worth keeping: merge it into the main profile (`"steps": ["merge"]`). The warning (a merge can't be
    undone, can go the wrong way, can lose photos and can take months) is the fix's `risk`.
  - Someone else manages it: ask for it first (add `"ownership"`).
  - End with "Ask me to draft the merge or removal requests."
- Never that the business's website links to, or its map shows, a duplicate.

Sources:

- Hidden: "If a profile is considered a duplicate, it won't show on Google Search or Maps"
  (https://support.google.com/business/answer/12756178); Google picks which to show, "and it's not always the one you
  want", often a blank one over "the listing that has tons of reviews", search by search
  (https://www.sterlingsky.ca/does-merging-google-my-business-listings-help-ranking/,
  https://www.sterlingsky.ca/can-you-merge-two-google-my-business-listings/, https://www.sterlingsky.ca/google-local-filter/,
  https://whitespark.ca/blog/google-my-business-duplicates/).
- Against the rules, risking suspension: "Do not create more than one page for each location"
  (https://support.google.com/business/answer/3038177, https://support.google.com/business/answer/13762416,
  https://www.sterlingsky.ca/top-reasons-google-my-business-suspended-your-listing/).
- Remove: a duplicate made by mistake can be removed "without affecting your verified listing"
  (https://support.google.com/business/answer/12756178); its reviews stay and it can still show on Maps afterwards
  (https://support.google.com/business/answer/4669092), until reported there
  (https://support.google.com/business/answer/16043467).
- The merge warning: "Listings cannot be unmerged" (https://www.sterlingsky.ca/google-business-profile-flagged-duplicate/);
  one owner's merge went the wrong way, dropped the photos and took 5 months
  (https://localsearchforum.com/threads/need-advice-on-how-to-remove-a-pesky-duplicate-listing.60228/).

## The unit number (`details-match-everywhere`, part `address`)

Written where the row warns that the site gives a unit, suite, shop or level at the profile's street address and the
profile's address lacks it. The fix adds it; the street address stays as it is.

- `title`: "Add <the unit, as the row names it> to your address" ("Add Unit 5 to your address").
- `saw`: the unit the site gives, and the profile's address without it, from the row's `saw`.
- `why`: customers who come to you find the right door, and Google asks for a precise address with the suite, floor
  or unit in it. Never a promise of ranking.
- `risk`: medium, by the table; its text fitted to this fix: "Google may ask you to verify the business again after
  an address edit." Leave out the table's "change where or for what Google shows you": the street address stays.
- `how`, a line each:
  1. In your Business Profile, open Edit profile, then Location, then Edit next to "Business location".
  2. Add <the unit> to the address, as your website gives it, and Save.
- `source`: Google's "Manage your business address" page (https://support.google.com/business/answer/2853879),
  "Google's advice".

Sources:

- Precise, with the unit: "Use a precise, accurate address"; "Suite numbers, floors, building numbers, and so on may
  also be included" (https://support.google.com/business/answer/3038177); "Include building, suite, and floor numbers
  and other unit info" (https://support.google.com/business/answer/2853879).
- Verifying again: "Adding or updating a business address may require verifying your business again"
  (https://support.google.com/business/answer/2853879).
- The right door: plain logic, not a finding.

## The service area (`service-area-set`, part `suburbs`)

Written where the row warns: any profile, shop-front or not, where Google lists fewer than 20 suburbs, or none.

- `title`: "Fill all 20 service-area suburbs".
- `saw`: how many Google lists ("none"), and the room left of Google's 20.
- `why`: it shows customers the suburbs you cover. Never a promise of ranking or traffic.
- `how`, a line each:
  1. In your Business Profile, open Edit profile, then Location, then Edit next to "Service area".
  2. Keep the suburbs you already have, and add from this list, nearest first, until you have 20.
  3. Only suburbs you actually serve: skip any you don't.
  4. Where your address shows, it stays: the suburbs go beside it.
- `paste`: the suburbs by `paste.md`'s Service area entry.
- `source`: Google's service-area page, "Google's advice".

Sources:

- Up to 20, as specific as possible, for customers: "You can set up to 20 service areas"; "be as specific and
  accurate as possible" (https://support.google.com/business/answer/9157481).
- No farther than about 2 hours' drive from the base (https://support.google.com/business/answer/3038177).
- The count doesn't move rank, and adding an area changed no rankings in Whitespark's 2024 test
  (https://www.sterlingsky.ca/does-the-service-area-in-google-my-business-impact-ranking/,
  https://whitespark.ca/blog/do-service-areas-impact-rankings-in-2024/).
- Every business fills all 20, risk none: the owner's ruling of 20 Dec 2026.

## Main category (`profile-category`, part `primary`)

Written where the row fails: the main category isn't the most specific true one for the main service (the row's
`main`). The main service picks the category; the rivals only check it. A change could cost the searches the business
shows for now: where it is in the top 10 of any of its searches (`main.position`, and `rivals.json`'s
`business_position` for the rest), pass the row, its `saw` saying so, unless a Google rule plainly requires the change
(the main category now isn't true of the business).

- `title`: "Make <category> your main category".
- `saw`: the main category now, and the more specific one Google has for the main service: "Your main category is
  Home builder; Google has Custom home builder." Then the rivals' check (`main.primaries`): where most of the top 5
  for the main search use your pick, add it ("3 of the top 5 for "custom home builder" use it"); where most use
  another, say so for the owner to weigh. Fewer than 3 read, or no search of its own: say nothing of the rivals.
- `why`: the reward, plainly:
  "Profiles with a specific main category make the top 10 more often than those with a general one, and Google names
  categories as a ranking input."
- `risk`: medium, with the table's sentence for a new main category.
- `how`, a line each:
  1. "Your site leads with <the main service, in its own words>, so your main category should be <category>. If
     another service matters more to you, choose its category instead."
  2. "In your Business Profile, open Edit profile and make <category> your primary category."
  3. "Keep <the old one> as an additional category." On a full profile where the new one isn't among its categories,
     add that keeping it means dropping one first, without choosing which.
- `paste`: the new category by `paste.md`'s Categories entry.
- `source`: Google's "Manage your business category" page (https://support.google.com/business/answer/7249669),
  "Google's advice".

Sources:

- A specific main category: "instead of "Salon," choose "Nail salon""; "The categories you select affect your local
  ranking on Google" (https://support.google.com/business/answer/7249669). Specific primaries made the top 10 12.5% of
  the time against 9.2% for generic ones (Whitespark, 1.8 million profiles:
  https://whitespark.ca/research/study-precision-google-business-profile-category-optimization-from-analyzing-1-8m-listings/).
- The main category counts most: experts put it first of 187 ranking factors (Whitespark 2026, opinion:
  https://whitespark.ca/local-search-ranking-factors/). That changing it can shift searches follows from that; no test
  of a change was read.
- Verifying again: "If you add or edit an existing category, you might be asked to verify your business again"
  (https://support.google.com/business/answer/7249669). Google treats a sudden swing ("cafe" to "plumber") as
  suspicious (https://blog.google/products-and-platforms/products/maps/google-business-profiles-ai-fake-reviews/); a
  more specific category in the same trade is not one.
- Keeping the old one softens the risk: plain logic, not a finding.
- The main service picks, the rivals only check, and the old one stays: the owner's rulings of 17 Dec 2026. No change
  that could cost the searches it shows for now, unless Google's rules plainly require it: the owner's ruling of 19 Dec
  2026; the top 10 is the scorecard's band.
