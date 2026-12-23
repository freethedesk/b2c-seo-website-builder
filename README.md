<img src="docs/readme/14b-opener-journey-ranked.svg" width="1200" alt="Animated scene: a customer searches for a plumber, scrolls past five competitors to the old site's vague result and leaves at its popup; after the rebuild, the new result is first and the visit ends in a call. Above them, Ranks badly turns to Ranks better and Converts badly to Converts effectively." />

# b2c-seo-website-builder

**Free, open source B2C website generator for Claude Code.**\
Builds professional sites optimized for SEO and UX.

[Install](#how-do-you-install-the-claude-code-plugin) · [See it](#want-to-click-through-a-live-website-redesign) ·
[What it believes](#what-does-the-plugin-believe-about-seo-and-ux) ·
[How it decides](#what-research-backs-each-seo-and-ux-change) ·
[Questions](#common-questions-about-ai-website-redesigns) ·
[Reference](#reference-how-the-seo-website-builder-works) · [Examples](#examples) ·
[Troubleshooting](#troubleshooting)

[![Claude Code plugin](https://img.shields.io/badge/Claude_Code-plugin-3b5b7a?style=flat)](https://www.freethedesk.com.au/b2c-seo-website-builder)
[![MIT licence](https://img.shields.io/badge/licence-MIT-3b5b7a?style=flat)](LICENSE)
[![Version 0.7.2](https://img.shields.io/badge/version-0.7.2-3b5b7a?style=flat)](.claude-plugin/plugin.json)
[![107 sourced checks](https://img.shields.io/badge/checks-107_sourced-3b5b7a?style=flat)](references/catalogue.json)
[![Tests](https://github.com/freethedesk/b2c-seo-website-builder/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/freethedesk/b2c-seo-website-builder/actions/workflows/tests.yml)

## What does this SEO website builder do?

b2c-seo-website-builder is a free Claude Code plugin. Input any website's URL or business idea and Claude Code builds an
SEO and UX optimized website. The same business and facts, rebuilt cohesively using tested components. Every change is
backed by a cited study.

It does what a good web designer and SEO would, on every page:

- **Search.** A page for each service, titled and headed in the words people search, with clean addresses, a working
  sitemap and business markup.
- **Customers.** The call, booking or enquiry on a phone's first screen, short forms, clear buttons, prices where they
  can be shown, and real reviews linked to their source.
- **Phones and speed.** Pages that fit a phone, with tap targets big enough for thumbs, images that load lazily, and
  code held to Next.js's Core Web Vitals lint rules. See the [PageSpeed scores](#perfect-pagespeed-scores).
- **Local search.** The same name, address and phone everywhere, the service area set, the nearest suburbs served
  named in one sentence rather than a list Google counts as keyword stuffing, and the street address on the site where
  customers can visit.
- **AI search.** AI crawlers allowed, facts AI tools can read correctly, and an `llms.txt`.
- **Facts.** Every claim on the new site tied back to the business's own words by the full build's fact check.

And much more. Its 11 specialist agents base their decisions on 107 checks that cite 394 sources. It also audits a
business's Google Business Profile, with a report for the owner ([the profile audit](#audit-a-google-business-profile)).

## How do you install the Claude Code plugin?

![Animated scene: /b2c-seo-website-builder:build-site is typed in a terminal and asks whether there is an existing website. The answer is an address, each step (capture, photos, reviews, plan, write, build, hand-over) reports done, and a browser beside it builds the preview of a made-up plumber's home page section by section until the preview is ready.](docs/readme/05-terminal.svg)

1. **Install.** One line in Claude Code.

   ```
   /plugin install b2c-seo-website-builder --marketplace freethedesk/b2c-seo-website-builder
   ```

2. **Start it.** Ask Claude: *redesign https://example.com*. Or run the command directly. Without an address, it
   asks whether you have a site to improve and takes you down the right path: a redesign from its address, or a new
   site from a few questions.

   ```
   /b2c-seo-website-builder:build-site
   ```

Use it on sites you own or have the owner's permission to rebuild.

## Want to click through a live website redesign?

Both sites are live: open the before and the after below and click around. Kentia Pools is an anonymised version of a
real business's website. The after was built by the plugin directly from that site, and its reviews are anonymised too.

[![Kentia Pools before and after, on a desktop and a phone](docs/examples/kentia-pools.webp)](https://previews.freethedesk.com.au/kentia-pools/)

[Open the before](https://previews.freethedesk.com.au/kentia-pools-before/) ·
[Open the after](https://previews.freethedesk.com.au/kentia-pools/)

## Perfect PageSpeed scores

![PageSpeed Insights scores: 100 for performance, accessibility, best practices and SEO](docs/readme/pagespeed-100.png)

Run your current site through [PageSpeed Insights](https://pagespeed.web.dev/), then run a plugin-built one. Ours score 98–100 for mobile performance and 100 for accessibility, best practices and SEO.

**Ranking.** Google rewards pages that load fast and penalises the slowest ([Google](https://developers.google.com/search/docs/appearance/page-experience)). Half of all sites fail its speed test on mobile ([HTTP Archive, 2025](https://almanac.httparchive.org/en/2025/performance)), and that likely includes some of the businesses you compete with. Relevance still matters most, but when two pages are close, the faster one has the edge.

**Visitors.** Slow sites are one of the most annoying things on the web, and people don't wait for them. They hit back and try the next result. Chrome's own data shows visitors are 24% less likely to give up on a page before it loads when the site meets Google's speed thresholds. A fast site means the visitor you worked to get actually sees your page.

## What does the plugin believe about SEO and UX?

1. **There are no SEO secrets.** What works is already public. Google's own Search documentation sets the rules, and
   published studies and split tests measure much of the rest: from SearchPilot, Semrush and Ahrefs on search, Nielsen
   Norman Group and Baymard on usability, and peer-reviewed papers. Each of the 107 checks links to its sources.
2. **A website has two jobs.** Get the click from a search, then turn it into a customer. Most small business sites
   manage one at best: a page Google never shows, or traffic that leaves without calling. The plugin uses numerous
   documented strategies so that every page is built for both.
3. **The fundamentals are enough.** Google wants sites that are clear and useful, and it has spent years getting better
   at telling the difference. Clear means a page for each service, in the words people search. Useful means the answer,
   the price and the phone number are easy to find.
4. **In business, boring is better.** A small to medium-sized business doesn't need a site that wins design awards. It
   needs a professional aesthetic that conveys trust and gets out of the way. The plugin customises a generic toolbox
   of options to fit the brand, text and images of the business.
5. **Look before you spend.** The plugin builds the main pages first, up to ten, and stops. That's your chance to click
   through, tell it what's wrong, and see a token and time estimate for the rest. Your changes go into the plan before
   the full build spends anything.

![Animated scene: six agents, photos, reviews, plan, write, build and fact-check, each fill in their part of a site wireframe in turn: the photos, the five-star reviews word for word, the site map and redirects, the pages written from the business's own words, the build at phone and desktop widths, and every claim tied back.](docs/readme/03-team.svg)

## What research backs each SEO and UX change?

Every one of the plugin's 107 checks cites its sources, 394 links in all. Half of the checks cite a page of Google's
own, and the other sources include published split tests, local search research and usability studies. Each check is
graded high, medium or low by the strength of its evidence.

Grades describe the evidence, not your results. The plan names the checks behind each page, so any choice can be traced
back to its source.

[Read all 107 checks](references/catalogue.json)

![Animated scene: a page is built block by block, and as each block lands a citation tag from a stack of study cards pins to it: clear labels, a call button up top, real reviews, plain service names, hours and area, and contact on every page. Six blocks, six sources pinned.](docs/readme/10-evidence.svg)

## Common questions about AI website redesigns

**How long does a website redesign take with Claude Code?**
Expect a preview to take about 20 minutes and around 12M tokens, mostly cache reads. The full build depends on the size
of the site. When the preview stops, it estimates the full build's tokens and time from your site's page count and its
own progress so far. Around 50 minutes is common.

**Will redesigning my website lose my Google rankings?**
It's built not to, though nobody can promise rankings. Pages keep their addresses, a check fails any plan that loses a
page, and every address that changes gets a redirect to its new page, ready to set up at your host when the site goes
live.

**Will the AI make up facts about my business?**
It's built not to. It writes from the business's own words, and the full build's fact check ties every claim on the new
site back to the original. What it can't tie back is fixed or listed for the business to confirm. The preview has no
fact check yet, and a thin page may get a general explanation of its subject, which promises nothing about the
business.

**Does it work on WordPress, Wix or Squarespace sites?**
Yes. It captures any public site from its address, whatever it's built on. Where a builder like Wix or Squarespace
draws parts of a page with scripts, the capture reads that page in a hidden Chrome, as a visitor sees it. The new site
is a Next.js project of its own, not a theme for the old platform.

**Does it follow a site's robots.txt?**
No. It reads `robots.txt` only to find the sitemap, and it introduces itself as desktop Chrome, because many sites
refuse anything else. Why:

1. **robots.txt is for crawlers; this is one person's request.** The plugin fetches one site, once, because a person
   typed its address, much as their browser would. Google says its
   [user-triggered fetchers](https://developers.google.com/search/docs/crawling-indexing/google-user-triggered-fetchers)
   "generally ignore robots.txt rules" because a user requested the fetch, and
   [OpenAI says of ChatGPT-User](https://developers.openai.com/docs/gptbot) "Because these actions are initiated by a
   user, robots.txt rules may not apply".
2. **It's for your own site.** robots.txt is a site owner's note to other people's bots. The owner, or a designer
   they've hired, rebuilding their own site isn't the third party it addresses. The plugin is for sites you own or have
   the owner's permission to rebuild.
3. **Following it would change nothing in practice.** On 13 Dec 2026 we read the robots.txt files of 91 small-business
   sites the plugin has rebuilt (78 had one). None blocks general visitors from the whole site, and the rules for
   general visitors block only admin, cart and search addresses (`/wp-admin/`, WooCommerce internals, `/search`), never
   a page or photo the capture reads.

**How do I update a Claude Code plugin?**
Turn on auto-update for its marketplace in `/plugin`, or select the marketplace there and choose Update marketplace,
then run `/reload-plugins`.

**Will an AI website redesign rank better on Google?**
Probably, but it can't be guaranteed. A lot goes into rankings beyond the website itself. The plugin makes the changes
the evidence supports, each with its sources, and your Search Console figures before and after will tell you how much
they helped.

**Who makes b2c-seo-website-builder?**
We are [freethedesk](https://freethedesk.com.au), a web and SEO studio in Perth, Western Australia. It began as the
pipeline we use to rebuild sites for local businesses, and we opened it up so anyone running Claude Code can use it.

## How do you preview a website redesign before the full build?

Run the one line in Claude Code, or add the marketplace first.

In Claude Code, run:

```
/plugin install b2c-seo-website-builder --marketplace freethedesk/b2c-seo-website-builder
```

Or the marketplace first:

```
/plugin marketplace add freethedesk/b2c-seo-website-builder
/plugin install b2c-seo-website-builder@b2c-seo-website-builder
```

Then start with **Start here: it asks what you need**:

```
/b2c-seo-website-builder:build-site
```

**You need** Claude Code 2.1.275 or later, Node.js 22.13 or later, and Google Chrome.

**Found a bug?** Open an issue on GitHub with what you ran and what happened. For anything else, get in touch.
[Open an issue](https://github.com/freethedesk/b2c-seo-website-builder/issues) ·
[Contact us](https://www.freethedesk.com.au/contact)

---

## Reference: how the SEO website builder works

The technical detail behind the page above.

[SECURITY.md](SECURITY.md) says how to report a security problem, and what the plugin runs, fetches, installs and writes.

[CONTRIBUTING.md](CONTRIBUTING.md) says how to run the plugin from a clone, run the tests and send a pull request.

### What you get from a website redesign

A project folder on your computer. Nothing is published or put live. After the full build it holds:

- **The site:** a Next.js, React, Tailwind and TypeScript project that builds to plain HTML, yours to edit and host.
- **Every page and every job the old site did.** A check fails a plan that loses one.
- **The redirects:** one from every old address to its new page, in Cloudflare's format.
- **The checked claims:** every claim on the new site tied to the original's words, and a list of what the business
  must confirm.
- **`LAUNCH.md`:** the going-live guide written for that site, from a private GitHub repository and Cloudflare to the
  domain, its email records, the checks after and Search Console.
- **`handover/`:** a short file for each thing to look at after the build, written for the business owner: the facts
  to confirm, wording that may break advertising rules, more SEO opportunities (each tied to what the build found,
  with what the business would need to supply), what was left out and why, the plan's choices, and problems.
- **If you want one, a legal pass:** concerns listed by number, each with the rule's exact words, a suggested change and
  the source. Not legal advice: it never says a site complies.

**The first version is for service businesses:** trades, clinics, professional services and others that sell a service
and want a call, a booking or an enquiry. A business that sells products online needs a different kind of site, which
is on the [roadmap](ROADMAP.md). Until it goes live, the site is a preview: every page is `noindex` and the enquiry
form sends nothing.

### How a website redesign run works, step by step

Each run makes a project folder and works through these stages in it:

| Stage | What it does |
|---|---|
| Capture | Lists every address, saves each page's words, images and documents, and finds the logo |
| Inventory | Lists what the site does: forms, booking systems, downloads, maps, contact details |
| Photos and reviews | Looks at every image once and notes what it is fit for; reads the business's Google profile in your Chrome and keeps its five-star reviews word for word |
| Plan | Decides the new site's pages and addresses, the redirects, where every form and download ends up, the brand direction, and the area the home page names: the suburbs the business claims, nearest first, filled with the nearest others where it claims fewer than ten, ranked with OpenStreetMap's place data. Then writes what every page shares: the business's facts, the menu and footer, the theme and fonts |
| Custom components | Only where the plan names one: builds what the library has no block for, such as a class timetable, beside the writers |
| Art | Only where a page needs a picture and no image the site has fits it: draws an illustration of the trade's own kit in the brand's colours, one style for the set, beside the writers. It fills gaps and never replaces a photo that fits, stock included |
| Write | Writes the pages from the business's own words, several writers at once |
| Build and look | Builds the site, runs the checks, then looks at the pages on a phone and a desktop and fixes what it sees |
| Fact check | Full build only. Starts while the build looks. Ties every claim to the original's words and makes the clear-cut fixes, leaving what the owner must confirm. A check fails any quote it cannot find |
| Hand-over | Opens the built site in your browser. A preview then tells you what the business must confirm, the decisions the plan made and what is not done, and asks you to approve it or say what to change. The full build says in a few lines how many things need your answer before it goes live, and offers a numbered menu: facts to confirm, wording that may break advertising rules, more SEO opportunities, what was left out, the plan's choices, problems, going live, and the legal pass. Each is a short file in `handover/`, there to come back to |
| Legal pass (optional) | Offered at the end of a full build, and skipped unless you say yes. Works out which laws in the business's country reach its site, reads them that day from official sources, and lists concerns by number. You pick which to apply |

**Your changes to a preview.** What you say at a preview's end is saved word for word in the project's
`capture/answers.txt`. When the full build carries on, in the same session or later from the folder, its plan revises
the built pages a change touches and takes no fact from your words that the capture doesn't give. The full build's
hand-over names each change it didn't make, and why (`handover/choices.md`).

**Where the site runs.** The preview and the full build end by serving the site at http://localhost:4400/ or the next
free port; the server stops when you run the `stop:` line it prints. Going live is a separate step you take yourself,
with `LAUNCH.md` (`npm run launch-guide` writes it again).

**Workflows.** The steps run as Claude Code's dynamic workflows, which start each step's agent in order (paid plans; on
Pro, turn workflows on in `/config`). Claude Code asks you to allow each before it starts. Every build is a front that
ends with a finished plan, then one shared workflow, `make`, that builds what the plan lists. `redesign-front` (a
preview or the full build) and `carry-on-front` (a preview's full build) run `make` inside them; a new site's front
asks you questions, so it runs in the conversation and starts `make` once its plan is done. A step that fails is tried
once more; a run that still stops says which step and why, and resumes from that step once the cause is fixed. Agents
note any problem with their instructions or tools in `.handoff/problems.md`, and the hand-over lists them.

**The estimate.** A hook records each of the plugin's agents' name and id, model, token counts, replies, start and
end times and the path of the Claude Code session file, in the project folder (`run.json`, `run-agents.jsonl`). It
reads only those from Claude Code's transcripts, and nothing leaves your machine.

### A new small business website, from a few questions

Asked for in plain words (*I don't have a website, build me one*), or with `build-site` answered "no" to its first
question, a new site takes five steps: a few questions (have your logo and photos in one folder); three local
competitors that rank on Google for what you do, found in your own Chrome, for you to approve; the questions the
planned pages need, mostly boxes to tick; a preview to review, if you want one (recommended); and the full build.
Every fact on the site is one the business gave or has published (its answers, its Google profile, its social pages).
The competitors shape which pages there are and what each covers; none of their words, claims or photos are used. With
no logo, the name is drawn as a wordmark.

### How it uses your Chrome browser

The steps that use your own Chrome (Claude in Chrome), the reviews, a new site's competitor searches and the profile
audit, take turns:
one lock for the whole computer lets one step at a time use the browser, across runs and projects, and each works in a
tab of its own. Google searches are paced, at least 45 seconds apart and at most 45 an hour. A CAPTCHA or an "unusual
traffic" page is never answered: the step stops, Google is left alone for 90 minutes or more, and the run carries on
without it (no reviews; you name the competitors). The lock keeps its state in `~/.cache/b2c-seo-website-builder/chrome/`,
and `npm run -s chrome -- status` in a project shows it.

### Plugin settings: agents, models and page limits

Change these in `/plugin`: open the plugin on the Installed tab and choose **Configure**, or run
`/plugin configure b2c-seo-website-builder@b2c-seo-website-builder`. They are also rows in `/config`. A change applies
from the next session.

| Setting | Default | What it does |
|---|---|---|
| Agents at once | 5 | The most agents a run has going at the same time, such as writers and fact-check parts. Claude Code allows at least 20; `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` raises that |
| Model per step | none | `step=model` pairs, such as `write=sonnet, fact-check=opus`. Steps: `photos`, `reviews`, `plan`, `components`, `art`, `write`, `build`, `fact-check`, `legal`, and the profile audit's `profile`, `rivals`, `gbp-audit` and `gbp-setup`. A step not listed uses its agent's own model |
| Effort per step | none | `step=effort` pairs (`low`, `medium`, `high`, `xhigh`, `max`), such as `plan=high`. A step not listed runs at its usual effort |
| Preview page cap | 10 | The most pages a preview builds. The others wait for the full build |
| Legal pass | offer | At the end of a full build: `offer` it (the answer defaults to no), run it `always`, or `never` |

### Other Claude Code commands in the plugin

There are three. `build-site` asks what you need; asked in plain words ("redesign my website", "rebuild example.com",
"I don't have a website, build me one"), Claude starts it too, and first confirms the address and what a preview costs.
If you already know, skip the questions:

| You want | Run |
|---|---|
| A preview of a site you have, with no questions | `/b2c-seo-website-builder:preview-build-site https://example.com` |
| The whole site in one go, with no preview | `/b2c-seo-website-builder:build-site https://example.com --full` |
| A new site, for a business with none | `/b2c-seo-website-builder:build-site`, answered "no" |
| A new site's preview, with no preview question | `/b2c-seo-website-builder:preview-build-site` |
| The rest of a preview, from its folder | `/b2c-seo-website-builder:build-site /path/to/example-com` |
| An audit of a business's Google Business Profile | `/b2c-seo-website-builder:audit-gbp https://example.com` |

Given an address alone, `build-site` asks one question: stop at a preview once the structure and main pages are done?
Yes is recommended. The full build keeps everything the preview made, and makes the changes you asked for.

### Audit a Google Business Profile

`/b2c-seo-website-builder:audit-gbp`, given the business's website, its Google Maps link, or its name and suburb, or
asked in plain words ("check my Google profile"). It runs from any folder, with no project and nothing to install,
and needs Claude in Chrome. It reads the business's site, then reads Google as any customer sees it: every listing of
the business (duplicates and old addresses split its reviews), the profile and its Search panel, its photos and
reviews, and the top rivals for each of its five main services, from the same ranked list of its services that a
website build makes. The checks (`"audit": "gbp"` in the catalogue) cover
the claim, duplicates, the name, address and phone against the site, categories, hours, links, the service area,
photos, the rating and review count against the rivals, Google's notices about the reviews, and replies to complaints.

It writes `gbp-audit/<business>/report.html`, one page for the owner that opens from disk, works on a phone and
prints: the issues only, most urgent first (Fix first, then Worth fixing), each a card with what was seen and why in
a sentence or two, the risk, how to fix it, a link to its source, the part of Google's page it is about as a customer sees it, and, where the fix is words
typed into Google (a description, categories, services, hours, service-area suburbs, replies to bad reviews), those
words written from the business's own site and profile, with a copy button. The data behind it stays in `data/`, the
pictures in `shots/`. Run it again and it makes a new report, the old one kept as `report-<its date>.html`. A card
is always a change made in the Google profile: what only the website can fix (a street address the site leaves out)
is a site note in the chat. In the chat, a numbered menu rewrites any ready text, drafts
what the run left out, and shows everything that passed and what couldn't be checked. Nothing on
Google is changed: every fix is made by hand.

A business with no Google profile gets a set-up report instead, `gbp-audit/<business>/setup.html`: the profile to
create, field by field in the order Google's set-up asks for them, from its own site and the top rivals for its main
services. The name, the categories the top rivals use, whether customers visit, the address, all 20 service-area
suburbs, the phone, the website link with its tracking tag, the hours, the services, a description, the opening date
and its links, each with a copy button and labelled Confirmed (the site states it), Inferred (a best guess, and what
it rests on) or Not present (what to put there), then the photos to add and how Google's verification goes.

### What's in the plugin's repo

| Folder | Holds |
|---|---|
| `.claude-plugin/` | The plugin manifest and its settings |
| `commands/` | The slash commands: `build-site` (start here), `preview-build-site` and `audit-gbp` |
| `agents/` | The specialist agents: `photos`, `reviews`, `plan`, `components`, `art`, `write`, `build`, `fact-check`, and the optional `legal` pass; the profile audit's `profile`, `rivals`, `gbp-audit` and `gbp-setup` |
| `workflows/` | `redesign-front` (the capture to the plan, for a preview or the full build), `carry-on-front` (a preview's full plan) and `make` (the components and art to the fact check, from a finished plan) |
| `hooks/` | The hook that records each agent's token counts and times, for the estimate |
| `scripts/` | `new-project.mjs`, which starts a project from the template (`--update <folder>` brings an older project's tools up to date), the hook's script, the profile audit's scripts (`site-nap`, `gbp-urls`, `gbp-checks`, `gbp-report`), and the tests (`node --test scripts/`). Every other tool lives in `template/scripts/`, so it shares the site's one install |
| `references/` | What the agents read during a run: the catalogue of checks, what a business's site may say in its country (`legal/`: Australia, the USA, the UK and the EU), the style rules, the rules every step keeps (`agent-rules.md`), how a step uses Chrome (`chrome.md`), the snippet the reviews step runs in the browser, and the profile audit's tools, snippets and Google's steps (`gbp/`). Licensed CC BY 4.0, except the snippets, which are MIT |
| `template/` | The starter project every site is built from: the component library, the capture tool, the checks and the docs (`template/docs/`) |
| `docs/` | The README's animated scenes and the before-and-after images |

### The Next.js website template it builds on

Every redesign starts as a copy of `template/`. It ships with a made-up business so it can be built and looked at:

```
cd template
npm ci
npm run check        # lint, typecheck, build, links and repeated photos
npm run serve        # the built site at http://localhost:4400/, or the next free port; -- --open opens it
npm run launch-guide # LAUNCH.md: this site's going-live guide, step by step
```

A redesign replaces the example's content, photos and theme with the real business's own. The component library stays
as it is, so every site gets the same tested layout. See [template/docs/components.md](template/docs/components.md).

The capture works on its own too: `npm run capture -- https://example.com` lists every address the site has and saves
each page's words, images and documents, and `npm run inventory` then lists what the site does. See
[template/docs/capture.md](template/docs/capture.md). `npm run checks` prints the catalogue one line a check, and
`npm run checks -- <id>` prints one check in full with its sources. `npm run areas` ranks the suburbs a business claims
by distance from it, with place data from [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap
contributors, available under the Open Database Licence.

### Who makes this SEO website builder

Built by [FreeTheDesk](https://freethedesk.com.au), a web and SEO studio in Perth, Western Australia. The plugin's page
is at [freethedesk.com.au/b2c-seo-website-builder](https://www.freethedesk.com.au/b2c-seo-website-builder), and the
[roadmap](ROADMAP.md) says what comes next.

## Examples

Three prompts to type in Claude Code.

**Redesign a site from its address.**

```
/b2c-seo-website-builder:build-site https://example.com
```

Or ask in plain words: *redesign https://example.com*. It asks one question: stop at a preview of the main pages
first? Yes is recommended. It captures the site, plans the new one, builds up to ten main pages, opens them in your
browser and estimates the rest. Three before-and-afters made this way:
[Kentia Pools](https://previews.freethedesk.com.au/kentia-pools/)
([before](https://previews.freethedesk.com.au/kentia-pools-before/)),
[Gaffer Locksmiths](https://previews.freethedesk.com.au/gaffer-locksmiths/)
([before](https://previews.freethedesk.com.au/gaffer-locksmiths-before/)) and
[Rushwater Trees and Stumps](https://previews.freethedesk.com.au/rushwater-trees-and-stumps/)
([before](https://previews.freethedesk.com.au/rushwater-trees-and-stumps-before/)).

**Build the rest of a preview.**

```
/b2c-seo-website-builder:build-site /path/to/example-com
```

Give it the preview's folder. It builds the pages the preview left, with the changes you asked for, and fact-checks
every page against the original site. It ends with the hand-over: what needs your answer, and a numbered menu.

**Build a site for a business with no website.**

```
I don't have a website, build me one
```

It asks a few questions about the business, then finds three local competitors that rank on Google and shows them for
you to approve. It asks what the planned pages need, mostly boxes to tick, and builds a preview for you to review.

## Troubleshooting

**No Workflow tool, or the run says a build needs workflows.** The steps run as Claude Code's dynamic workflows, which
need a paid plan. On Pro, turn workflows on in `/config`, then run the command again.

**A run stopped part way through.** A run that stops at a step says which step and why. Fix the cause, or wait for a
usage limit to reset, then ask Claude to carry on in the same session: it resumes from that step, and the steps
already finished don't run again. If the window closed, open Claude Code in the same folder and run the same command
again. It works in the project folder that is already there and runs its steps again. A finished preview carries on
from its folder, as in the examples.

**No reviews on the site.** The reviews step reads Google in your own Chrome, so it needs Claude in Chrome connected.
Without it, the run carries on with no reviews. If Google shows a CAPTCHA or an "unusual traffic" page, the plugin
never answers it: it leaves Google alone for 90 minutes, longer after repeat blocks, and carries on without reviews.
`npm run -s chrome -- status` in the project folder shows the pause. Once Chrome is connected or the pause is over,
start a new run. Building the rest of a preview doesn't read the reviews again. A regulated health business shows no
reviews by design.

**The capture found little or nothing.** The run says so and stops. Check that the address opens in your browser,
with the right `https://` and `www`, and run it again. Some sites block automated reads, and then there is nothing to
build from.

**Something else went wrong.** Each agent notes any problem with its instructions or tools in `.handoff/problems.md`,
in the project folder. A preview lists them when it stops, and a full build's hand-over puts them in
`handover/problems.md`. If it looks like
a bug in the plugin, [open an issue](https://github.com/freethedesk/b2c-seo-website-builder/issues) with what you ran
and what happened.
