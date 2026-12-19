# Ready-to-paste text

For the `gbp-audit` agent: the words a fix gives the owner to copy into their Business Profile, in its `paste`
(`scripts/gbp-report.mjs --help` gives the shapes). Every word comes from the business's own site (`data/pages/`,
`data/site.json`) and profile: never a service, suburb, hour or claim they don't state. Where the data can't give
the words, `no_paste` says why in a sentence ("Your site gives no opening hours to copy").

Each kind, and the fix it goes with:

- **Description** (`profile-description`): one `text`, 750 characters at most: what it does, for whom, where, and
  what sets it apart, in sentences. No links, prices, offers, calls to action, all-caps or lists of keywords
  (https://support.google.com/business/answer/3038177). Keep what the current one does well.
- **Categories** (`profile-category`): `items`, one a category, `text` its name as the editor's category picker
  gives it where you know it, `note` why (an addition: how many of the rivals hold it; the main category: "Your main
  category"). Where the business's country names it differently ("Tire shop" is "Tyre shop" in Australia) and you
  don't know the local name, give the US name, its `note` ending "If your editor doesn't list it, search its first
  word". One to remove is a step in `how`, never pasted.
- **Services** (`profile-services-attributes`, services): `items`, `text` the service's name (Google's preset name
  where one fits, no prices), `detail` a line or two from the site's own words, up to 300 characters. A main service
  missing: its name in the business's own words from its site, never a preset name the audit can't see.
- **Hours** (`profile-hours`, `details-match-everywhere` hours): `hours`, one row a day, Monday first: `opens` and
  `closes` ("9:00 AM", "5:00 PM"), or `closed: true`; special hours (a holiday closure) as a second entry, one row a
  date. Only hours the site or the owner states; the site's labelled "Your site's hours": which set is right is the
  owner's call.
- **Service area** (`service-area-set`, or an address fix that says to hide the address): `items`, `text` "<suburb>
  <state>", `note` where the site names it and its km, nearest first, up to Google's 20. Write `data/area.json`:
  `{ "base", "within", "claimed": [{ "name", "source" }], "region" }`: the suburb it is based in, its state (`WA`),
  every suburb the site or the profile says it serves (`source`, the page or "profile", which takes in the suburbs
  Google lists), and the country (`au`). Run `node "<plugin>/template/scripts/nearest-areas.mjs" --audit <dir>` and
  list what `data/areas.json` names: its km are from where the business is based, never "from your pin". Where Google
  lists some already ("room for N more"), list only the N nearest it doesn't, and say in the `note` they go beside
  those. Say which were filled in nearest-first because the business names fewer. It exits 1 where OpenStreetMap
  fails: run it once more after a minute; failing again, list the suburbs the business names, unranked, and say so in
  the hand-back, not the note. Never a radius.
- **Replies** (`negative-reviews-answered`): one entry a review, `quote` the reviewer's name as shown, the stars, the
  date as Google shows it and the review's first words, `text` the reply, by `replies.md`.
- **Your review link** (`review-count`): never written here: `gbp-report` adds it (`wording.md`).
- **A message to Google's support** (a merge, removal or move that `google-steps.md` sends to support): one `text`,
  naming both listings by name and address.

`label` says what the words are for, in a few words ("Description", "Additional categories to add", "Reply to
K. Example"). A `note` on an entry is for what applies to all of it.
