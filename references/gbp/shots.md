# The profile's pictures

For the profile and rivals steps: the pictures the report puts beside each issue, taken while each page is already
open, as any customer sees it.

## Whose view

Only a customer's. Where `viewer` is `manager`, take none, and write `data/shots.json` as `{ "viewer": "manager",
"shots": [] }`. Where `viewer` is `unknown`, take them, and say so in `profile.json` `notes`.

## How

1. Aim by the snippet, not a screenshot: `place.js 'boxes'` on a place page, `feed.js 'boxes'` on a results list
   (`README.md`). Each line is a part's `zoom` region, `[x0, y0, x1, y1]`; `rows` is `maps-panel`'s rows. They are in
   the window's pixels, the zoom's too unless a screenshot reported a frame of another width than the `viewport`
   line: then give that width as the third argument (`'boxes', '', 1280`). A part "not found" or "off screen":
   scroll, then run it again, or aim that one by a screenshot. "Cut at the window's edge": take it as it is.
2. Move the pointer off the part (`computer` `hover` on the map, right of the panel, then a 1 s wait): a pointer or
   tooltip shows in the picture.
3. `computer` `zoom` with that `region`, `save_to_disk: true` and `scale` 0.7 (0.5 for a large photographic part, such
   as Street View; 1 for a few rows of text). It answers with the saved PNG's path.
4. Copy it at once, as it is in a folder that is cleared: `cp "<path>" <dir>/shots/<name>.png`.
5. Look at it: the part, whole, with nothing over it. Wrong: take it again, aimed by a screenshot.

Screenshots are for judging what a picture shows (the photo thumbnails: outside, inside, work, team, AI; Street View's
sign) and for aiming a part with no box below.

## What to take

Each where its page is open anyway; skip what the profile lacks. The names are fixed: the report knows which checks
each shows.

| Name | When | The part | Box |
|---|---|---|---|
| `maps-panel` | Step 1 | The whole left panel: cover photo, name, rating, category and the rows down to the phone. The report's hero | `maps-panel` |
| `maps-details` | Step 1 | The rows only: address, hours, links, phone | `maps-details` |
| `hours` | Step 1 | The hours row opened (a click on `rows`' `hours` middle shows every day), the list alone; back after | `hours-list` |
| `services` | Step 1 | The services list, where the place page shows one | none |
| `listing-1` ... | Step 2 | Each duplicate or old-address listing's own panel, name to phone | `maps-panel`, on its page |
| `description` | Step 3 | The panel's description, where it shows | none |
| `street-view` | Step 4 | Street View at the address, with its place and date label | none |
| `photos` | Step 4 | The photos list: its tabs and the first rows of photos | none |
| `reviews` | Step 5 | The rating, its stars by count, and the first reviews | `reviews`, from `'boxes', 'reviews'` |
| `complaint-1` ... | Step 5 | Each unanswered complaint from the past year, up to 3, the review whole with no reply under it | `review`, from `'boxes', '<reviewer>'` |
| `results-<service>` | The rivals step, each search | The results list from the first unpaid row, 3 or 4 rows; `<service>` in lower case with hyphens | `results`, from `feed.js` |

## Write

`data/shots.json`: `{ "taken_at": "<YYYY-MM-DD>", "viewer": "customer", "shots": [{ "name", "file":
"shots/<name>.png", "where" (the caption: "Google Maps", "Google Maps, Street View", "Google Search", "Google Maps,
\"<service>\" near <suburb>", the suburb of `data/base.json`'s `address`; with none, "near your service area"), "url",
"shows" (what it shows, a line), "note" }] }`.

For `maps-panel`, also `"region"`, the `zoom` region, and `"rows"`, each row's box in the same screen pixels, as
`[x0, y0, x1, y1]`, both as `boxes` gave them: `photo` (the cover photo), `name`, `rating`, `category`, `address`,
`hours`, `website`, `phone`.
Leave out a row the panel doesn't show. The report outlines the row each issue sits on.

`note`, rarely: what the caption needs about the business or the page. Never the run's own failures, gaps or timing,
nor that the business's site links to or embeds the listing shown: the report refuses both. A part that wouldn't
take: leave it out, and say why in `profile.json` `notes`.
