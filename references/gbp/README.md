# The profile audit's tools

What `commands/audit-gbp.md` and its two agents use. Everything runs from the plugin's own folder (`<plugin>`):
nothing is copied into the audit's folder, and nothing needs `npm install`.

## In Chrome

Snippets for the browser's JavaScript tool. Paste a file whole, once a step (comments and line breaks kept); it stores
itself in the page's `localStorage`, and every later call is the one line its header gives. Each returns lines of
text with `? = & @ %` written `<63> <61> <38> <64> <37>`: put them back when writing the data files. A line over 900
characters comes in pieces: each piece after the first starts with `+> `, to be joined to the line before with
nothing between, the `+> ` taken off.

| Snippet | Reads |
|---|---|
| `place.js` | A Maps place page's own record: name, categories, address, phone, links, rating, count, pin, the Place ID, hours, attributes, services, the claim link, a manager's view and Google's notices (`json`); one line for a rival (`rival`); where a search landed (`where`). "No place record yet": wait 3 s and run it again |
| `feed.js` | A Maps results list: scrolls it (`start`), then its rows in order, sponsored rows apart (`read`) |
| `panel.js` | The Search panel (`google.com/search?kgmid=<kg>&hl=en`): its rows, and the labelled ones from its text (`fields`), service areas, links, appointment links, social profiles, description, "Own this business?", a manager's view |
| `reviews.js` | The Reviews tab: loads them (`load`), opens each "More" (`more`), the figures (`read`), each review of 3 stars or fewer (`low`), the newest 10's ages (`newest`, run again until it gives them) |

## Scripts

Each answers `--help`. `<dir>` is the audit's folder, `gbp-audit/<business>/`.

| Script | Does |
|---|---|
| `node "<plugin>/scripts/site-nap.mjs" --dir <dir> <address>` | Reads the business's own site (8 pages at most): its phones, addresses, names, hours (its JSON-LD's apart, `hours_ld`), areas, socials, map place ids, how it asks for reviews. Writes `data/site.json` |
| `node "<plugin>/scripts/gbp-base.mjs" --dir <dir>` | Where the business is based (below). Writes `data/base.json` and prints the `--centre` to search from |
| `node "<plugin>/scripts/gbp-urls.mjs" ...` | The Maps searches for the listing hunt and the rivals, centred on the city or the base; `--batch <tabId>` as a `browser_batch` list |
| `node "<plugin>/template/scripts/chrome-lock.mjs" ...` | The one lock on Chrome (`references/chrome.md`) |
| `node "<plugin>/template/scripts/services.mjs" --audit <dir>` | Drafts `data/services.json` (below), best first with the reasons for each; `--check` checks the finished list |
| `node "<plugin>/scripts/gbp-checks.mjs" --dir <dir>` | The checks from the data files. Writes `data/checks.json`. `--trade` only prints each rival search kept, flagged (`flag "<search>": ... decide`) or left out |
| `node "<plugin>/template/scripts/nearest-areas.mjs" --audit <dir>` | Ranks the suburbs in `data/area.json` by distance from the base (`--at <lat,lng>` above it), 20 at most. Writes `data/areas.json`. OpenStreetMap failing: exit 1, nothing ranked |
| `node "<plugin>/scripts/gbp-report.mjs" --dir <dir>` | Writes `report.html` (the issues only) and prints the chat's menu; `--show fixes`, `paste`, `steps` or `checked` prints a part. It puts the business's own review link on the reviews card. Its stylesheet and fonts are in `report/` (the fonts under the SIL Open Font License, `report/OFL.txt`) |

## The audit's folder

```
gbp-audit/<business>/
  report.html         the report, for the business's owner: the issues only, most urgent first; one file
  data/               site.json, profile.json, listings.json, rivals.json, reviews.json, photos.json, shots.json,
                      base.json, services.json, checks.json, fixes.json; area.json and areas.json for a service area
  data/pages/         the site's pages as read
  shots/              the pictures the profile step took (shots.md)
  .handoff/           problems.md: the problems each step met with its instructions or tools
```

## The profile step's files

All in `data/`. A field not seen is `null`, never guessed; a file not written leaves its checks unchecked.

- `profile.json`: `{ "read_at", "url", "place": <place.js json, every field>, "panel": <panel.js json> or null,
  "street_view": { "looked", "sign", "home", "note" }, "service_area": { "looked", "drawn", "areas", "note" },
  "viewer": "manager" | "customer" | "unknown", "kind": "storefront" | "service-area" | "hybrid", "clinic": true |
  false, "appointment_only": true | false, "services_main": [the searches kept, five at most, in order],
  "notes": [...], "unread": [{ "what", "why" }] }`.
  `place.place_id`: the Place ID (`ChIJ...`) the review link is built from
  (`https://search.google.com/local/writereview?placeid=<Place ID>`), or `null`; not the `ftid` (`0x...:0x...`).
  `kind`: service-area where the profile shows no address, hybrid where it shows one and a service area. `clinic`: a
  registered health practitioner's practice (GP, dentist, physio, psychologist and the like).
- `base.json`: `{ "lat", "lng", "from": "site" | "pin" | null, "address", "page", "why", "km_from_pin", "credit" }`,
  the centre of the rival searches and the point the service-area suburbs are ranked from. A profile that shows its
  address: its pin. One that hides it: the address on its site (`"from": "site"`, `page` where), since Google's pin
  is then the middle of the service area; with none on the site, or none found within 100 km of the pin, the pin.
  `from` null: no pin and no site address; centre the searches on the city.
- `services.json`: the business's services, best first, the same file the website build makes:
  `{ "made_by": "profile", "made_at", "services": [{ "name", "search", "reasons", "page", "trade"?, "trade_why"?,
  "matched"?, "tried"? }], "notes" }`. `name` is the business's own name for it, `search` the phrase its customer
  would type on Maps, `reasons` why it ranks where it does, `page` the site's page about it or `null`. Up to 5 are
  searched for rivals. `trade` is the profile step's call on a search: `own`, or `other` where every phrase tried
  (`tried`) was another trade. For a flagged search (fewer than 3 of its top 5 share a category with the profile),
  `trade_why` is the reason in a line and `matched` the count (`"2 of 5"`). The scripts never decide again; with no
  call recorded, a flagged search is left out by the count.
- `listings.json`: `{ "searches": [{ "query", "url", "landed" }], "listings": [{ "name", "ftid", "url", "phone",
  "website", "address", "rating", "count", "categories", "relation", "note" }] }`. `relation`: `main`, `duplicate`,
  `second-service`, `practitioner`, `old-address`, `shares-address`, `shares-phone`, `shares-website`, `other`
  (`find-profile.md`).
- `rivals.json`: `{ "services": [{ "service", "query", "url", "rows_loaded", "business_position", "note", "rivals":
  [{ "name", "ftid", "rating", "count", "categories", "pin", "address", "position" }] }], "newest": [{ "name", "ftid",
  "newest", "in_90_days_of_10" }], "dropped": [{ "service", "query", "reason", "categories" }] }`. The top 5 unpaid
  rows for each search, the business left out; `business_position`, its own place among the unpaid rows, or `null`
  where it isn't in the `rows_loaded`; `newest`, the first search's top 3. `note`: where a phrase's results were
  another trade, what they were and the closer phrase searched instead. `dropped`: each search the profile step left
  out as another trade, never in `services`.
  `categories`, here as in `profile.json` and `listings.json`, are as Maps' own record holds them: the primary first.
  The checks and the scorecard leave out every search called another trade; `checks.json` lists them in `dropped`,
  and its `profile-category`/`secondaries` row's `judged` lists each search kept on the call though flagged:
  `[{ "service", "search", "matched", "why", "missing": [{ "category", "held" }] }]`, the categories its top rows
  hold that the profile lacks, most held first. Only the chat names a search left out.
- `reviews.json`: `{ "read": <reviews.js read>, "low": [<reviews.js low lines>], "complete": true | false, "note" }`.
- `shots.json`: the pictures, as `shots.md` gives it.
- `photos.json`: `{ "by_owner", "total", "owner_newest_days", "logo_only", "outside", "inside", "work", "team",
  "ai_or_filtered": [what and why], "note" }`: the owner's own photos, as far as they were looked at.

## Sources

Every check, its strength and its sources are in `references/catalogue.json` (`"audit": "gbp"`).
