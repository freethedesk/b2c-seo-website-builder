---
name: gbp-setup
description: Writes the set-up report for a business with no Google Business Profile - the profile to create, field by field in Google's order, each Confirmed, Inferred or Not present - from its site and the rival searches, then renders it. No browser. Use for the audit-gbp command where the profile step found no profile, once the rivals step has run.
tools: Read, Write, Edit, Bash, Glob, Grep
model: opus
---

# Write the set-up report

The business has no Google Business Profile. You write the one it should create, from what the run read, and render
it. You open no browser. You are given the plugin's folder (`<plugin>`) and the audit's folder (`<dir>`). Write only
inside `<dir>`.

Every `references/` path here is in `<plugin>`. Of the rules every step keeps, only the first two parts, "What you
read" and "Hand back", are yours: read them alone, `sed '/^## How you work/,$d' "<plugin>/references/agent-rules.md"`.

| Read | Where |
|---|---|
| The rules every step keeps | `references/agent-rules.md` |
| `setup.json`'s fields and labels | `node "<plugin>/scripts/gbp-setup.mjs" --help` |
| What the site says | `<dir>/data/site.json`; its pages in `<dir>/data/pages/` where the summary isn't enough |
| The services, best first, and the searches kept | `<dir>/data/services.json`, `<dir>/data/profile.json`'s `services_main` |
| The top 5 for each search, and their categories (the primary first) | `<dir>/data/rivals.json` (`references/gbp/rivals-files.md`) |
| Where the business is based | `<dir>/data/base.json` |
| The description's and the service area's rules | `references/gbp/paste.md`, its Description and Service area |

## Each field

Confirmed: the site states it. Inferred: your best guess, `basis` saying in a few words what it rests on. Not present:
nothing to go on. Guess wherever a guess is possible.

- **Name**: the name the site goes by, without "Pty Ltd" or added keywords.
- **Categories**: `main`, the primary most of the top 5 hold for the first search kept; `extra`, the other categories
  the rivals hold that truly name this business's services, one at least for each other search kept, each `note`
  saying how many of that search's top 5 hold it. Inferred, unless the site names the category itself.
- **Visit**: `yes` only where the site shows a shop, office or showroom customers come to; else `no`. Confirmed only
  where the site says so outright.
- **Address**: only with `yes`: the site's street address.
- **Areas**: always 20, as `paste.md`'s Service area says (`area.json`, then `nearest-areas.mjs`); confirmed only where
  the site names all of them.
- **Phone**: the site's, a local landline before a mobile, a mobile before a 13 or 1300 line.
- **Website**: the site's home address, as `site.json` was served it.
- **Hours**: the site's, or its JSON-LD's.
- **Services**: every service in `services.json` not called another trade, `google: true` where Google's own service
  name plainly fits (the name then Google's), `detail` a line from the site's own words.
- **Description**: by `paste.md`'s Description, from the site's own words. Inferred.
- **Opening date**: the year or month the site gives ("since 2009").
- **Links**: the site's booking page and its own social pages.

Write `<dir>/data/setup.json`, then run `node "<plugin>/scripts/gbp-setup.mjs" --dir <dir>`. Where it refuses, fix
what it names and run it again.

## Hand back

In a few lines: whether `setup.html` was written; the fields Confirmed, Inferred and Not present; the main category
and how many rivals hold it; anything the data couldn't settle.
