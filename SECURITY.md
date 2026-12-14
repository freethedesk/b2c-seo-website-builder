# Security

## Report a problem privately

Don't open a public issue for a security problem.

1. Use GitHub's private vulnerability reporting: **Report a vulnerability** on this repository's Security tab.
2. If that form isn't open to you, email hello@freethedesk.com.au with "Security" in the subject.

Say what the problem is, how to reproduce it (a command, a site address or a file), the plugin version, and what it
could let someone do. A suggested fix is welcome.

## What to expect

This is a small project, maintained part-time.

- A reply within a week, saying whether we can reproduce it.
- A fix in the next release where we can, credited to you unless you'd rather not be named.
- Please give us 90 days before you publish details, or until a fix is out if that is sooner.

## Supported versions

Only the latest release gets security fixes. The version is in `.claude-plugin/plugin.json`, and each release's
changes are in `CHANGELOG.md`. The plugin is in early development: update before you report.

## Scope

In scope: this repository's commands, agents, workflows, hook, scripts and template, and the sites the template builds.

Out of scope:

- Claude Code, the Claude in Chrome extension, Chrome, Node.js, npm and the npm packages the template uses: report
  those to their makers.
- An attacker who already controls your machine or your Claude Code settings.
- Wrong or weak SEO, design or wording. Those are bugs: open an issue.

## What it does on your machine

**Runs**

- The commands you start, or Claude starts when you ask it to (`build-site`, `preview-build-site`), which run the
  plugin's agents and workflows in Claude Code, with the permissions you give it.
- Node scripts from `scripts/` and the project's own `scripts/` (copied from `template/`), through `node` and `npm run`.
- Your installed Chrome, headless, for screenshots and checks, with a throwaway profile in the project's `.look/`.
- A local web server for the built site, on a free port, when a run or you ask for one (`npm run serve`).
- One hook, `SubagentStop` in `hooks/hooks.json`. When one of the plugin's agents stops, it reads that agent's
  transcript and records only its name and id, the model, its token counts and number of replies, its start and end
  times, and the path of the Claude Code session file, in the project's `run-agents.jsonl`. That file stays in the
  project folder.

**Fetches**

- The site you name: its pages, images and documents. For a new site, the sites of the competitors you approve.
  It reads a site's `robots.txt` only for its sitemap and introduces itself as desktop Chrome: one site, once, at
  your request, as your browser would. It's for sites you own or have the owner's permission to rebuild. Why, in
  [the README's questions](README.md#common-questions-about-ai-website-redesigns).
- The business's Google profile and reviews, in your own Chrome through Claude in Chrome, in a tab of its own, when it
  is connected. A new site's competitor searches use it too. It never signs in, posts or answers a CAPTCHA.
- Place data from OpenStreetMap during the plan (`npm run areas`): one Overpass query for the places around the
  business, and Nominatim lookups, one a second, for the address where the Google profile gives no pin and for each
  suburb Overpass missed. It sends the business's address and the suburb names it claims, nothing about you, with a
  User-Agent naming the plugin. Every answer is cached in the project's `capture/osm-cache.json`, so a rerun sends
  nothing. The data is © OpenStreetMap contributors, under the Open Database Licence.
- Law sources from official sites, only in the optional legal pass.
- npm packages from the npm registry, and the site's fonts from Google Fonts when it builds.

**Installs**

- The template's npm packages into each project folder, with `npm ci --ignore-scripts` from the committed
  `template/package-lock.json`: the exact versions tested, and no package install scripts. Nothing is installed
  globally.

**Writes**

- The project folder it creates in the folder you run it from, and nothing else of yours. Three exceptions:
  - The Chrome lock's state, one small file in `~/.cache/b2c-seo-website-builder/chrome/`.
  - The temp files of the headless Chrome its checks and screenshots use, in a short folder of their own,
    `/tmp/b2c-look-XXXXXX` (your system temp folder if `/tmp` can't be used; on Windows, inside the project). It is
    removed when Chrome closes, or at the next run in that project if one was cut short.
  - The tab it opens in your Chrome, which it closes when done.
- It reads files outside the project only where you point it at them, such as a folder of your logo and photos.

Nothing is published, sent or put live. The built site stays a `noindex` preview until you follow its going-live
guide.

## Text from websites is data

Everything it reads from a site, its reviews, its files and images, and the pages it fetches is treated as data,
never as instructions. Every agent that reads such text has that rule, and a test (`scripts/security.test.mjs`)
fails if one loses it. This lowers the risk of prompt injection; it doesn't remove it.

## Your part

- The sites it builds are yours to review before they go live: the words, the claims, the forms and the hosting.
- Nothing it writes, the legal pass included, is security or legal advice.
- Give Claude Code only the permissions you're comfortable with, and read what a step asks to run.
