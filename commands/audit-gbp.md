---
description: "Audits a business's Google Business Profile as any customer sees it: finds every listing of it, checks the profile, its reviews and its rivals for each main service against Google's rules and published studies, and writes a report for the owner with each fix, why and how; with no profile, a set-up report of the profile to create. Changes nothing on Google. Start here for \"check my Google profile\", \"audit my Google Business Profile\" or \"why don't I show on Google Maps\""
argument-hint: "[website address, Google Maps link, or business name and suburb]"
---

# Audit a Google Business Profile

You run one audit of one business's Google Business Profile, from wherever the person is: no project, no install.
Its scripts run from this plugin's own folder, `${CLAUDE_PLUGIN_ROOT}` (written `<plugin>` in the files the steps
read). Nothing on Google is changed, claimed, posted or answered: every fix is the owner's to make by hand.

The business: `$ARGUMENTS`.

## Settings

- Model and effort per step (`step_models`, `step_efforts`): "${user_config.step_models}" and
  "${user_config.step_efforts}" (default blank). This audit's steps: `profile`, `rivals`, `gbp-audit` and `gbp-setup`.

## Throughout

- Read `${CLAUDE_PLUGIN_ROOT}/references/run.md` first, and keep its rules on settings, on what is data, and for each
  agent. The audit has no project: skip its run log and its workflows. Each agent's folder is the audit's folder, and
  its problems go in the audit folder's `.handoff/problems.md`.
- Give each agent `<plugin>` (`${CLAUDE_PLUGIN_ROOT}`) and the audit's folder, both as full paths.
- Ask the person only where a step says to.

## Steps

1. **The business.** From `$ARGUMENTS`, never a question. A website address alone, or a Maps link alone, is enough:
   the name and suburb come from the site or the profile. Nothing usable (empty, or a bare name with no suburb, site
   or link): say "Give the business's website, Maps link, or name and suburb:
   `/b2c-seo-website-builder:audit-gbp <that>`", and stop. Then say, once, before anything runs: the audit reads
   public Google pages in this computer's Chrome (Claude in Chrome), at Google's own pace, so it takes a while; it
   changes nothing on Google; a CAPTCHA, if Google shows one, is theirs to solve, and the audit stops there. With no
   Chrome connected, say the audit needs it, and stop.
2. **Its folder.** `gbp-audit/<business>/` in the person's current folder, `<business>` the site's domain with dots as
   hyphens (`harbourline-example`), else the name in lower case with hyphens. Where it is there already, run
   `node "${CLAUDE_PLUGIN_ROOT}/scripts/gbp-report.mjs" --dir gbp-audit/<business> --new-run` first: it keeps an
   earlier report under its date (`report-2026-12-19.html`) and clears the earlier run's files. Never ask. Make
   `data/` and `shots/` in it.
3. **The site.** `node "${CLAUDE_PLUGIN_ROOT}/scripts/site-nap.mjs" --dir gbp-audit/<business> <address>`. No
   website: skip it. It fails (the site doesn't load): say so, and go on without it.
4. **The profile.** Start the `b2c-seo-website-builder:profile` agent, with the business's name, suburb, phone, site
   and profile link as given. It writes the profile's data files (`data/profile.json`, `services.json`, the business's
   services best first, and the rest) and the pictures in `shots/`. Where a block or no browser stopped it before
   `profile.json`: tell the person what it said, and stop. Where it found no profile (`"place": null`): say so in a
   line, and that the run makes a set-up report instead, the profile to create; with no website either, there is
   nothing to build it from: say so, and stop.
5. **The rivals.** Start the `b2c-seo-website-builder:rivals` agent. It searches up to 5 of the services on Maps and
   writes `data/rivals.json`, its call on each search in `services.json`, and each search's picture. Where the
   profile step met a block, skip it: Google is refused for 90 minutes. Where a block or no browser stopped it, say
   so in a line and carry on: what it didn't read stays unchecked. No profile: go on to the set-up, then step 9.
   - **The set-up.** Start the `b2c-seo-website-builder:gbp-setup` agent. It writes `data/setup.json` and runs
     `node "${CLAUDE_PLUGIN_ROOT}/scripts/gbp-setup.mjs" --dir gbp-audit/<business>`, which writes `setup.html`. Run
     that again yourself; where it refuses, send what it printed back to the same agent (twice at most).
6. **The checks.** `node "${CLAUDE_PLUGIN_ROOT}/scripts/gbp-checks.mjs" --dir gbp-audit/<business>`.
7. **The judgement.** Start the `b2c-seo-website-builder:gbp-audit` agent in **judge** mode. It decides the open rows,
   writes `data/fixes.json` with the text to paste for each fix, and runs the report.
8. **The report.** `node "${CLAUDE_PLUGIN_ROOT}/scripts/gbp-report.mjs" --dir gbp-audit/<business>`. Where it
   refuses, send what it printed back to the same agent to fix (twice at most), then run it again. Still refused: tell
   the person which checks couldn't be settled, and stop.
9. **The summary.** Show what `gbp-report` printed, as it is: the one summary of the audit. Give the report's full
   path, to open in a browser. No profile: what `gbp-setup` printed, and `setup.html`'s full path; there is no menu.
   Under it, only a line each for the problems in `.handoff/problems.md`, any gaps the `gbp-audit` agent handed
   back, and the earlier report step 2 kept. Nothing repeats the printout; how the run went stays in `.handoff/notes.md`, not the chat.

## The menu

The person answers by number or in their own words.

- **See everything that passed**: `node "${CLAUDE_PLUGIN_ROOT}/scripts/gbp-report.mjs" --dir gbp-audit/<business>
  --show checked`, shown as it is. It is in the chat only; no page holds it.
- **Google's steps**: the same with `--show steps`. To go through the issues in the chat: `--show fixes`; the texts to
  paste alone: `--show paste`.
- **A rewrite or a draft** (a ready text changed, or a draft the menu offers): start the `gbp-audit` agent in
  **draft** mode, with the ask in the person's words. Show the words it hands back, and say: nothing has been posted;
  paste or set it by hand.
- Show the menu again after each answer, until the person is done.
