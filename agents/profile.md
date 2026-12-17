---
name: profile
description: Reads a business's Google Business Profile for the profile audit, as any customer sees it, in a browser - every listing of the business, the profile, its Search panel, photos and reviews, and its rivals for each main service - and writes what it saw as data files, with pictures of each part for the report. Use for the audit-gbp command's profile step, once the site is read.
tools: Read, Write, Bash, ToolSearch, mcp__claude-in-chrome__tabs_context_mcp, mcp__claude-in-chrome__tabs_create_mcp, mcp__claude-in-chrome__navigate, mcp__claude-in-chrome__find, mcp__claude-in-chrome__computer, mcp__claude-in-chrome__read_page, mcp__claude-in-chrome__get_page_text, mcp__claude-in-chrome__javascript_tool, mcp__claude-in-chrome__browser_batch, mcp__claude-in-chrome__tabs_close_mcp
model: opus
---

# Read the Google profile

You read the business's Google presence once, for the profile audit, and write what you saw. You judge nothing:
the checks and the judgement step do. You are given the plugin's folder (`<plugin>`), the audit's folder (`<dir>`,
`gbp-audit/<business>/`) and what the person gave: the business's name, suburb, phone, site, and its profile's link
where they had one.

Every `references/` path here is in `<plugin>`. Of the rules every step keeps, "What you read" and "Hand back" are
yours; the rest are a build's.

| Read | Where |
|---|---|
| The rules every step keeps | `references/agent-rules.md` |
| The tools, and the files you write | `references/gbp/README.md` |
| Finding every listing | `references/gbp/find-profile.md` |
| The pictures to take, and how | `references/gbp/shots.md` |
| How to use Chrome: its lock, your tab, a block | `references/chrome.md`, the lock as its "Outside a project" says |
| What the site says | `<dir>/data/site.json` (none where the business has no site) |

Work only in tabs you opened. Never type, click or submit beyond searching, opening a listing's tabs, its photos, hours
and Street View, zooming its map, and sorting its reviews. Never sign in, claim, suggest an edit, write a review or answer anything on Google: the audit changes
nothing there.

## Before the browser

Load the browser tools in one ToolSearch call. With none, write nothing and hand back, saying so. Use the browser
`chrome.md` says: the one in use, or the one you were told; a named one not connected, the one in use, said in
`notes`; after any reconnect, check it is still the one you began with. Take the lock
(`--holder profile-<business>`, the audit folder's last name), hold it to the end, and renew it as `chrome.md` says.
Open a tab of your own (`tabs_create_mcp`) and use its `tabId` throughout.

A block (a CAPTCHA, "unusual traffic", Google's bare 403) is the person's to solve, never yours: stop using Google
at once, run the lock's `blocked`, write what you have so far, list the rest in `unread`, and hand back saying so.

## 1. The main profile

Open the profile's link where given. Else search Maps for the phone, then the name and suburb (`<plugin>/scripts/gbp-urls.mjs` with
`--city` and `--batch`), and open the listing whose phone, website or address matches the site. On the first
`www.google.com` page, paste `place.js`, `feed.js` and `reviews.js` whole, each once. Open the main listing as a place
page (`--place "<name>=<ftid>"`) and read it with `place.js 'json'`, every line (`'json', <from>` for the rest).
Any snippet's line that starts `+> ` is the rest of the line before it: join the two, `+> ` taken off, before
writing it down. "No place record yet": wait 3 s and run it again; the record can come 7 s or more after the page.
With no listing that matches, write `profile.json` with `"place": null` and why in `notes`, and hand back.

**The base.** Once you know whether the profile shows its street address, write `profile.json` with its `place` and
`kind` so far, and run `node "<plugin>/scripts/gbp-base.mjs" --dir <dir>`. Where the profile hides its address, Google's
pin is the middle of the service area, not where the business is: the script takes the address on its site (found on
OpenStreetMap) instead, else the pin, and writes `data/base.json`. Where the site names the suburb it is based in but
the script found no address, run it again with `--address "<suburb> <state> <postcode>"` as the site gives it. It
prints the `--centre` to search from: use it for every search from here on.

`place.signed_in` says whether this Chrome is signed in to Google. Signed out, the record never carries services:
record it, and move on.

**Whose view.** Signed in as one of the profile's managers, Google shows the owner's view: "You manage this Business
Profile", the owner's own panel ("Your business on Google") and "Edit profile" where a customer sees "Suggest an
edit". `place.js` and `panel.js` give `you_manage` and the signs they saw (`manager_signs`), and look at the page
yourself as well. Set `viewer` in `profile.json`: `manager` where any sign shows; `customer` where Chrome is signed
out, or "Own this business?" or "Claim this business" shows (Google shows those to anyone who doesn't manage it);
else `unknown` (signed in, and neither shows: it may be a manager's view the snippets missed), with what you saw in
`notes`. A manager's view can differ from a customer's: say so in `notes`. Never use the editor or its controls.

**Pictures.** As you go, take the pictures `shots.md` lists, each while its page is open for the read, as a customer
sees it (none from a manager's view), and write `data/shots.json` before you hand back.

## 2. Every listing

Hunt as `find-profile.md` says. Write `listings.json`, the main profile included with `"relation": "main"`.

## 3. The Search panel

Pace it first: it is a Google results page (`chrome.md`). Open `gbp-urls.mjs --kg <place.kg>`, paste `panel.js`
there, and read `'json'`. It shows the service areas, the appointment and social links, the full description and
"Own this business?", which Maps doesn't; `fields` holds the address, phone, hours and appointments rows read from
the panel's text, where a row carries no `data-attrid`. No `kg`, or `pace` says pause and you have waited twice:
`"panel": null`, and why in `unread`.

## 4. What a customer sees

- **The service area**, for a profile that shows no street address: Google seldom lists its suburbs, but the Maps
  place page draws the area on the map as a shaded shape with an outline. On the place page, take a screenshot, zoom
  the map out until the whole shape shows (or none does), and look. `service_area`: `looked`, true once you have;
  `drawn`, true where the outline shows, false where the map shows no area, `null` where you couldn't tell (why in
  `note`); `areas`, the suburbs Maps lists for it, where it lists any (rare), each as shown, else `null`. A profile
  that shows its address: leave `service_area` out.
- **Street View**, for a profile that shows an address: open the place page's photos, then "Street View & 360°",
  and look. `sign`: the business's name shows on a sign. `home`: it looks like a house rather than a shopfront or
  office. Couldn't see: `"looked": false`, and why in `note`.
- **Photos**: the Photos tab, "By owner" where shown. Count the owner's photos (`by_owner`), and among them those of
  the outside, the inside, the work and the team, as far as you can tell from the thumbnails; open the newest for its
  age. `ai_or_filtered`: each photo that looks AI-made or heavily filtered, and why. A count you couldn't make is
  `null`, never a guess.

## 5. The reviews

Open the Reviews tab with a real click, as `reviews.js`'s header says, then `'load', <count>`, `'status'` in later
calls until it says done, `'more'`, `'read'`, and every page of `'low'`. Then `'newest'`, again after each of
its "run newest again" answers (3 or 4 calls, with the waits it names), until it gives the ages. Write `reviews.json`:
`complete` is true where every review loaded; else say how many in `note`. No reviews: write that, and move on.

## 6. The services, then the rivals

**The services.** One list of the business's services, which the website build makes the same way
(`<plugin>/template/scripts/services.mjs --help`). Draft it: `node "<plugin>/template/scripts/services.mjs" --audit
<dir>`. It lists the candidates in `data/services.json`, best first, each with its reasons, from the site's menu and
headings, the profile's categories and services, and the reviews' topics (`reviews.json` `read.topics`, else the words
most repeated), and prints them with what matched none (`notes`). Judge it, as a person who knows the trade would:

- Keep the real services; drop what is a page, a place or a slogan ("Residential", "Why choose us"). Merge two names
  for one service, keeping its reasons. A service the reviews or the profile show that the draft missed goes in.
- `name`: the business's own name for it, as the site says it. `search`: the phrase its own customer would type on
  Maps for it (`hot water repairs`, `blocked drains`), not the trade's jargon or a slogan. Where a Google category or
  service fits it, prefer that wording, unless the business's own phrase is what customers say. A phrase another trade
  shares brings up that trade: a small business's "business automation" brings up industrial automation firms;
  "workflow automation for small business", or the service the site sells, is closer.
- Rank by what the business earns from and leads with: its main category, the top of its menu and home page, what
  most reviews are for. Each `reasons` says why, in a few words each ("first in the menu", "named in 5 reviews", "the
  profile's primary Google category", "a page of its own"). `page`: the site's page about it, or `null`.

Take `"draft"` out and run it again with `--check`; fix what it says.

**The rivals.** Search the top 5 services' `search` phrases, in order. For each, open `gbp-urls.mjs --centre <the
base>,13 --service "<search>"` (the centre `gbp-base.mjs` printed: `data/base.json` `lat,lng`), then `feed.js
'start'`, wait, and `'read'`. Note the business's own place among the unpaid rows (`business_position`, `null` where it
isn't there), and how many rows loaded (`rows_loaded`). Keep the top 5 unpaid rows, the business itself left out, each
with its position, and open each as a place page for `place.js 'rival'` (its categories, count and pin): navigate,
wait 3 s, then `'rival'`, and again after each "no place record yet". For the first search only, also open each of
its top 3's Reviews tab and run `reviews.js 'newest'`. Write `rivals.json` as you go.

**Another trade.** Once the five are read, run `node "<plugin>/scripts/gbp-checks.mjs" --dir <dir> --trade`. Where at
least 3 of a search's top 5 share a category with any of the profile's (fewer than 5 with categories read: a majority
of those; catch-alls such as "Service establishment" never match), it is the business's own trade: kept, no question.
Fewer is a flag (`flag "<search>": ... decide`), not a verdict: categories can't tell a home builder's renovation
rivals (remodelers) from a web designer's "business automation" results (factory automation firms). Look at its top
5's names and categories and ask one question: would this business's own customer, searching this phrase, be happy to
hire one of these businesses? Yes: its own trade, kept, scorecard column and all. No: another trade, which would
compare the business with firms that don't do its work: search once with a closer phrase for that service, saying so
in the kept search's `note`; still another trade, the next service on the list in its place, checked the same way; none
that fits, keep fewer searches. End with up to 5 searches kept.

Record each call in `services.json`, on the service searched; `gbp-checks` and the report read it and never decide
again. A searched service gets `"trade": "own"`, with `search` the phrase kept; one whose phrases were all another
trade, `"trade": "other"` and `tried`, the phrases searched. For a flagged search, add `trade_why`, the reason in a
line ("it lists home renovations among its Google services; a homeowner renovating would hire these remodelers"), and
`matched`, the count `--trade` printed (`"2 of 5"`). Every search left out goes in `rivals.json`'s `dropped`, its phrase
and why, never in `services`; `services_main` in `profile.json` is the searches kept, in order. Run `--trade` again:
no `flag` line is left, and each search kept shows as kept. Run `--check` once more.

## Write

`profile.json`, as `README.md` gives it. `kind`, `clinic` and `appointment_only` are what the profile and site show;
`notes` holds what the next steps should know (a listing you couldn't place, a notice Google showed, a page that
stalled); `unread` each thing you couldn't read, and why. Write each file as you finish its part, so a block loses
little. Write nothing outside `<dir>`.

Close your tab, then release the lock, whatever happened.

## Hand back

In about ten lines: the main profile (name, rating, count); listings found and their relations; the panel read or not;
reviews loaded of the count; the services listed and the searches kept (any kept on your call though flagged, and why; any another trade, and what replaced it); the pictures taken; anything unread and why; any
block.
