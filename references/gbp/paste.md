# Ready-to-paste text

For the `gbp-audit` agent: the words a fix gives the owner to copy into their Business Profile, in its `paste`
(`scripts/gbp-report.mjs --help` gives the shapes). Every word comes from the business's own site (`data/pages/`,
`data/site.json`) and profile: never a service, suburb, hour or claim they don't state. Where the data can't give
the words, `no_paste` says why in a sentence ("Your site gives no opening hours to copy"), and the fix's steps say what
to decide.

Each kind, and the fix it goes with:

- **Description** (`profile-description`): one `text`, 750 characters at most. What it does, for whom, where, and
  what sets it apart, in sentences. No links, prices, offers, calls to action, all-caps or lists of keywords, by
  Google's rules (https://support.google.com/business/answer/3038177). Keep what the current one does well.
- **Categories** (`profile-category`, primary or secondaries): `items`, one a category, `text` its name as the
  editor's category picker gives it where you know it, `note` why (a secondary: how many of the rivals hold it; for a
  search kept on the profile step's call, how many of that search's top 5 hold it; the primary: as `wording.md`'s Main
  category gives it). The audit reads the US English names; where the business's country names it differently ("Tire
  shop" is "Tyre shop" in Australia) and you don't know the local name, give the US name, and in `note`: "If your
  editor doesn't list it, search its first word". No more than the profile has free of Google's 10; on a full
  profile, list what is missing and say in the entry's `note` that adding one means dropping one first, without
  choosing which. One to remove is a step in `how`, never pasted: "if it shows in your editor, remove it".
- **Services** (`profile-services-attributes`, services): `items`, one a service, `text` its name (Google's preset
  name where one fits), `detail` a description of a line or two, up to 300 characters, from the site's own words. No
  prices in the names.
- **Hours** (`profile-hours`, `details-match-everywhere` hours): `hours`, one row a day, Monday first, as the editor
  asks: `opens` and `closes` ("9:00 AM", "5:00 PM"), or `closed: true`; special hours (a holiday closure) as a second
  entry, one row a date. Only hours the site or the owner states: which set is right is the owner's call, so give the
  site's, labelled "Your site's hours".
- **Service area** (`service-area-set`, either part, or an address fix that says to hide the address): `items`, one
  a suburb, `text` "<suburb> <state>", `note` where the site names it and its km, nearest first, up to Google's 20.
  Write `data/area.json`: `{ "base", "within", "claimed": [{ "name", "source" }], "region" }`: the suburb it is based
  in, its state (`WA`), every suburb the site or the profile says it serves (`source`, the page or "profile"; the
  suburbs Google lists, from the row's `saw`, as "profile"), and the country (`au`); run
  `node "<plugin>/template/scripts/nearest-areas.mjs" --audit <dir>`, and list what `data/areas.json` names. It ranks
  from the business's base (`data/base.json`: the site's address where the profile hides its own), so a km is from
  where it is based, never "from your pin". Where
  Google lists some already (the `suburbs` part's `saw` says "room for N more"), list only the N nearest that Google
  doesn't list, and say in the `note` that they go beside the ones already set. Say in the entry's `note` which were
  filled in nearest-first because the business names fewer. It exits 1 where OpenStreetMap fails (it has already
  asked Overpass a second time): run it once more after a minute; failing again, list the suburbs the business names,
  unranked, and say in the hand-back that they couldn't be ranked, not in the note. Never a radius.
- **Replies** (`negative-reviews-answered`): one entry a review, `quote` the reviewer's name as shown, the stars, the
  date as Google shows it and the review's first words, `text` the reply, by `replies.md`.
- **Your review link** (`review-count`): never written here. `gbp-report` adds it to the reviews card, ready to copy,
  from the Place ID the profile step read, or, with none, says where in the Business Profile to copy it (`wording.md`).
- **A message to Google's support** (a merge, a removal or a move that `google-steps.md` sends to support): one
  `text`, naming both listings by name and address.

`label` says what the words are for, in a few words ("Description", "Additional categories to add", "Reply to
K. Example"). A `note` on an entry is for what applies to all of it (where to paste it, what was left out).
