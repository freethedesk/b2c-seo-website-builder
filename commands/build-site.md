---
description: "Redesigns a website for SEO from its address, or builds one for a business with no website: captures the site, plans a better one, writes and builds it in React, and fact-checks it. Start here for \"redesign my website\", \"rebuild example.com\", \"make my site better for SEO\" or \"I don't have a website, build me one\". Shows a preview of the main pages first (recommended), or builds the rest of a preview from its folder"
argument-hint: "[address or preview folder] [folder] [--full]"
---

# Build a site

You run one build, to the built site: a redesign from a site's address, or a new site for a business with none.
Workflows run its steps: you start them, and finish. The person decides where a step says so.

**Before spending anything**, unless the person typed this command with an address: confirm the address (or that it's
a new site), and say a preview takes about 20 minutes and around 12M tokens, mostly cache reads.

The site and folder: `$ARGUMENTS` (an address, then optionally a folder name and `--full`; or a preview's folder).

- **A preview's folder** (its `plan.json` has `"preview": true`, or it holds `plan-preview.json`): carry on from it,
  as "Carry on from a preview" below says, a redesign's preview or a new site's (`"fromScratch": true`) alike.
- **An address**: unless `--full` is given, ask one question, the preview question:

  > Stop and show you a preview once the structure and main pages are done? (recommended) I'll also give you an
  > updated token estimate for the full build then.

  Yes: a preview. No, or `--full`: the full build.
- **Neither**: ask one question: "Do you have a website you want to improve?" Yes: ask for its address, then the
  preview question. No: a new site. Read `${CLAUDE_PLUGIN_ROOT}/references/modes/new-site.md` and follow it from its
  first step, `<plugin>` there being `${CLAUDE_PLUGIN_ROOT}`.

## Settings

- Agents at once (`agents_at_once`): ${user_config.agents_at_once} (default 5).
- Model and effort per step (`step_models`, `step_efforts`): "${user_config.step_models}" and
  "${user_config.step_efforts}" (default blank).
- Preview page cap (`preview_pages`): ${user_config.preview_pages} (default 10).
- Legal pass (`legal_pass`): ${user_config.legal_pass} (default offer).

## Throughout

- Read `${CLAUDE_PLUGIN_ROOT}/references/run.md` first, and keep to it.
- Ask the person only where a step says to, or about something major. Otherwise decide, and say why at the end.

## Start

1. **Start the project.** From the person's current folder:
   `node "${CLAUDE_PLUGIN_ROOT}/scripts/new-project.mjs" <address> [folder]`. Work in the new folder from here on,
   and start the run's record: `npm run -s log -- start preview` for a preview, `start redesign` for the full build.
   If the folder already holds a project, work in it: where a run stopped and you have its `resumeArgs`, resume it as
   `references/run.md` says; otherwise start the workflow again.
2. **A port** for the build to serve on, its own: `npm run -s serve -- --free` prints one.
3. **Run the steps.** Start the workflow `b2c-seo-website-builder:redesign-front` with these args, `scope` `preview`
   for a preview and `full` for the full build:

   ```json
   { "project": "<the project folder's full path>", "address": "<the site's address>", "scope": "<preview or full>",
     "port": <the port>, "agentsAtOnce": <agents at once>, "stepModels": "<model per step>",
     "stepEfforts": "<effort per step>", "previewPages": <preview page cap> }
   ```

   It captures the site, finds the logo, the photos and the reviews, plans the new site (a preview its main pages,
   every other page a stub; the full build every page), then runs `make`. Once it is `done`, finish a preview or a
   full build, as below.

## Finish a preview

`npm run -s log -- done`, then `npm run -s estimate -- --together ${user_config.agents_at_once}`. Run
`npm run -s serve -- --open` in the background. Tell the person where the preview is, the address it printed, and how
to stop it (its `stop:` line). Then: which pages are built, what the business has to confirm (the plan's `risks`), the
business's own claims a rule touches, kept in its words (listed in `.handoff/*-for-fact-check.txt`), the decisions the
plan made, what is not done (no fact check yet, the form sends nothing, every page is `noindex`, the pages not built
yet, the redirects are a list for the host), and the problems the agents reported, from `.handoff/problems.md`, with
where the file is. Say in one line that a preview isn't meant to go live: build the full site, then follow its
going-live guide. End with the offer `estimate` printed, as it is.

Then ask them to approve the preview or say what to change. What they say goes in `capture/answers.txt`, word for
word under the question, as a new site's review does: the full plan takes the changes in. Where they ask to carry on
now, do, as below.

## Carry on from a preview

The full build keeps what the preview made (the capture, the plan, the design and the built pages) and builds the
rest, and its fact check covers every page, the preview's too.

1. Work in the preview's folder. Changes the person asks for now, and not yet in `capture/answers.txt`, go there
   first, as a preview's finish says. A port for the build: `npm run -s serve -- --free`.
2. Start the workflow `b2c-seo-website-builder:carry-on-front` with these args:

   ```json
   { "project": "<the preview folder's full path>", "pluginRoot": "${CLAUDE_PLUGIN_ROOT}", "port": <the port>,
     "agentsAtOnce": <agents at once>, "stepModels": "<model per step>", "stepEfforts": "<effort per step>" }
   ```

   It updates the folder's tools, prints the estimate of what is left, saves every group's pages, extends the
   preview's plan into the full plan, with the person's changes, then runs `make`. A new site's preview
   (`"fromScratch": true` in its plan) has no site to save: the workflow skips that. Once it is `done`, show the
   person the `estimate` it returned, and finish the full build (a new site's as step 10 of
   `${CLAUDE_PLUGIN_ROOT}/references/modes/new-site.md` says).

## Finish a full build

`npm run -s log -- done`. Open the site for the person as a preview's finish does; where a server this session started
is still running, it serves the new build, so give its address again. Tell them where the site is, and in a line or
two the plan: the page count (kept, new, merged, redirected), the new service pages, the brand direction and the main
button. Carrying on from a preview, the page count is the pages `check:plan` counts as carried, revised and new, and
the stubs that became redirects.

Then the flags, numbered: each `confirm` entry in `claims.json` with `safer`, in a line: the claim, its pages, the
rule it may break, and the safer wording. The site keeps the business's own words; a number the person picks takes its
safer wording, made as the legal pass makes a change. Then: what the business has to confirm (the other `confirm`
entries, and what the fact check left for the owner), the decisions the plan made, what was left out, and the problems
the agents reported. Name the pages the capture could not save or found over the limit (its hand-back, in `steps`).
Where the reviews were skipped (no browser connected, or regulated health), blocked by Google, or found no profile,
say in one line that the site has no reviews, and why. Where the workflow's `factCheck` has `claimsPass` or
`checksPass` false, say what failed (`failing`). Then run
`npm run -s launch-guide` and say, in a line or two: the site stays a preview (not indexed, the form sends nothing)
until it goes live, and `LAUNCH.md` in the project folder is its going-live guide, step by step, for them or their own
agent. Where `check:plan` found no reference for the business's country, say there is none yet: the site was held to
inventing no claims, not to that country's rules.

Carrying on from a preview, `npm run -s log` then prints what the full build used beside its estimate: tell the person
both, and name each change they asked for that the plan didn't make, with why (its `risks`). Then the legal pass.

## The legal pass

At the very end of a full build, never in a preview. The setting decides (${user_config.legal_pass}): `never` ends
the run here, `always` runs it without asking, and `offer` asks one question, with no as the default:

> **Run an optional legal pass?** An agent works out which laws in <country> reach this business and its site,
> fetches them from official sites on the web, checks the built pages against them and lists any concerns by
> number. It is not legal advice, and it uses extra tokens. (Default: no)

No, or no answer: the run is done. Yes, or `always`: hand the `legal` agent the project, and run
`npm run check:legal` when it hands back. Show the person, from `legal/report.json`, each numbered issue in a line
with its pages, then the "Not verified" list, and where the full report is (`legal/report.md`). Ask which numbers
to apply.

Change the site only for the numbers the person names, as each recommends, in the content. A change that needs a
fact the business has not published: ask the person, and write the answer in `capture/answers.txt` under its
question. Then `npm run build` and `npm run built-text -- --changed`, and hand the `fact-check` agent the project,
told the run checks again after the legal pass. When it hands back, check that `check:claims` and `check:page` passed
last in its hand-back: the fact check decides the fixes, not you. Then run `npm run check` and `npm run check:look`
once, and `npm run built-text -- --checked`. Tell the person what changed, by number.
