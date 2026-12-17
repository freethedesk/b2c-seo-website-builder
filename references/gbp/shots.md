# The profile's pictures

For the profile step: the pictures the report puts beside each issue, taken while each page is already open, as any
customer sees it. Read on 16 Dec 2026, from Claude in Chrome's own tools.

## Whose view

Only a customer's. Where `viewer` is `manager` (the owner's view: "You manage this Business Profile", "Edit
profile"), take none, and write `data/shots.json` as `{ "viewer": "manager", "shots": [] }`: the report shows none.
Where `viewer` is `unknown`, take them, and say so in `profile.json` `notes`.

## How

1. Move the pointer off the part first: `computer` `hover` on the map or a blank area, then a 1 s wait. A pointer or
   a tooltip ("Menu") left over the part shows in the picture.
2. `computer` `zoom` with `region` `[x0, y0, x1, y1]` (the viewport's pixels, as a screenshot gives them),
   `save_to_disk: true` and `scale` 0.7 (0.5 for a large photographic part, such as Street View; 1 for a small one,
   such as a few rows of text). It saves the part alone as a PNG, at the size the scale gives, and answers with
   the file's path.
3. Copy that file into the audit's folder at once: `cp "<path>" <dir>/shots/<name>.png` (make `shots/` first). The
   saved file is in a temporary folder that is cleared.
4. Look at what came back: it shows the part, whole, with nothing over it.

Never click Edit, Suggest an edit, Claim, Write a review or anything that changes the profile. Opening a tab,
the photos, the hours list or Street View, and closing them, is reading.

## What to take

Each where its page is open anyway; skip what the profile lacks. The names are fixed: the report knows which
checks each shows.

| Name | When | The part |
|---|---|---|
| `maps-panel` | Step 1 | The whole left panel: cover photo, name, rating, category and the rows down to the phone. The report's hero, its rows marked |
| `maps-details` | Step 1 | The rows only: address, hours, links, phone |
| `hours` | Step 1 | The hours row opened (a click on it shows every day), the list alone; back after |
| `description` | Step 3 | The panel's description, where it shows |
| `street-view` | Step 4 | Street View at the address, with its place and date label |
| `photos` | Step 4 | The photos list: its tabs and the first rows of photos |
| `reviews` | Step 5 | The rating, its stars by count, and the first reviews |
| `complaint-1` ... | Step 5 | Each unanswered complaint from the past year, up to 3, the review whole with no reply under it |
| `results-<service>` | Step 6, each main service | The results list from the first unpaid row, 3 or 4 rows; `<service>` in lower case with hyphens |
| `listing-1` ... | Step 2 | Each duplicate or old-address listing's own panel, name to phone |
| `services` | Step 1 | The services list, where the place page shows one |

## Write

`data/shots.json`: `{ "taken_at": "<YYYY-MM-DD>", "viewer": "customer", "shots": [{ "name", "file":
"shots/<name>.png", "where" (as the report captions it: "Google Maps", "Google Maps, Street View", "Google Search",
"Google Maps, \"<service>\" near <suburb>", the suburb of `data/base.json`'s `address`; with none, "near your
service area"), "url", "shows" (what it shows, a line), "note" }] }`.

For `maps-panel`, also `"region"`, the `zoom` region, and `"rows"`, each row's box in the same screen pixels, as
`[x0, y0, x1, y1]`: `photo` (the cover photo), `name`, `rating`, `category`, `address`, `hours`, `website`, `phone`.
Leave out a row the panel doesn't show. The report outlines the row each issue sits on.

`note`, rarely: what the caption needs about the business or the page. Never the run's own failures, gaps or timing
(a picture taken later than the read, a list in another order): those go in `profile.json` `notes`, and the report
refuses a note that says them. Nor that the business's site links to or embeds the listing shown: the audit raises
the duplicate, not how it was found, and the report refuses that note too. A part that wouldn't take: leave it out, and say why in `profile.json` `notes`.
