---
description: "Audits a business's Google Business Profile as any customer sees it: finds every listing of it, checks the profile, its reviews and its rivals for each main service against Google's rules and published studies, and writes a report for the owner with each fix, why and how. Changes nothing on Google. Start here for \"check my Google profile\", \"audit my Google Business Profile\" or \"why don't I show on Google Maps\""
argument-hint: "[website address, Google Maps link, or business name and suburb]"
---

# Audit a Google Business Profile

You run one audit of one business's Google Business Profile, from wherever the person is: no project, no install.
Its scripts run from this plugin's own folder, `${CLAUDE_PLUGIN_ROOT}` (written `<plugin>` in the files the steps
read). Nothing on Google is changed, claimed, posted or answered: every fix is the owner's to make by hand.

The business: `$ARGUMENTS`.

## Settings

- Model and effort per step (`step_models`, `step_efforts`): "${user_config.step_models}" and
  "${user_config.step_efforts}" (default blank). This audit's steps: `profile` and `gbp-audit`.

## Throughout

- Read `${CLAUDE_PLUGIN_ROOT}/references/run.md` first, and keep its rules on settings, on what is data, and for each
  agent. The audit has no project: skip its run log (`npm run -s log`) and its workflows. Each agent's folder is the
  audit's folder, and its problems go in the audit folder's `.handoff/problems.md`.
- Give each agent `<plugin>` (`${CLAUDE_PLUGIN_ROOT}`, as a full path) and the audit's folder, as a full path.
- Ask the person only where a step says to.

## Steps

1. **The business.** From `$ARGUMENTS` and, where it is missing, one question: the business's name and suburb, and
   its website (or that it has none). A Google Maps link to the profile helps; a phone number helps. Then say, once,
   before anything runs: the audit reads public Google pages in this computer's Chrome (Claude in Chrome), at Google's
   own pace, so it takes a while; it changes nothing on Google; a CAPTCHA, if Google shows one, is theirs to solve,
   and the audit stops there. With no Chrome connected, say the audit needs it, and stop.
2. **Its folder.** `gbp-audit/<business>/` in the person's current folder, `<business>` the site's domain with dots as
   hyphens (`harbourline-example`), else the name in lower case with hyphens. Make `data/` and `shots/` in it.
   Where the folder already holds `report.html`, ask: read the profile again (a new audit, the old data replaced), or
   show the report it has (go to step 8)?
3. **The site.** `node "${CLAUDE_PLUGIN_ROOT}/scripts/site-nap.mjs" --dir gbp-audit/<business> <address>`. It reads
   up to 8 of the site's own pages. No website: skip it; the checks against the site come out unchecked. It fails
   (the site doesn't load): say so, and go on without it.
4. **The profile.** Start the `b2c-seo-website-builder:profile` agent, with the business's name, suburb, phone, site
   and profile link as given. It uses Chrome, holding the plugin's lock, and writes `data/profile.json`,
   `listings.json`, `services.json` (the business's services, ranked: its top 5 are the rival searches), `rivals.json`,
   `reviews.json`, `photos.json` and `shots.json`, and the pictures in `shots/`.
   Where it found no profile, or a block or no browser stopped it before `profile.json`: tell the person what it
   said, and stop.
5. **The checks.** `node "${CLAUDE_PLUGIN_ROOT}/scripts/gbp-checks.mjs" --dir gbp-audit/<business>`. It also loads
   the profile's website and booking links, once each.
6. **The judgement.** Start the `b2c-seo-website-builder:gbp-audit` agent in **judge** mode. It decides the rows the
   checks left to judge, writes `data/fixes.json` with the text to paste for each fix that is words typed into Google
   (a description, categories, services, hours, service-area suburbs, review replies), and runs the report.
7. **The report.** `node "${CLAUDE_PLUGIN_ROOT}/scripts/gbp-report.mjs" --dir gbp-audit/<business>`. Where it
   refuses, send what it printed back to the same agent to fix (twice at most), then run it again. Still refused: tell
   the person which checks couldn't be settled, and stop.
8. **The summary.** Show what `gbp-report` printed, as it is: the issues by urgency, the report's path and the
   numbered menu. Give the report's full path, to open in a browser. The report holds only the issues, each with
   Google's page as a customer sees it and the text to paste; what passed is on the menu.

## The menu

The person answers by number or in their own words.

- **See everything that passed**: `node "${CLAUDE_PLUGIN_ROOT}/scripts/gbp-report.mjs" --dir gbp-audit/<business>
  --show checked`, and show what it printed, as it is: what passed, what couldn't be checked and what the audit
  leaves out. It is shown in the chat only; no page holds it.
- **Google's steps**: the same with `--show steps`. Asked to go through the issues in the chat: `--show fixes`; for
  the texts to paste alone, `--show paste`.
- **A rewrite or a draft** (a ready text changed, or a draft the menu offers: replies to bad reviews, the service
  area's suburbs, a description, categories, merge or removal requests): start the `gbp-audit` agent in **draft**
  mode, with the ask in the person's words. It puts the words on that issue in the report. Show them, and say: nothing
  has been posted; paste or set it by hand.
- Show the menu again after each answer, until the person is done.

## Finish

In a few lines: the report's path; the issues by how urgent; how many checks couldn't be checked; and that nothing on
Google was changed. Where a step met problems (`.handoff/problems.md`), or the `gbp-audit` agent handed back gaps the
report leaves out, name them in a line each.
