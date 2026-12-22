# The profile step's files

What the profile step writes, for the checks and the judgement step. The rivals step adds its own
(`rivals-files.md`).

## The audit's folder

```
gbp-audit/<business>/
  report.html         the report, for the business's owner: the issues only, most urgent first; one file
  setup.html          instead, where there is no profile: the profile to create (scripts/gbp-setup.mjs)
  report-<date>.html  an earlier run's report, kept by the next run (setup-<date>.html likewise), its data cleared
  data/               site.json, profile.json, listings.json, rivals.json, reviews.json, photos.json, shots.json,
                      base.json, services.json, checks.json, fixes.json; area.json and areas.json for a service area;
                      setup.json where there is no profile
  data/pages/         the site's pages as read
  shots/              the pictures the profile and rivals steps took (shots.md)
  .handoff/           problems.md: the problems each step met with its instructions or tools
```

## The files

All in `data/`. A field not seen is `null`, never guessed; a file not written leaves its checks unchecked.

- `profile.json`: `{ "read_at", "url", "place": <place.js json, every field>, "panel": <panel.js json> or null,
  "street_view": { "looked", "sign", "note" }, "service_area": { "looked", "drawn", "areas", "note" },
  "hours_list": { "looked", "might_differ", "days" },
  "viewer": "manager" | "customer" | "unknown", "kind": "storefront" | "service-area" | "hybrid", "clinic": true |
  false, "appointment_only": true | false, "services_main": [the rivals step's],
  "notes": [...], "unread": [{ "what", "why" }] }`.
  `place.place_id`: the Place ID (`ChIJ...`) the review link is built from
  (`https://search.google.com/local/writereview?placeid=<Place ID>`), or `null`; not the `ftid` (`0x...:0x...`).
  `hours_list`: the hours row opened. `might_differ`: true where any day shows "Hours might differ" (or "may
  differ"), false where none does; `days`, each such day as shown ("Wednesday (Christmas Eve)"), else `[]`. Couldn't
  open it: `"looked": false`, the rest `null`.
  `kind`: service-area where the profile shows no address, hybrid where it shows one and a service area. `clinic`: a
  registered health practitioner's practice (GP, dentist, physio, psychologist and the like).
- `base.json`: `{ "lat", "lng", "from": "site" | "pin" | null, "address", "page", "why", "km_from_pin", "credit" }`,
  the centre of the rival searches and the point the service-area suburbs are ranked from. A profile that shows its
  address: its pin. One that hides it: the address on its site (`"from": "site"`, `page` where), since Google's pin
  is then the middle of the service area; with none on the site, or none found within 100 km of the pin, the pin.
  `from` null: no pin and no site address; centre the searches on the city.
- `services.json`: the business's services, best first, the same file the website build makes:
  `{ "made_by": "profile", "made_at", "services": [{ "name", "search", "reasons", "page" }], "notes" }`. `name` is
  the business's own name for it, `search` the phrase its customer would type on Maps, `reasons` why it ranks where it
  does, `page` the site's page about it or `null`. Up to 5 are searched for rivals, by the rivals step, which adds its
  call on each (`rivals-files.md`).
- `listings.json`: `{ "searches": [{ "query", "url", "landed" }], "listings": [{ "name", "ftid", "url", "phone",
  "website", "address", "rating", "count", "categories", "relation", "note" }] }`. `relation`: `main`, `duplicate`,
  `second-service`, `practitioner`, `old-address`, `shares-address`, `shares-phone`, `shares-website`, `other`
  (`find-profile.md`).
- `reviews.json`: `{ "read": <reviews.js read>, "low": [<reviews.js low lines>], "complete": true | false, "note" }`.
- `shots.json`: the pictures, as `shots.md` gives it.
- `photos.json`: `{ "by_owner", "total", "owner_newest_days", "logo_only", "outside", "inside", "work", "team",
  "ai_or_filtered": [what and why], "note" }`: the owner's own photos, as far as they were looked at.
