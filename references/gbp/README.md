# The profile audit's tools

What `commands/audit-gbp.md` and its two agents use. Everything runs from the plugin's own folder (`<plugin>`, the
path each step is given): nothing is copied into the audit's folder, and nothing needs `npm install`.

## In Chrome

Snippets for the browser's JavaScript tool. Paste a file whole, once a step (comments and line breaks kept); it stores
itself in the page's `localStorage`, and every later call is the one line its header gives. Each returns lines of
text with `? = & @ %` written `<63> <61> <38> <64> <37>`: write them into the data files as they come (the scripts put
them back) or put them back yourself. The browser tool cuts a line past about 1,000 characters, so a longer line
comes in pieces of 900: each piece after the first starts with `+> `, to be joined to the line before with nothing
between, the `+> ` taken off.

| Snippet | Reads |
|---|---|
| `place.js` | A Maps place page's own record: name, categories, address, phone, links, rating, count, pin, the Place ID, hours, attributes, services, the claim link, a manager's view and Google's notices (`json`); one line for a rival (`rival`); where a search landed (`where`). Straight after navigate the record can be late: "no place record yet" means wait 3 s and run it again |
| `feed.js` | A Maps results list: scrolls it (`start`), then its rows in order, sponsored rows apart (`read`) |
| `panel.js` | The Search panel (`google.com/search?kgmid=<kg>&hl=en`): its rows, and the labelled ones from its text (`fields`), service areas, links, appointment links, social profiles, description, "Own this business?", a manager's view |
| `reviews.js` | The Reviews tab: loads them (`load`), opens each "More" (`more`), the figures (`read`), each review of 3 stars or fewer (`low`), the newest 10's ages (`newest`, run again until it gives them) |

## Scripts

Each answers `--help`. `<dir>` is the audit's folder, `gbp-audit/<business>/`.

| Script | Does |
|---|---|
| `node "<plugin>/scripts/site-nap.mjs" --dir <dir> <address>` | Reads the business's own site (home, contact, about: 8 pages at most): its phones, addresses, names, hours (as shown, and its JSON-LD's apart, `hours_ld`), areas, socials, map place ids, how it asks for reviews. Writes `data/site.json` |
| `node "<plugin>/scripts/gbp-base.mjs" --dir <dir>` | Where the business is based: the profile's pin, except where the profile hides its address (Google's pin is then the middle of the service area), where the site's address is found on OpenStreetMap instead; with none on the site, the pin. Writes `data/base.json` and prints the `--centre` to search from |
| `node "<plugin>/scripts/gbp-urls.mjs" ...` | The Maps searches for the listing hunt and the rivals, centred on the city or the base; `--batch <tabId>` as a `browser_batch` list |
| `node "<plugin>/template/scripts/chrome-lock.mjs" ...` | The one lock on Chrome (`references/chrome.md`) |
| `node "<plugin>/template/scripts/services.mjs" --audit <dir>` | Drafts the business's services (`data/services.json`, below), best first with the reasons for each, from the site's menu and headings, the profile's categories and services, and the reviews' topics; `--check` checks the finished list. The website build makes the same file, the same way (`--help`) |
| `node "<plugin>/scripts/gbp-checks.mjs" --dir <dir>` | The checks from the data files. Writes `data/checks.json`. `--trade` only prints each rival search kept, and why; each flagged, where fewer than 3 of its top 5 share a category with the profile (`flag "<search>": ... decide`: the profile step decides); and each left out (`--help` gives the rule) |
| `node "<plugin>/template/scripts/nearest-areas.mjs" --audit <dir>` | Ranks the suburbs in `data/area.json` by distance from the base (`data/base.json`, else the profile's pin; `--at <lat,lng>` above both), 20 at most. Writes `data/areas.json`. OpenStreetMap failing (Overpass is asked once more after 5 s): exit 1, nothing ranked |
| `node "<plugin>/scripts/gbp-report.mjs" --dir <dir>` | Writes `report.html` (the issues only, each with its pictures and the text to paste) and prints the chat's menu; `--show fixes`, `paste`, `steps` or `checked` (what passed, what couldn't be checked) prints a part. The reviews card gets the business's own review link from the Place ID (below), ready to copy, in the report and in `--show paste`. Its stylesheet and fonts are in `report/` (the fonts under the SIL Open Font License, `report/OFL.txt`) |

## The audit's folder

```
gbp-audit/<business>/
  report.html         the report, for the business's owner: the issues only, most urgent first, each with
                      Google's page as a customer sees it and the text to paste; one file, pictures inlined
  data/               what each step read and decided: site.json, profile.json, listings.json, rivals.json,
                      reviews.json, photos.json, shots.json, base.json, services.json, checks.json, fixes.json; area.json and
                      areas.json for a service area
  data/pages/         the site's pages as read
  shots/              the pictures the profile step took (shots.md)
  .handoff/           problems.md: the problems each step met with its instructions or tools
```

## The profile step's files

All in `data/`. A field not seen is `null`, never guessed; a file not written leaves its checks unchecked.

- `profile.json`: `{ "read_at", "url", "place": <place.js json, every field>, "panel": <panel.js json> or null,
  "street_view": { "looked", "sign", "home", "note" }, "service_area": { "looked", "drawn", "areas", "note" },
  "viewer": "manager" | "customer" | "unknown", "kind":
  "storefront" | "service-area" | "hybrid", "clinic": true | false, "appointment_only": true | false,
  "services_main": [the searches kept, five at most, in order, as searched], "notes": [...], "unread": [{ "what", "why" }] }`.
  `place.place_id`: the Place ID (`ChIJ...`), which the review link is built from
  (`https://search.google.com/local/writereview?placeid=<Place ID>`, the box to write a review); `place.js` reads it
  from the record's [78], kept only in a Place ID's shape, else the one Place ID the record holds; `null` where it
  finds none, and then the report gives no link but says where in the Business Profile to copy it (Read reviews, then
  Get more reviews). It is not the `ftid` (`0x...:0x...`), which no review link takes.
  `viewer`: whose view the read was; `manager` where this Chrome is signed in as one of the profile's managers (the
  owner's view, which the report names). `service_area`, for a profile that shows no street address: `drawn`, true
  where the Maps place page draws the service area as a shaded outline on the map, false where it draws none, `null`
  where it couldn't be seen; `areas`, the suburbs Maps lists for it, where it lists any (rare; the Search panel's
  own list is `panel.service_areas`), else `null`. `kind`: service-area where the profile shows no address, hybrid
  where it shows one and a service area. `clinic`: a registered health practitioner's practice (GP, dentist, physio,
  chiropractor, psychologist and the like).
- `base.json`: `{ "lat", "lng", "from": "site" | "pin" | null, "address", "page", "why", "km_from_pin" }`, written by
  `gbp-base.mjs`: where the business is based, the centre of the rival searches and the point the service-area suburbs
  are ranked from. A profile that shows its address: its pin (`"from": "pin"`, `address` the profile's). One that
  hides it: the address on its site (`"from": "site"`, `address` as the site gives it, `page` where), since Google's
  pin is then the middle of the service area; no address on the site, or none found within 100 km of the pin, the pin
  (`address` null), and `why`. `from` null: no pin and no site address, the searches centred on the city.
- `services.json`: the business's services, best first, the same file the website build makes (in its project folder):
  `{ "made_by": "profile", "made_at", "services": [{ "name", "search", "reasons", "page", "trade"?, "trade_why"?,
  "matched"?, "tried"? }], "notes" }`. `name` is the business's own name for it, `search` the phrase its customer would type on Maps, `reasons`
  why it ranks where it does ("first in the menu", "named in 5 reviews", "the profile's primary Google category"),
  `page` the site's page about it or `null`. The top 5 are the rival searches; `trade` is the profile step's call on
  what the search found: `own`, or `other` where every phrase tried (`tried`) was another trade, so the next service
  was searched instead. For a search `--trade` flagged (fewer than 3 of its top 5 share a category with the profile),
  `trade_why` is the reason in a line, and `matched` the count (`"2 of 5"`). This call is the one trade decision:
  `gbp-checks` and `gbp-report` read it and never decide again; only where an older audit recorded none do they fall
  back to the count.
  `services.mjs --audit <dir>` drafts it (`"draft": true`) and the profile step judges it.
- `listings.json`: `{ "searches": [{ "query", "url", "landed" }], "listings": [{ "name", "ftid", "url", "phone",
  "website", "address", "rating", "count", "categories", "relation", "note" }] }`. `relation`: `main`, `duplicate`
  (the same business again), `second-service` (a real second listing Google allows, such as another location),
  `practitioner` (a practitioner's own listing at the practice), `old-address`, `shares-address`, `shares-phone`,
  `shares-website` (another business), `other`.
- `rivals.json`: `{ "services": [{ "service", "query", "url", "rows_loaded", "note", "rivals": [{ "name", "ftid",
  "rating", "count", "categories", "pin", "address", "position" }] }], "newest": [{ "name", "ftid", "newest",
  "in_90_days_of_10" }] }`, each service also with `business_position`, the business's own place among the unpaid
  rows, or `null` where it isn't in the `rows_loaded`. The top 5 unpaid rows for each of the top 5 services' searches
  (`services.json`), the business left out;
  `newest` for the first search's top 3. `note`: where a search's results were another trade, what they were and the
  closer term searched instead. `dropped`: `[{ "service", "query", "reason", "categories" }]`, each search the profile
  step called another trade, its term, why (`"its results were another trade"`) and the categories its rows held; it
  is never in `services`. `gbp-checks` and `gbp-report` leave out of `services` any search called `other` in
  `services.json` (or, with no call recorded, failing the count), so the checks and the scorecard compare only
  searches of the business's own trade, and the scorecard's heading counts only those; a search kept on the call
  though flagged is a column like any. The chat's summary names each search left out and why, the report never does.
  `checks.json` lists them in `dropped`; its `profile-category`/`secondaries` row's `judged` lists each search kept on
  the call though flagged: `[{ "service", "search", "matched", "why", "missing": [{ "category", "held" }] }]`,
  the categories its top rows hold that the profile lacks, most held first: evidence for the category advice.
  `categories`, for a rival as for the profile (`profile.json` `place.categories`) and a listing, are as Maps' own
  record holds them (`place.js`, path [13]): the primary first, then the rest, alphabetical but for a catch-all Google
  added. Seen so on every audit read to 17 Dec 2026: each profile's first was the one its Search panel shows under its
  name, and 42 of 45 rivals with 3 or more had the rest alphabetical (the other 3 only out of order by "Service
  establishment"). `gbp-checks` reads a row's first as its primary (`checks.json`'s `profile-category`/`primary` row,
  `main`).
- `reviews.json`: `{ "read": <reviews.js read>, "low": [<reviews.js low lines>], "complete": true | false, "note" }`.
- `shots.json`: the pictures, as `shots.md` gives it.
- `photos.json`: `{ "by_owner", "total", "owner_newest_days", "logo_only", "outside", "inside", "work", "team",
  "ai_or_filtered": [what and why], "note" }`. Counts of the owner's own photos, as far as they were looked at.

## Sources

The snippets and scripts are this plugin's ports of the research tools the checks were tested with. Every check, its
strength and its sources are in `references/catalogue.json` (`"audit": "gbp"`). Google's steps for merges, moves and
ownership: `google-steps.md`. Judging and drafting replies: `replies.md`. The text a fix gives to paste:
`paste.md`. What the reviews card, the duplicates fix and the service-area suggestion say, and their sources:
`wording.md`. The pictures: `shots.md`. Finding every listing: `find-profile.md`.
