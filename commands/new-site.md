---
description: "Build a site for a business with no website to start from: a few questions, three local competitors that rank to learn from, then a preview and the full build. Every fact on it is the business's own"
argument-hint: "[folder]"
---

# A new site, with no site to start from

You build a site for a business that has no website to improve. You run the scripts and the browser yourself and
hand each agent step to its agent. It is the preview and the redesign in another order, with the business's answers
and three competitors where a capture would be: read `${CLAUDE_PLUGIN_ROOT}/commands/preview.md` and
`${CLAUDE_PLUGIN_ROOT}/commands/redesign.md` first. Where this says nothing different, do what they say.

The folder: `$ARGUMENTS`, else one named for the business.

## Settings

The person's settings for this plugin, from `/plugin`. Anywhere in the plugin's files, `user_config.<key>` stands for
the value here. A value that reads unfilled (this file read by its path shows the raw `user_config` text) takes its
default.

- Agents at once (`agents_at_once`): ${user_config.agents_at_once} (default 5).
- Model and effort per step (`step_models`, `step_efforts`): "${user_config.step_models}" and
  "${user_config.step_efforts}" (default blank), as `step=value` pairs. Start each step's agent with the model and the
  effort named for its step, and pass neither where none is.
- Google reviews (`google_reviews`): ${user_config.google_reviews} (default use).
- Legal pass (`legal_pass`): ${user_config.legal_pass} (default offer).
- Preview page cap (`preview_pages`): ${user_config.preview_pages} (default 10).

## Throughout

- The redesign command's "Throughout" holds, and so does the preview's rule on links. Tell each agent the run is a
  new site.
- **Nothing about the business goes on the site that it didn't say.** Its sources are its own: its answers, its
  Google profile, its social pages, any old site. A part about the business with nothing to fill it is left out.
  What a page says about its subject (what a service is, how it goes, what customers ask) is written freely, in
  general terms, as in any redesign.
- **Competitors give structure, never content:** the pages they have, what each covers, the questions their
  customers ask. None of their words, claims or photos. Their captures sit in `competitors/`, outside `capture/`, so
  nothing on the site can cite them.
- Every answer goes in `capture/answers.txt` as it comes, word for word under its question: the fact check cites it
  as `answers`. What a profile or a page read in the browser says goes in `capture/<name>.txt` the same way
  (`gbp.txt`, `facebook.txt`), its address and the date first.
- Ask with AskUserQuestion where a choice fits; a checklist is its multi-select. Ask the open questions in one
  message.

## Steps

1. **Say how this works**, in these words:

   > **How this works**
   > 1. **A few questions** about your business (about two minutes). Have your logo ready, and any photos of your work.
   > 2. **Approve three competitors.** I find the businesses that rank best on Google for what you do, where you do it, and show them to you. Keep them or swap one out. Your site learns from what works for them.
   > 3. **Fill the gaps.** I plan your site, then ask only what its pages need, mostly ticking boxes.
   > 4. **Review a preview.** You see your site and tell me what to change.
   > 5. **Full build.** I build the finished site.
   >
   > **Your logo** (strongly recommended): an SVG, or a PNG at least 1000px wide on a transparent background. No logo yet? A free online logo maker will do one in a few minutes. Put it and your photos in one folder.

2. **Round 1.** Ask, as few as possible: the name as customers should see it; what they do, in a line; where they
   are based, and how far they travel (or whether customers come to them); links to anywhere they are already online
   (Google Business Profile, Facebook, Instagram, an old site); competitors they know or sites they like, if any; and
   the folder holding their logo and photos.

   Start the project: `node "${CLAUDE_PLUGIN_ROOT}/scripts/new-project.mjs" --scratch <folder>`. Work in it from here
   on, `npm run -s log -- start preview`, and write the answers. Then `npm run own-files -- <their folder>`: it brings
   the logo and photos in and checks the logo. Where the logo falls short, tell them exactly what it says, and carry
   on with what they have. With no logo, the plan sets the colours and type and draws the name as a wordmark.

3. **Competitors** (`npm run -s log -- competitors`). In the person's own browser (Claude in Chrome), so the results
   are the local ones: a handful of Google searches that combine the trade, the main services and the area. Skip the
   ads, and the directories and marketplaces (hipages, Yellow Pages, Oneflare and their like). Take the three sites
   that rank most across the searches; one the person named counts if it ranks. A CAPTCHA or a sign-in: stop and
   hand over to the person. Never answer one. With no browser tool, say so and ask them for three.

   Show the three: a first-screen shot of each home page
   (`npm run shoot -- --url <address> --out competitors/<name>.png --viewport`), opened for them, with the searches
   each ranked in. They keep them, swap one, or add their own.

4. **Sources** (`npm run -s log -- sources`).
   - Each competitor: `npm run capture -- <address> --out competitors/<name> --max-pages 40`, then
     `npm run inventory -- --capture competitors/<name>`.
   - Their old site, if any: `npm run capture -- <address>` and `npm run inventory`, then
     `npm run own-files -- <their folder>` again, so their own logo stays first.
   - Their Google profile and social pages, in the browser: what each says, word for word. Then their reviews, as
     the redesign command's step 8 says, with the profile's link.
   - Photos: with a logo, record it as the redesign command's step 5 says; then `npm run sheet -- --capture`, and
     hand the `photos` agent the project.

5. **Plan** (`npm run -s log -- plan`). Name the industry, as the redesign command's step 7 says. Hand the `plan`
   agent the industry, the logo (or none), the `.handoff/*-for-plan.txt` files, the competitors' folders and any
   sites the person likes the look of, and tell it the run is a new site and a preview. It writes the plan and
   `questions.json`: what its pages need that nothing the business has published says. The shared files wait for
   the answers.

6. **Round 2.** Ask the plan's questions, and only those. Most are boxes to tick:
   - the services, as a checklist from the competitors', with "anything we missed?": the ones ticked are the
     service pages;
   - the contact details and hours, filled in from their profile, to confirm;
   - licence or registration numbers, where the trade needs them;
   - prices: whether to show them, and which;
   - how customers book;
   - if they like: years in business, the team's names, a sentence or two on why choose them.

   A question skipped stays skipped. Write the answers, then hand the `plan` agent the project again to finish the
   plan from them and write the shared files, and run `npm run check:plan -- --preview-pages <the preview page cap>`.
   Tell the person the pages, the brand direction, and what the plan learned from the competitors.

7. **Preview.** The preview command's steps 8 to 10: components, write, build and look. No fact check: the full
   build checks every page.

8. **Review.** `npm run -s log -- done`, then `npm run -s estimate -- --together ${user_config.agents_at_once}`. Open
   the preview for the person, as the preview command's step 11 does. Tell them where it is, which pages are built,
   what the business has to confirm (the plan's `risks`), and how long the full build should take. Ask them to
   approve it or say what to change. What they say goes in `capture/answers.txt`.

9. **Full build.** The redesign command's "Carry on from a preview", up to its finish (step 10 here). The plan takes
   in the person's changes: a page they named gets a `revise` saying what to change, and a change to the look or the
   shared parts is made in the shared files.

10. **Finish**, as the redesign command's step 14, with one change: there is no old site to compare with, so the
    report says why the site is built the way it is, from the plan's `learned`, each pointing at what the ranking
    competitors do. A site with no domain yet says so: the domain is bought first, in the business's name, and
    `npm run -s launch-guide` run again once `business.ts` has it. Then the legal pass, as the redesign command's step 15
    says.
