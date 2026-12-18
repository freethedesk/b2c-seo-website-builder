# Finding every listing of the business

The profile step's hunt: every listing Google has of this business, and every listing that shares its address, phone
or website. Duplicates and old addresses split a business's reviews, and Google shows only one of them; a listing that
shares an address can hide this one from the map.

## What to search

`node "<plugin>/scripts/gbp-urls.mjs" --city <city> --phone ... --name ... --trade ... --address ... --batch <tabId>`
builds the searches; keep each `browser_batch` to 3 or 4 of them. Give it everything the site and the person gave:

1. **Every phone number**, the profile's and the site's (`data/site.json` `summary.phones`). Keep every form the
   script gives: only some forms find a listing, and which differs.
2. **Every name**: as the site gives it, as the profile gives it, and any old or trading name.
3. **The trade at the address** (`--trade` with `--address`), for a business with a street address: such as a
   practitioner's own listing at a clinic, or another business in a shared office.
4. **Each place id** the site's map embeds (`summary.placeIds`): open each as a place page (`--place
   "<name>=<ftid>"`). A map embed that points at another listing is a common duplicate. Leave out of `note` that the
   site links to it: the audit raises the duplicate, not the link.
5. **Old addresses** the site, the person, or the reviews and the owner's replies mention ("since we moved from
   Fremantle"), searched as the business's name with that old suburb.

Centre every search on the business's city (`--city`), or its base once known (`--centre`): with no centre, Maps uses
this Chrome's location and can miss a listing elsewhere.

## Where a search lands

`place.js 'where'` says where each landed:

- **A place**: one listing matched. Note its name and ftid.
- **A feed**: read it with `feed.js` (`read`, with a pattern for the name) and note every row that could be this
  business: the same or a similar name, phone or website.
- **None**: a bare-digit phone search can stay blank for 10 seconds or more: read the tab's title before writing it
  off.

## Each listing found

Open each as a place page and read it with `place.js 'rival'`. Then decide its `relation`:

- **duplicate**: this business again, at the same or no address.
- **old-address**: this business at an address it has left.
- **second-service**: a listing Google allows: a second real location with its own staff and signage, or a separate
  department of a larger place. Name what makes it real in `note`.
- **practitioner**: a practitioner's own listing at a clinic. Note whether it takes the practice's place in a search.
- **shares-address**, **shares-phone**, **shares-website**: another business that shares one of these. Note its name
  and category.
- **other**: none of these.
- **main**: the listing the business means as its profile; in doubt, the one with the most reviews and the site's
  link. Exactly one.

Write what you could not settle in `note`, in plain words (`"same phone, different name; may be the previous
owner"`). Never call a listing a duplicate on its name alone.

## Stop

Stop when each search has landed and each listing found has its relation. Twelve searches is plenty; say in `notes`
what you did not search.
