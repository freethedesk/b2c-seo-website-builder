# Fixes with set wording

For the `gbp-audit` agent: what the reviews card, the duplicates fix, the service-area suggestion and a main-category
change say. Every reason or method they give rests on the sources under it; add none they don't back.

## The reviews card (`review-count`)

A short playbook for the owner, in plain words: what to do, never a list of what not to do.

- `why`: reviews are the biggest thing the business can keep improving on its profile: they count toward where it
  shows, and weigh on whether people who find it get in touch. Never "the no. 1 thing", and no promise of rank.
- `how`: up to 5 numbered steps, a line each, in this order:
  1. Ask every customer, as the job ends.
  2. Send them your review link by text and by email.
  3. One reminder about a week later.
  4. Put the link on invoices, receipts and thank-you emails.
  5. Print the QR code from your Business Profile (Read reviews, then Get more reviews; made on a computer) where
     customers will see it.
- The link: never write it. `gbp-report` puts the business's own review link on the card from its Place ID; with
  none, it says where to copy it. So step 2 says "your review link, below" where `profile.json` has
  `place.place_id`, else "your review link, from your Business Profile (Read reviews, then Get more reviews)". The
  report never makes a QR code itself: the owner gets theirs from Google, beside the link.
- Fit the steps to the business (`profile.json` `kind`): a trade that goes to the customer asks at the end of the
  job, texts the link that day, hands over business cards with the QR code on the back, and puts it on invoices and
  receipts; a shop or clinic asks as they pay or as the appointment ends, puts the link on receipts, invoices and its
  booking and thank-you emails, and prints an A4 sheet with the QR code for the front desk, the waiting room and the
  back of the toilet doors.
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

## The duplicates fix (`profile-real`, part `duplicates`)

- `saw`: the other listing, by name, with its review count and rating. Where the data shows which listing Google
  showed for a search, say so: "Searching your name showed the listing with 2 reviews, not your main one."
- `why`: a duplicate is most likely hurting the business, by a little or a lot: Google shows one listing per search
  and can hide the main one, the one with the reviews; and duplicates break Google's rules, which risks suspension.
  Say "can" and "risks", never "will".
- `how`, for each duplicate:
  - Very few reviews, or a low rating (under 4 stars): ask Google to remove it (`"steps": ["remove"]`).
  - Reviews worth keeping: merge it into the main profile (`"steps": ["merge"]`), with one line of warning: a merge
    can't be undone, can go the wrong way, can lose photos and can take months.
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
  (https://support.google.com/business/answer/12756178); it can still show on Maps afterwards
  (https://support.google.com/business/answer/4669092).
- The merge warning: "Listings cannot be unmerged" (https://www.sterlingsky.ca/google-business-profile-flagged-duplicate/);
  one owner's merge went the wrong way, dropped the photos and took 5 months
  (https://localsearchforum.com/threads/need-advice-on-how-to-remove-a-pesky-duplicate-listing.60228/).

## The service-area suggestion (`service-area-set`, part `suburbs`)

Written where the row advises: a profile that hides its address, whose suburbs Google doesn't list or lists fewer
than 20.

- `title`: "List the suburbs you serve, up to 20".
- `saw`: where Google lists none, that Maps shows the area as an outline but no suburbs, so how many are set can't be
  seen; where it lists some, how many, and the room left of Google's 20.
- `why`: the service area tells customers where you work, and Google asks for it to be as specific as you can make
  it. Never a promise of ranking or traffic.
- `how`, a line each:
  1. In your Business Profile, open Edit profile, then Location, then Service area.
  2. Keep the suburbs you already have, and add from this list, nearest first, until you have 20.
  3. Only suburbs you actually serve: skip any you don't.
- `paste`: the suburbs by `paste.md`'s Service area entry.
- `source`: Google's service-area page, "Google's advice".

Sources:

- Up to 20, as specific as possible, for customers: "You can set up to 20 service areas"; "be as specific and
  accurate as possible" (https://support.google.com/business/answer/9157481).
- No farther than about 2 hours' drive from the base (https://support.google.com/business/answer/3038177).
- The count doesn't move rank (https://www.sterlingsky.ca/does-the-service-area-in-google-my-business-impact-ranking/,
  https://whitespark.ca/blog/do-service-areas-impact-rankings-in-2024/).

## Main category (`profile-category`, part `primary`)

Written where the row fails: the main category isn't the most specific true one for the main service (the row's
`main`). The main service picks the category; the rivals only check it.

- `title`: "Make <category> your main category".
- `saw`: the main category now, and the more specific one Google has for the main service: "Your main category is
  Home builder; Google has Custom home builder." Then the rivals' check (`main.primaries`): where most of the top 5
  for the main search use your pick, add it ("3 of the top 5 for "custom home builder" use it"); where most use
  another, say so for the owner to weigh. Fewer than 3 read, or no search of its own: say nothing of the rivals.
- `why`: the reward, the risk and the verdict, in that order, plainly:
  "Profiles with a specific main category make the top 10 more often than those with a general one, and Google names
  categories as a ranking input. The risk: your main category counts most, so changing it can shift which searches
  you show for, and Google may ask you to verify the business again; keeping the old one as an additional category
  softens that. On balance, it's most likely worth it."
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
- The main service picks, the rivals only check, and the old one stays: the owner's rulings of 17 Dec 2026.
