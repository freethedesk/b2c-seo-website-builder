# Finding every listing of the business

The profile step's hunt, before it reads the main profile: every listing Google has of this business, and every
listing that shares its address, phone or website. Duplicates and old addresses split a business's reviews, and
Google hides all but one listing; a listing that shares an address can hide this one from the map. Read on 15 Dec
2026, from tests on real profiles.

## What to search

`node "<plugin>/scripts/gbp-urls.mjs" --city <city> --phone ... --name ... --trade ... --address ... --batch <tabId>`
builds the searches; keep each `browser_batch` to 3 or 4 of them. Give it everything the site and the person gave:

1. **Every phone number**, the profile's and the site's (`data/site.json` `summary.phones`): the script searches each
   in every form (bare digits, spaced, `(08)`, `+61`), and every form stays: only some forms find a listing, and
   which differs (one audit found it by the spaced form alone, another by the bare digits alone).
2. **Every name**: the business's name as the site gives it, as the profile gives it, and any old or trading name
   the site or the person mentions.
3. **The trade at the address** (`--trade` with `--address`), for a business with a street address: the same trade's
   listings at that address, such as a practitioner's own listing at a clinic, or another business in a shared office.
4. **Each place id** the site's map embeds (`summary.placeIds`, `0x...:0x...`): open each as a place page
   (`--place "<name>=<ftid>"`). A map embed that points at a listing other than the main one is a common duplicate.
   The site's link is only how it was found: the audit raises the duplicate, not the link, so leave it out of `note`.
5. **Old addresses**: any the site, its comments, the person, or the reviews and the owner's replies mention ("since
   we moved from Fremantle"), searched as the business's name with that old suburb.

Centre every search on the business's city (`--city`), or its base once known (`--centre`, from `data/base.json`): with
no centre, Maps uses this Chrome's location and can miss a listing elsewhere.

## Where a search lands

`place.js 'where'` says where each landed:

- **A place**: one listing matched. Note its name and ftid.
- **A feed**: several matched. Read it with `feed.js` (`read`, with a pattern for the name) and note every row that
  could be this business: the same or a similar name, phone or website.
- **None**: Google found nothing. A bare-digit phone search can stay blank for 10 seconds or more: read the tab's title
  before writing it off.

## Each listing found

Open each as a place page (`--place`) and read it with `place.js 'rival'`: one line with its name, categories,
address, rating, count, website, phone and ftid. Then decide its `relation` (`README.md`, "The profile step's files"):

- **duplicate**: this business again, at the same or no address. Most often an old listing made by someone else, a
  second one made when the first could not be reached, or one Google made from a directory.
- **old-address**: this business at an address it has left (the site, the person or the listing's own photos say so).
- **second-service**: a listing Google allows: a second real location with its own staff and signage, or a separate
  department of a larger place. Name what makes it real in `note`.
- **practitioner**: a practitioner's own listing at a clinic. Google allows one for a public-facing practitioner,
  where it doesn't take the practice's place in a search: note whether it does.
- **shares-address**, **shares-phone**, **shares-website**: another business that shares one of these. Note its name
  and category: a rival in the same category at the same address is likely to hide one of the two.
- **main**: the listing the business means as its profile, the one with the most reviews and the site's link where
  in doubt. Exactly one.

Write what you could not settle in `note`, in plain words (`"same phone, different name; may be the previous
owner"`): the judgement step decides. Never decide a listing is a duplicate on its name alone.

## Stop

Stop the hunt when each search has landed and each listing found has its relation. Twelve searches is plenty for one
business; say in `notes` what you did not search.
