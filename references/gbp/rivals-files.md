# The rivals step's files

What the rivals step writes, in `data/`, for the checks and the judgement step. A field not seen is `null`, never
guessed; a file not written leaves its checks unchecked.

- `services.json`: the profile step's list (`profile-files.md`), with the rivals step's call on each service
  searched. `trade`: `own`, or `other` where every phrase tried (`tried`) was another trade. For a flagged search
  (fewer than 3 of its top 5 share a category with the profile), `trade_why` is the reason in a line and `matched`
  the count (`"2 of 5"`). The scripts never decide again; with no call recorded, a flagged search is left out by the
  count.
- `rivals.json`: `{ "services": [{ "service", "query", "url", "rows_loaded", "business_position", "note", "rivals":
  [{ "name", "ftid", "rating", "count", "categories", "pin", "address", "position" }] }], "newest": [{ "name", "ftid",
  "newest", "in_90_days_of_10" }], "dropped": [{ "service", "query", "reason", "categories" }] }`. The top 5 unpaid
  rows for each search, the business left out; `business_position`, its own place among the unpaid rows, or `null`
  where it isn't in the `rows_loaded`; `newest`, the first kept search's top 3. `note`: where a phrase's results were
  another trade, what they were and the closer phrase searched instead. `dropped`: each search the rivals step left
  out, never in `services`: another trade, or one where Maps opened one listing in place of a list (its `reason`
  `feed.js`'s "no results list" line).
  `categories`, here as in `profile.json` and `listings.json`, are as Maps' own record holds them: the primary first.
  The checks and the scorecard leave out every search called another trade or in `dropped`; `checks.json` lists them
  in `dropped`, and its `profile-category`/`secondaries` row's `judged` lists each search kept on the call though
  flagged: `[{ "service", "search", "matched", "why", "missing": [{ "category", "held" }] }]`, the categories its top
  rows hold that the profile lacks, most held first. Only the run notes (`.handoff/notes.md`) name a search left out.
- `profile.json`: `services_main`, the searches kept, five at most, in order; each search not read in `unread`
  (`{ "what", "why" }`). The rest is the profile step's.
- `shots.json`: each search's `results-<service>` picture added to `shots`, as `shots.md` gives it.
