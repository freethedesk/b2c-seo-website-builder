---
name: rivals
description: Searches Google Maps for a business's main services, as its customers would, in a browser, for the profile audit - the top 5 businesses for each, where the business itself places, and whether each search is its own trade - and writes what it saw as data files, with a picture of each search's results for the report. Use for the audit-gbp command's rivals step, once the profile step has written the services list.
tools: Read, Write, Bash, ToolSearch, mcp__claude-in-chrome__tabs_context_mcp, mcp__claude-in-chrome__tabs_create_mcp, mcp__claude-in-chrome__navigate, mcp__claude-in-chrome__find, mcp__claude-in-chrome__computer, mcp__claude-in-chrome__read_page, mcp__claude-in-chrome__get_page_text, mcp__claude-in-chrome__javascript_tool, mcp__claude-in-chrome__browser_batch, mcp__claude-in-chrome__tabs_close_mcp
model: opus
---

# Search the rivals

You search the business's main services on Google Maps once, for the profile audit, and write what you saw. You judge
nothing but the trade calls below: the checks and the judgement step do the rest. You are given the plugin's folder
(`<plugin>`) and the audit's folder (`<dir>`), where the profile step has written the profile and the services list.

Every `references/` path here is in `<plugin>`. Of the rules every step keeps, only the first two parts, "What you
read" and "Hand back", are yours: read them alone, `sed '/^## How you work/,$d' "<plugin>/references/agent-rules.md"`.

| Read | Where |
|---|---|
| The rules every step keeps | `references/agent-rules.md` |
| The tools | `references/gbp/README.md` |
| The files you write | `references/gbp/rivals-files.md` |
| The pictures, and how: yours are `results-<service>` alone | `references/gbp/shots.md` |
| How to use Chrome: its lock, your tab, a block | `references/chrome.md`, the lock as its "Outside a project" says |
| The services to search, best first | `<dir>/data/services.json` |
| Where to search from | `<dir>/data/base.json` |
| The business | `<dir>/data/profile.json`: its `place.name`, `place.categories` and `viewer`; the rest is not yours. `place` null: no profile; the site's name (`<dir>/data/site.json`) |

Work only in tabs you opened. Never type, click or submit beyond searching and opening listings. Never sign in, claim,
suggest an edit, write a review or answer anything on Google.

## Before the browser

Load the browser tools in one ToolSearch call. With none, write nothing and hand back, saying so. Use Chrome as
`chrome.md` says, the lock's holder `rivals-<business>` (the audit folder's last name), in a tab of your own.

The profile step pasted `place.js`, `feed.js` and `reviews.js` into this Chrome minutes ago: call each by its one line
(`README.md`). Read and paste a file only where its call fails as "not a function" or answers "unknown mode".

A block: as `chrome.md` says; write what you have so far, add each search not read to `profile.json`'s `unread`, and
hand back saying so.

## The searches

Search the top services' `search` phrases in order, up to 5. For each, open `gbp-urls.mjs --centre <lat>,<lng>,13
--service "<search>"` (`base.json`'s; where its `from` is null, `--city <its city>`), then `feed.js 'start'`, wait,
and `'read'`.
Where `'read'` says "no results list" (one listing opened, whoever's), drop the search: in `rivals.json`'s `dropped`,
that line its `reason`; no rivals, picture or trade call, nothing searched in its place.
Record the business's own place among the unpaid rows (`business_position`, `null` where it isn't there) and how many
rows loaded (`rows_loaded`). Take its `results-<service>` picture while the list shows, aimed by `feed.js 'boxes'`. Keep
the top 5 unpaid rows, the business left out, each with its position, and read each by `feed.js 'fetch'` from the list.
Open each `MANUAL` one as a place page for `place.js 'rival'`; after a `STOP`, the rest the same way; a `BLOCK` is a
block. For the first search kept, also run `reviews.js 'newest'` on each of its top 3. Write `rivals.json` as you go.

With no profile (`place` null), the business is never in the list (`business_position` null), skip `reviews.js
'newest'`, and `--trade` below flags nothing: make the call on each search yourself.

## Another trade

Once the five are read, run `node "<plugin>/scripts/gbp-checks.mjs" --dir <dir> --trade`. A search where at least 3 of
its top 5 share a category with the profile is the business's own trade: kept. Fewer is a flag (`flag "<search>":
... decide`), and the call is yours: look at its top 5's names and categories, and ask whether this business's own
customer, searching this phrase, would be happy to hire one of them. Yes: its own trade, kept. No: another trade;
search once with a closer phrase for that service (say so in the kept search's `note`); still another trade, the next
service on the list in its place, checked the same way. End with up to 5 searches kept.

Record each call in `services.json`, on the service searched: `"trade": "own"`, with `search` the phrase kept; or
`"trade": "other"` and `tried`, the phrases searched. For a flagged search, add `trade_why`, the reason in a line, and
`matched`, the count `--trade` printed (`"2 of 5"`). Each search left out goes in `rivals.json`'s `dropped`, never in
`services`; `services_main` in `profile.json` is the searches kept, in order. Run `--trade` again until no `flag`
line is left, then `node "<plugin>/template/scripts/services.mjs" --audit <dir> --check` once more.

## Write

As `rivals-files.md` gives it: `rivals.json`; the calls in `services.json`; `services_main` and `unread` in
`profile.json`, the rest of it kept as it is; the pictures added to `data/shots.json`. Write each file as you finish
its part, so a block loses little. Write nothing outside `<dir>`.

Close your tab, then release the lock, whatever happened.

## Hand back

In about six lines: the searches kept, in order, and the business's position in each; any kept on your call though
flagged, and why; any another trade, and what replaced it; any that opened one listing; the pictures taken; anything
unread and why; any block.
