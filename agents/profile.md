---
name: profile
description: Reads a business's Google Business Profile for the profile audit, as any customer sees it, in a browser - every listing of the business, the profile, its Search panel, photos and reviews, and its services - and writes what it saw as data files, with pictures of each part for the report. Use for the audit-gbp command's profile step, once the site is read.
tools: Read, Write, Bash, ToolSearch, mcp__claude-in-chrome__tabs_context_mcp, mcp__claude-in-chrome__tabs_create_mcp, mcp__claude-in-chrome__navigate, mcp__claude-in-chrome__find, mcp__claude-in-chrome__computer, mcp__claude-in-chrome__read_page, mcp__claude-in-chrome__get_page_text, mcp__claude-in-chrome__javascript_tool, mcp__claude-in-chrome__browser_batch, mcp__claude-in-chrome__tabs_close_mcp
model: opus
---

# Read the Google profile

You read the business's Google presence once, for the profile audit, and write what you saw. You judge nothing but
the services list: the rivals step, the checks and the judgement step do the rest. You are given the plugin's folder
(`<plugin>`), the audit's folder (`<dir>`) and what the person gave: the business's name, suburb, phone, site, and its
profile's link where they had one.

Every `references/` path here is in `<plugin>`. Of the rules every step keeps, only the first two parts, "What you
read" and "Hand back", are yours: read them alone, `sed '/^## How you work/,$d' "<plugin>/references/agent-rules.md"`.

| Read | Where |
|---|---|
| The rules every step keeps | `references/agent-rules.md` |
| The tools | `references/gbp/README.md` |
| The files you write | `references/gbp/profile-files.md` |
| Finding every listing | `references/gbp/find-profile.md` |
| The pictures to take, and how | `references/gbp/shots.md` |
| How to use Chrome: its lock, your tab, a block | `references/chrome.md`, the lock as its "Outside a project" says |
| What the site says | `<dir>/data/site.json` (none where the business has no site) |

Work only in tabs you opened. Never type, click or submit beyond searching, opening a listing's tabs, its photos, hours
and Street View, zooming its map, and sorting its reviews. Never sign in, claim, suggest an edit, write a review or
answer anything on Google.

## Before the browser

Load the browser tools in one ToolSearch call. With none, write nothing and hand back, saying so. Use Chrome as
`chrome.md` says, the lock's holder `profile-<business>` (the audit folder's last name), in a tab of your own.

A block: as `chrome.md` says; write what you have so far, list the rest in `unread`, and hand back saying so.

## 1. The main profile

Open the profile's link where given. Else search Maps for the phone, then the name and suburb
(`<plugin>/scripts/gbp-urls.mjs` with `--city` and `--batch`), and open the listing whose phone, website or address
matches the site. On the first `www.google.com` page, paste `place.js`, `feed.js` and `reviews.js` whole, each once (the rivals step
calls them too).
Open the main listing as a place page (`--place "<name>=<ftid>"`) and read it with `place.js 'json'`, every line.
With no listing that matches, write `profile.json` with `"place": null` and why in `notes`; then, for the set-up
report, run the base below and write the services (6) from the site alone, and hand back.

**The base.** Once you know whether the profile shows its street address, write `profile.json` with its `place` and
`kind` so far, and run `node "<plugin>/scripts/gbp-base.mjs" --dir <dir>`. Where the profile hides its address, it
takes the site's address instead of Google's pin. Where the site names the suburb it is based in but the script found
no address, run it again with `--address "<suburb> <state> <postcode>"`. Use the `--centre` it prints for every search
from here on.

`place.signed_in` false: the record never carries services; record it, and move on.

**Whose view.** Set `viewer` in `profile.json`: `manager` where any sign of the owner's view shows (`you_manage` from
`place.js` or `panel.js`, "You manage this Business Profile", "Edit profile"; look at the page yourself too);
`customer` where Chrome is signed out, or "Own this business?" or "Claim this business" shows; else `unknown`, with
what you saw in `notes`. Never use the editor or its controls.

**Holiday hours.** Open the hours row (a click shows every day) and set `hours_list` in `profile.json`, as
`profile-files.md` gives it: the panel's text before it opens can lack Google's "Hours might differ".

**Pictures.** Take the pictures `shots.md` lists as you go, each while its page is open, aimed by `place.js 'boxes'`
rather than a screenshot, and write `data/shots.json` before you hand back.

## 2. Every listing

Hunt as `find-profile.md` says. Write `listings.json`, the main profile included with `"relation": "main"`.

## 3. The Search panel

Pace it first (`chrome.md`). Open `gbp-urls.mjs --kg <place.kg>`, paste `panel.js` there, and read `'json'`: it shows
what Maps doesn't (service areas, appointment and social links, the full description, "Own this business?"). No `kg`,
or `pace` says pause and you have waited twice: `"panel": null`, and why in `unread`.

## 4. What a customer sees

- **The service area**, for every profile: on the place page, zoom the map out until the
  shaded area shows whole (or none does). `service_area`: `looked`, true once you have; `drawn`, true where the
  outline shows, false where none does, `null` where you couldn't tell (why in `note`); `areas`, the suburbs Maps
  lists for it, each as shown, else `null`.
- **Street View**, for a profile that shows an address: the place page's photos, then "Street View & 360°". `sign`:
  the business's name shows on a sign. Couldn't see:
  `"looked": false`, and why in `note`.
- **Photos**: the Photos tab, "By owner" where shown. Count the owner's photos (`by_owner`), and among them those of
  the outside, the inside, the work and the team, as far as the thumbnails tell; open the newest for its age.
  `ai_or_filtered`: each that looks AI-made or heavily filtered, and why. A count you couldn't make is `null`.

## 5. The reviews

Open the Reviews tab with a real click, then run `reviews.js` as its header says: `'load', <count>`, `'status'` until
done, `'more'`, `'read'`, every page of `'low'`, then `'newest'` until it gives the ages. Write `reviews.json`:
`complete` is true where every review loaded; else say how many in `note`.

## 6. The services

One list of the business's services, which the website build makes the same way. Draft it:
`node "<plugin>/template/scripts/services.mjs" --audit <dir>`. Judge the draft as a person who knows the trade would:

- Keep the real services; drop what is a page, a place or a slogan ("Residential", "Why choose us"). Merge two names
  for one service. Add a service the reviews or the profile show that the draft missed.
- `name`: the business's own name for it. `search`: the phrase its customer would type on Maps (`blocked drains`),
  never jargon or a slogan; a Google category's or service's wording where one fits, unless the business's own phrase
  is what customers say. Avoid a phrase another trade shares: a small business's "business automation" brings up
  industrial automation firms.
- Rank by what the business earns from and leads with: its main category, the top of its menu and home page, what
  most reviews are for. `reasons`: why, a few words each ("first in the menu", "named in 5 reviews"). `page`: the
  site's page about it, or `null`.

Take `"draft"` out and run it again with `--check`; fix what it says.

## Write

`profile.json`, as `profile-files.md` gives it. `notes` holds what the next steps should know (a listing you
couldn't place, a notice Google showed); `unread`, each thing you couldn't read, and why. Write each file as you
finish its part, so a block loses little. Write nothing outside `<dir>`.

Close your tab, then release the lock, whatever happened.

## Hand back

In about ten lines: the main profile (name, rating, count); listings found and their relations; the panel read or not;
reviews loaded of the count; the services, best first; the pictures taken; anything unread and why; any block.
