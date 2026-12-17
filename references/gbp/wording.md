# Fixes with set wording

For the `gbp-audit` agent: what the reviews card, the duplicates fix, the service-area suggestion and a main-category
change say, on top of the usual rules for a fix.
Every reason or method they give rests on the sources under it; add none they don't back. Read on 17 Dec 2026.

## The reviews card (`review-count`)

Written where the check warns, as now. A short playbook for the owner, in plain words: what to do, never a list of
what not to do, and no rules.

- `why`: reviews are the biggest thing the business can keep improving on its profile: they count toward where it
  shows, and weigh on whether people who find it get in touch. Never "the no. 1 thing", and no promise of rank.
- `how`: up to 5 numbered steps, a line each, in this order:
  1. Ask every customer, as the job ends.
  2. Send them your review link by text and by email.
  3. One reminder about a week later.
  4. Put the link on invoices, receipts and thank-you emails.
  5. Print the QR code from your Business Profile (Read reviews, then Get more reviews; made on a computer) where
     customers will see it.
- The link: never write it, in `how` or `paste`. `gbp-report` puts the business's own review link on the card, ready
  to copy, built from the Place ID (`profile.json` `place.place_id`); with no Place ID it gives none and says where to
  copy it instead (in the Business Profile, Read reviews, then Get more reviews). So step 2 says "your review link,
  below" where there is a Place ID, and "your review link, from your Business Profile (Read reviews, then Get more
  reviews)" where there is none. The report never makes a QR code itself: the owner gets theirs from Google, beside
  the link.
- Fit the steps to the business (`profile.json` `kind`): a trade that goes to the customer asks at the end of the
  job and texts the link that day, hands over business cards with the QR code on the back, and puts it on invoices
  and receipts; a shop or clinic customers visit asks as they pay or as the appointment ends, puts the link on
  receipts, invoices and its booking and thank-you emails, and prints an A4 sheet with the QR code for the front desk,
  the waiting room and the back of the toilet doors.
- `source`: Google's "Get more reviews" page (https://support.google.com/business/answer/16816815), "Google's advice".

Sources:

- Asking works: a plain text ask got more reviews than no ask in a randomised test (Burtch, Hong, Bapna and
  Griskevicius, Management Science 2018, 2,000 buyers:
  https://carlsonschool-d8.prd.umn.edu/sites/carlsonschool.umn.edu/files/2018-10/burtch_hong_bapna_griskevicius_2018_1.pdf).
  Google's policy allows asking for genuine reviews with no reward (https://support.google.com/business/answer/7400114).
- Ask early: a first request the day after did best, falling with each day's wait (Brandes, Godes and Mayzlin, NBER
  2019, 189,842 bookings randomised: https://conference.nber.org/conf_papers/f133019/f133019.pdf).
- Google's review link: from the Business Profile's Read reviews, then Get more reviews, shared by email and messages
  (https://support.google.com/business/answer/16816815); tips (https://support.google.com/business/answer/3474122).
  The report's link, `https://search.google.com/local/writereview?placeid=<Place ID>`, is Google's long-standing
  address for the same review box; Google's page names no address, so a profile with no Place ID read gets none.
- Google's QR code: made beside the link in Get more reviews, on a computer
  (https://support.google.com/business/answer/16816815). Business cards with the QR code on the back, handed over in
  person (Whitespark: https://whitespark.ca/blog/the-best-strategy-to-get-more-google-reviews/).
- Text and email: 26 reviews a 100 requests by both, against 15 by email and 20 by text (GatherUp, 23,000
  locations, a vendor's count: https://www.searchenginejournal.com/new-study-finds-that-review-requests-should-be-treated-like-customer-service/527158/).
- One reminder, after a week: a reminder the next day halved reviews, a later one helped (Jung, Ryu, Han and Cho,
  Journal of Marketing 2023, over 300,000 people randomised: https://doi.org/10.1177/00222429221143329;
  https://knowledge.wpcarey.asu.edu/20230302-seeking-reviews-online-buyers-ask-later).
- The biggest thing to keep improving: experts rank the rating and the review count among what turns a view into a
  call, and count, rating and recency among the ranking factors (Whitespark Local Search Ranking Factors 2026:
  https://whitespark.ca/local-search-ranking-factors/); more reviews and good ratings can help local ranking, Google
  says (https://support.google.com/business/answer/7091).

## The duplicates fix (`profile-real`, part `duplicates`)

- `saw`: the other listing, by name, with its review count and rating. Where the data shows which listing Google
  showed for a search (`listings.json`'s searches, `rivals.json`), say so: "Searching your name showed the listing
  with 2 reviews, not your main one."
- `why`: a duplicate is most likely hurting the business, by a little or a lot: Google shows one listing per search
  and can hide the main one, the one with the reviews; and duplicates break Google's rules, which risks suspension.
  Say "can" and "risks", never "will".
- `how`, for each duplicate:
  - Very few reviews, or a low rating (under 4 stars): ask Google to remove it (`"steps": ["remove"]`).
  - Reviews worth keeping: merge it into the main profile (`"steps": ["merge"]`), with one line of warning: a merge
    can't be undone, can go the wrong way, can lose photos and can take months.
  - Someone else manages it: ask for it first (add `"ownership"`).
  - End with "Ask me to draft the merge or removal requests."
- Never that the business's website links to, or its map shows, a duplicate: the listing hunt uses the site's place
  ids to find listings, but the site's link is not this fix's issue.

Sources:

- Hidden: "If a profile is considered a duplicate, it won't show on Google Search or Maps"
  (https://support.google.com/business/answer/12756178). Google picks which to show, "and it's not always the one you
  want" (Sterling Sky: https://www.sterlingsky.ca/does-merging-google-my-business-listings-help-ranking/); the common
  case is a blank listing shown while "the listing that has tons of reviews" is filtered out
  (https://www.sterlingsky.ca/can-you-merge-two-google-my-business-listings/); the filter works search by search
  (https://www.sterlingsky.ca/google-local-filter/); duplicates can "outrank or hide the owned listing"
  (https://whitespark.ca/blog/google-my-business-duplicates/).
- Against the rules, risking suspension: "Do not create more than one page for each location", and Google may
  suspend profiles that break its guidelines (https://support.google.com/business/answer/3038177); a pattern of
  breaches can suspend every profile on the account (https://support.google.com/business/answer/13762416); duplicates
  are among the common suspension causes (https://www.sterlingsky.ca/top-reasons-google-my-business-suspended-your-listing/).
- Remove: a duplicate made by mistake can be removed "without affecting your verified listing", and removing one
  removes all its content (https://support.google.com/business/answer/12756178); it can still show on Maps afterwards
  (https://support.google.com/business/answer/4669092).
- The merge warning: "Listings cannot be unmerged"
  (https://www.sterlingsky.ca/google-business-profile-flagged-duplicate/); in one owner's case Google marked the main
  profile a duplicate of the duplicate, the merge that followed dropped the photos, and it all took 5 months
  (https://localsearchforum.com/threads/need-advice-on-how-to-remove-a-pesky-duplicate-listing.60228/,
  https://localsearchforum.com/threads/need-advice-on-how-to-remove-a-pesky-duplicate-listing.60228/page-2).

## The service-area suggestion (`service-area-set`, part `suburbs`)

Written where the row advises: a profile that hides its address, whose suburbs Google doesn't list (Maps draws only
the outline) or lists fewer than 20. Never for a profile that shows a street address: the checks never advise it.

- `title`: "List the suburbs you serve, up to 20".
- `saw`: where Google lists none, that Maps shows the area as an outline but no suburbs, so how many are set can't be
  seen; where it lists some, how many, and the room left of Google's 20.
- `why`: the service area tells customers where you work, and Google asks for it to be as specific as you can make
  it. Never a promise of ranking or traffic: tests show the number of areas doesn't move rank.
- `how`, a line each:
  1. In your Business Profile, open Edit profile, then Location, then Service area.
  2. Keep the suburbs you already have, and add from this list, nearest first, until you have 20.
  3. Only suburbs you actually serve: skip any you don't.
  Where Google lists some, step 2 says to add these beside the ones already there, up to 20.
- `paste`: the suburbs by `paste.md`'s Service area entry: up to 20 where none are listed, else only the free slots,
  none already listed.
- `source`: Google's service-area page, "Google's advice".

Sources:

- Up to 20, as specific as possible, what it is for: "You can set up to 20 service areas based on the cities,
  postcodes or other areas that you serve"; "When you set your service area, be as specific and accurate as
  possible"; "it helps people find your Business Profile. Your service area shows customers where you can provide
  your products and services" (https://support.google.com/business/answer/9157481).
- No farther than about 2 hours' drive from the base (https://support.google.com/business/answer/3038177).
- The count doesn't move rank: two tests found adding a service area changed no ranking
  (https://www.sterlingsky.ca/does-the-service-area-in-google-my-business-impact-ranking/,
  https://whitespark.ca/blog/do-service-areas-impact-rankings-in-2024/).

## Main category (`profile-category`, part `primary`)

Written where the row fails: the profile's main (primary) category isn't the most specific true one for its main
service (`services.json`'s first: the row's `main`). The main service picks the category; the rivals only check it.

- `title`: "Make <category> your main category".
- `saw`: the main category now, and the more specific one Google has for the main service: "Your main category is
  Home builder; Google has Custom home builder." Then the rivals' check, from `main.primaries`: where most of the top 5
  for the main search use your pick as their main category, add it ("3 of the top 5 for "custom home builder" use
  it"); where most use another, say so for the owner to weigh ("Most of the top 5 for "custom home builder" use Home
  builder"); never let it change the pick. Fewer than 3 read, or no search of its own: say nothing of the rivals.
- `why`: the reward, the risk and the verdict, in that order, plainly:
  "Profiles with a specific main category make the top 10 more often than those with a general one, and Google names
  categories as a ranking input. The risk: your main category counts most, so changing it can shift which searches
  you show for, and Google may ask you to verify the business again; keeping the old one as an additional category
  softens that. On balance, it's most likely worth it."
- `how`, a line each:
  1. "Your site leads with <the main service, in its own words>, so your main category should be <category>. If
     another service matters more to you, choose its category instead."
  2. "In your Business Profile, open Edit profile and make <category> your primary category."
  3. "Keep <the old one> as an additional category."
  On a full profile where the new one isn't among its categories yet, step 3 adds that keeping it means dropping one
  first, without choosing which.
- `paste`: the new category by `paste.md`'s Categories entry, its `note` "Your main category".
- `source`: Google's "Manage your business category" page (https://support.google.com/business/answer/7249669),
  "Google's advice".

Sources:

- A specific main category: "select a specific category from the list ... instead of "Salon," choose "Nail salon"";
  "The categories you select affect your local ranking on Google"
  (https://support.google.com/business/answer/7249669). Profiles with a specific primary category had a 12.5% rate of
  appearing in the top 10 against 9.2% for a generic one (Whitespark, 1.8 million profiles, counted:
  https://whitespark.ca/research/study-precision-google-business-profile-category-optimization-from-analyzing-1-8m-listings/).
- The main category counts most: 47 experts put the primary category first of 187 ranking factors (Whitespark Local
  Search Ranking Factors 2026, opinion: https://whitespark.ca/local-search-ranking-factors/). That changing it "can
  shift which searches you show for" follows from that; it is not a finding: no test of a change of main category was
  read.
- Verifying again: "If you add or edit an existing category, you might be asked to verify your business again"; how
  often is not stated (https://support.google.com/business/answer/7249669). An edit usually takes up to 10 minutes to
  review, sometimes up to 30 days (https://support.google.com/business/answer/3038311). Google treats a sudden swing
  ("cafe" to "plumber") as suspicious (https://blog.google/products-and-platforms/products/maps/google-business-profiles-ai-fake-reviews/);
  a more specific category in the same trade is not one.
- Keeping the old one softens the risk: plain logic, not a finding. Google also says a specific primary can show for
  the broader searches ("Pizza restaurant" for "Restaurants": https://support.google.com/business/answer/7249669).
- The main service picks, the rivals only check, and the old one stays: the owner's rulings of 17 Dec 2026.
