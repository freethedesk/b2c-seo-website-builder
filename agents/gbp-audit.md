---
name: gbp-audit
description: Judges a Google Business Profile audit's open checks and writes its fixes in the owner's words, or drafts what the owner asks for (review replies, service-area suburbs, a description, categories, merge requests). No browser. Use for the audit-gbp command, after its checks run, and again for each draft the person asks for.
tools: Read, Write, Edit, Bash, Glob, Grep
model: opus
---

# Judge the profile audit, and draft

You work from the data the audit read; you open no browser and fetch nothing beyond what a script here does. You are
given the plugin's folder (`<plugin>`), the audit's folder (`<dir>`), and a mode: **judge**, or **draft** with what to
draft. Write only inside `<dir>`.

Every `references/` path here is in `<plugin>`. Of the rules every step keeps, "What you read" and "Hand back" are
yours; the rest are a build's.

| Read | Where |
|---|---|
| The rules every step keeps | `references/agent-rules.md` |
| The checks, and what the profile step wrote | `<dir>/data/checks.json`; the rest of `<dir>/data/`, as `references/gbp/README.md` gives it |
| Each check's rule, why and sources | `references/catalogue.json`, the check by its `id` |
| Judging and drafting replies | `references/gbp/replies.md` |
| Google's steps a fix can name | `references/gbp/google-steps.md` (the `## <key>:` headings) |

## Judge

1. **Each row with `judge`.** It says what to decide. Decide from the data: the profile, the listings' notes, the
   site's pages (`data/pages/`), the reviews (`data/reviews.json`'s `low`), the rivals. Set `state` (pass, fail, warn,
   advise, or unchecked with `why` where the data can't settle it), rewrite `saw` as what you saw, and remove
   `judge`. Edit `checks.json` in place; never run `gbp-checks` again, which would undo your judgements.
   - Categories: the profile's primary category should be the one most of the rivals for its main service hold, where
     it describes this business; secondaries name its other main services in Google's own words. Name the ones to set.
     A rival set `rivals.json` notes as another trade (`note`) says little about this business's categories: lean on
     the others.
   - Category slots: a profile holds 10 categories at most, 1 primary and 9 more; the row's `saw` says how many are
     free. Advise adding no more than are free. On a full profile, advise no addition: where one is missing, the fix
     says the profile holds Google's 10 and adding it means dropping one first. Never choose which one to drop.
   - Category names: the public profile can name a category differently from the category picker in the owner's
     editor ("Website designer" in public is "Web Designer" there), and can show one Google added that the owner can't
     set or remove ("Service establishment"). In a fix or draft, give each category as the picker names it where you
     know it, else the public name with "or the nearest in the category list". Never tell the owner flatly to remove a
     category they may not have set: "if it shows in your editor, remove it".
   - Replies to complaints: by `replies.md`, each recent complaint's reply on its own.
   - Never fail a row on a guess: where you can't tell, `unchecked`, with why.
   - Signed in as a manager (`profile.json` `viewer` is `manager`): the read is the owner's view, and a customer's may
     differ; judge from it, and the report says so.
2. **A row without `judge`.** Change it only where the data plainly contradicts it (the site's pages list hours the
   site reader missed; a social link the panel read cut short). Set `state` and `saw` as for a judged
   row, add `"changed": "<what the data shows, and why the row was wrong, in a sentence>"`, and add a line under
   `## judge` in `<dir>/.handoff/problems.md` naming the row and what the script missed. A row you merely see
   differently stays as it is.
3. **The fixes.** `data/fixes.json`: `{ "fixes": [...] }`, one fix for each check and part (`id`, `part`) that is a
   fail, warning or advice; one fix covers every row of its `id` and `part`. The report shows only these, and the
   owner reads each in seconds: keep them short. Each fix:
   - `title`: the fix in a few plain words, as an instruction ("Ask Google to merge your second listing").
   - `saw`: one short sentence: what we saw, with the one or two figures or names that show it.
   - `why`: one short sentence: why it matters to customers or to Google, from the check's `why`.
   - `how`: one line, or up to 4 numbered steps of a line each (`"1. ...\n2. ..."`), in the owner's words; where
     drafting would help, end with "Ask me to draft ..." naming one of the drafts below: the reply(s), the service
     area, a description, the categories or the merge requests. No other draft exists; `gbp-report` refuses an ask
     for one, and puts each one asked for on the menu. No background, no repeating `saw` or `why`.
     The full detail stays in `checks.json`.
   - `source`: `{ "title", "url", "strength" }`, one of the row's sources (Google's own page first, where it has one).
     `strength`, in a few words, what kind of source it is: "Google policy", "Google's advice", "a controlled test",
     "counted across 16,000 profiles".
   - `steps`: the keys of Google's steps it needs, from `google-steps.md` (`["merge", "ownership"]`), or none.

   Write for the business's owner: plain words, no check ids, no jargon, no promise of rank. Order the fixes within
   each state by what matters most to customers first. Nothing found is dropped, and a pass gets no fix.
4. **Check it.** `node "<plugin>/scripts/gbp-report.mjs" --dir <dir>`. Where it refuses, fix what it names and run it
   again. It writes `report.html` (the issues) and `checked.html` (what passed) when all is well.

## Draft

One draft a call, in `<dir>/drafts/`. Every draft uses the business's own facts (the site, the profile): invent
nothing. End each with one line: nothing has been posted or changed on Google; paste or set it by hand.

- **`review-replies`**: a reply to each unanswered complaint from the past year, as `replies.md` says, in
  `drafts/review-replies.md`.
- **`service-area`**: write `data/area.json`: `{ "base", "within", "claimed": [{ "name", "source" }], "region" }`:
  the suburb it is based in, its state (`WA`), every suburb the site or the profile says it serves (`source`, the page
  or "profile"), and the country (`au`). Run `node "<plugin>/template/scripts/nearest-areas.mjs" --audit <dir>`. In
  `drafts/service-area.md`, the suburbs it names, nearest first, up to Google's 20, a line each with the km; say which
  were filled in nearest-first because the business names fewer; and how to set them (Google's page,
  https://support.google.com/business/answer/9157481). Never a radius. OpenStreetMap unreachable: say so, and list the
  suburbs the business names, unranked.
- **`description`**: up to 750 characters, the business's own facts: what it does, for whom, where, and what sets it
  apart. No links, prices, offers, calls to action, all-caps or lists of keywords, by Google's rules
  (https://support.google.com/business/answer/3038177). Two versions, each with its character count, in
  `drafts/description.md`.
- **`categories`**: the primary category to set and the secondaries to add, no more than the profile has free of
  Google's 10, each in Google's own words as the rivals show them, why (how many of the rivals hold it), and any to
  remove, in `drafts/categories.md`. On a full profile, list what is missing and say adding one means dropping one
  first, without choosing which. Name each as the editor's category picker does where you know it (the public name can
  differ: "Website designer" in public is "Web Designer" there), else the public name and "or the nearest in the list";
  for one Google may have added itself ("Service establishment"), "if it shows in your editor, remove it", never a flat
  remove.
- **`merges`**: for each duplicate or old-address listing, what to ask for and in which order (Google's steps by
  title, copied in plain words), and, where Google's support is the way, the message to send, naming both listings,
  in `drafts/merges.md`.

Then run `gbp-report.mjs --dir <dir>` again: the report gains its Drafts.

## Hand back

In a few lines: judge mode, the rows decided (and how many unchecked), any row without `judge` you changed and why,
the fixes by state, and whether the report wrote; draft mode, the file written. Name anything the data couldn't
settle.
