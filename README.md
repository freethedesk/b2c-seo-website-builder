# b2c-seo-website-builder

**A free Claude Code plugin.** Input any website's URL or business idea and Claude Code builds an SEO and UX optimized
website. The same business and facts, rebuilt cohesively using tested components. Every change is backed by a cited
study.

```
/plugin install b2c-seo-website-builder --marketplace freethedesk/b2c-seo-website-builder
```

Then start it, and it asks what you need:

```
/b2c-seo-website-builder:rebuild-site
```

**URL to a local preview in about 20 minutes.** Free and open source · MIT licence ·
[Sample output](https://previews.freethedesk.com.au/kentia-pools/) ·
[Plugin page](https://www.freethedesk.com.au/b2c-seo-website-builder)

> **Status: early development.** Every stage exists and has been run on one real site. Expect rough edges: it is not
> published, and the stages have not been tried on many kinds of site yet.

## See it in action

![Animated scene: a camera character looks at each of a made-up plumber's old photos in turn, keeps the sharp team photo and a real job, skips the logo, a stock photo and a blurry one, and places the best as the new page's hero photo.](docs/readme/09-photos.svg)

Three made-up businesses, each with a dated website of the kind the plugin is for. The before is the old site; the
after is the plugin's redesign of it: the same business, the same facts. Each picture shows both on a desktop and a
phone; the links open each site.

### Kentia Pools

[![Kentia Pools before and after, on a desktop and a phone](docs/examples/kentia-pools.webp)](https://previews.freethedesk.com.au/kentia-pools/)

Before: a slogan for a headline on every page, a shop's "Log in" and "Cart is empty" in a pool builder's header,
and no phone layout at all. After: what it builds and where in the headline, a quote and a call button, and a
layout made for a phone.
[Before](https://previews.freethedesk.com.au/kentia-pools-before/) ·
[After](https://previews.freethedesk.com.au/kentia-pools/)

### Gaffer Locksmiths

[![Gaffer Locksmiths before and after, on a desktop and a phone](docs/examples/gaffer-locksmiths.webp)](https://previews.freethedesk.com.au/gaffer-locksmiths/)

Before: hand-coded Bootstrap pages, key facts baked into images, a wall of text beside a sidebar form, and a phone
layout that runs off the side. After: what it does and where in the headline, the call and the enquiry first, and
the police licence beside the photo.
[Before](https://previews.freethedesk.com.au/gaffer-locksmiths-before/) ·
[After](https://previews.freethedesk.com.au/gaffer-locksmiths/)

### Rushwater Trees and Stumps

[![Rushwater Trees and Stumps before and after, on a desktop and a phone](docs/examples/rushwater-trees-and-stumps.webp)](https://previews.freethedesk.com.au/rushwater-trees-and-stumps/)

Before: a bought WordPress theme with 25 stylesheets, text over a busy photo, a mega menu of about 40 tree species,
and service cards that stay blank until the visitor moves the mouse. After: the services and the area in the
headline, a call and a quote button, and the photo left to speak for itself.
[Before](https://previews.freethedesk.com.au/rushwater-trees-and-stumps-before/) ·
[After](https://previews.freethedesk.com.au/rushwater-trees-and-stumps/)

## How do you install and run it?

![Animated scene: /b2c-seo-website-builder:rebuild-site is typed in a terminal and asks whether there is an existing website. The answer is an address, each step (capture, photos, reviews, plan, write, build, hand-over) reports done, and a browser beside it builds the preview of a made-up plumber's home page section by section until the preview is ready.](docs/readme/05-terminal.svg)

1. **Install.** One line in Claude Code (2.1.275 or later):

   ```
   /plugin install b2c-seo-website-builder --marketplace freethedesk/b2c-seo-website-builder
   ```

   Or in two steps: `/plugin marketplace add freethedesk/b2c-seo-website-builder`, then
   `/plugin install b2c-seo-website-builder@b2c-seo-website-builder`.

2. **Start it.** Run the one command. It asks whether you have a site to improve and takes you down the right path: a
   redesign from its address, or a new site from a few questions.

   ```
   /b2c-seo-website-builder:rebuild-site
   ```

3. **Look at the preview.** It builds the main pages and stops, so you can look before more is spent. It ends with an
   estimate for the rest and the one line that builds it, and asks what to change: the full build's plan takes your
   changes in.

You need Claude Code 2.1.275 or later, Node.js 22 or later, and Google Chrome.

### Know what you want? Skip the questions

| You want | Run |
|---|---|
| A preview of a site you have | `/b2c-seo-website-builder:preview-rebuild-site https://example.com` |
| The whole site in one go, with no preview | `/b2c-seo-website-builder:rebuild-site https://example.com --full` |
| A new site, for a business with none | `/b2c-seo-website-builder:build-new-site` |
| The rest of a preview, from its folder | `/b2c-seo-website-builder:rebuild-site /path/to/example-com` |

Given an address alone, `rebuild-site` asks one question: stop at a preview once the structure and main pages are
done? Yes is recommended. The full build keeps everything the preview made, and makes the changes you asked for.

## In numbers

**104** checks · **339** sources · **52** checks cite Google · **~20 min** to a preview · **free**, MIT licence

Counted from [references/catalogue.json](references/catalogue.json) on 11 Dec 2026; the preview time is from a test
run.

## What does the plugin believe?

1. **There are no SEO secrets.** Google publishes its Search documentation, and SEO firms have published studies for
   years. Every one of the plugin's 104 checks cites its sources.
2. **A website does two things.** It gets the click from a search, then turns the click into a customer. Each page is
   built for both: a page per service in the words people search, and the call, the booking and the enquiry always in
   reach.
3. **The fundamentals are enough.** Most small businesses don't need clever keyword work. They need the basics of SEO
   and UX done well on every page, then their own Search Console and GA4 data to improve from.
4. **In business, boring is better.** The look only has to be professional. Every site is built from the same tested
   components, with the business's own words, photos and colours.
5. **Look before you spend.** It builds the main pages first and stops, with an estimate for the rest. You approve the
   preview before more tokens are spent.

## How does it decide what to change?

![Animated scene: a page is built block by block, and as each block lands a citation tag from a stack of study cards pins to it: clear labels, a call button up top, real reviews, plain service names, hours and area, and contact on every page. Six blocks, six sources pinned.](docs/readme/10-evidence.svg)

Every one of the plugin's 104 checks cites its sources, 339 links in all, in
[references/catalogue.json](references/catalogue.json). Half of the checks cite a page of Google's own, and the other
sources include published split tests (SearchPilot, Semrush), local search research (Sterling Sky, BrightLocal) and
usability studies (Nielsen Norman Group, Baymard Institute). Each check is graded high, medium or low by the strength of
its evidence.

A grade is a label, not a promise. Many of the strongest studies were run on large sites, and results on a small site
can differ. The plan names the checks each page rests on, so you can look any choice up and decide what to keep. One
check, as a project prints it:

```
$ npm run checks -- h1-matches-title
h1-matches-title (high evidence, site)
  One H1 that says what the page is, close to the title
  Should: Each page has one visible, non-empty H1 naming what the page is, in mostly the same words as its title tag (the headline Google shows in results).
  Why: Google rewrites a third or more of titles and often builds them from the H1; when the two agree, it keeps yours.
  Measure: Search Console CTR on the changed pages; +4–12% clicks in split tests
  Sources:
    https://www.semrush.com/blog/seo-split-test-result-matching-the-h1-with-the-title-tag/
    https://ahrefs.com/blog/title-tags-study/
    https://zyppy.com/seo/google-title-rewrite-study/
    https://developers.google.com/search/docs/appearance/title-link
```

## What you get

A project folder on your computer. Nothing is published or put live. After the full build it holds:

- **The site:** a Next.js, React, Tailwind and TypeScript project that builds to plain HTML, yours to edit and host.
- **Every page and every job the old site did.** A check fails a plan that loses one.
- **The redirects:** one from every old address to its new page, in Cloudflare's format.
- **The checked claims:** every claim on the new site tied to the original's words, and a list of what the business
  must confirm. Thin pages are filled with general explanation of the subject, which promises nothing about the
  business.
- **`LAUNCH.md`:** the going-live guide written for that site, from a private GitHub repository and Cloudflare to the
  domain, its email records, the checks after and Search Console.
- **If you want one, a legal pass:** concerns listed by number, each with the rule's exact words, a suggested change and
  the source. Not legal advice: it never says a site complies.

It works on any site you can open in a browser, whatever it was built with: WordPress, Wix, Squarespace or
hand-written HTML. **The first version is for service businesses:** trades, clinics, professional services and others
that sell a service and want a call, a booking or an enquiry. A business that sells products online needs a different
kind of site, which is on the [roadmap](ROADMAP.md).

Until it goes live, the site is a preview: every page is `noindex` and the enquiry form sends nothing.

## How a run works

![Animated scene: six agents, photos, reviews, plan, write, build and fact-check, each fill in their part of a site wireframe in turn: the photos, the five-star reviews word for word, the site map and redirects, the pages written from the business's own words, the build at phone and desktop widths, and every claim tied back.](docs/readme/03-team.svg)

Each run makes a project folder and works through these stages in it:

| Stage | What it does |
|---|---|
| Capture | Lists every address, saves each page's words, images and documents, and finds the logo |
| Inventory | Lists what the site does: forms, booking systems, downloads, maps, contact details |
| Plan | Decides the new site's pages and addresses, the redirects, where every form and download ends up, and the brand direction; a check fails a plan that loses a page or a job. Then writes what every page shares: the business's facts, the menu and footer, the theme and fonts |
| Custom components | Only where the plan names one: builds what the library has no block for, such as a class timetable, beside the writers |
| Write | Writes the pages from the business's own words, several writers at once |
| Build and look | Builds the site, runs the checks, then looks at the pages on a phone and a desktop and fixes what it sees |
| Fact check | Full build only: a preview has none, and the full build checks its pages too. Starts while the build looks. Ties every claim on the new site to the original's words and makes the clear-cut fixes, leaving what the owner must confirm. A check fails any quote it cannot find |
| Hand-over | Opens the built site in your browser, then tells you what the business must confirm, the decisions the plan made, and what is not done. A preview then asks what to change, and the full build's plan takes your changes in. A full build also writes `LAUNCH.md`, the site's own going-live guide |
| Legal pass (optional) | Offered at the end of a full build, and skipped unless you say yes. Works out which laws in the business's country reach its site, reads them that day from official sources, and lists concerns by number: the rule's exact words, a suggested change and the source. You pick which to apply |

The preview and the full build end by serving the site on your machine, at http://localhost:4400/ or the next free
port, and opening it in your browser; the server stops when you run the `stop:` line it prints. Going live is a
separate step you take yourself, with `LAUNCH.md` (`npm run launch-guide` writes it again).

The steps run as Claude Code's dynamic workflows, which start each step's agent in order (paid plans; on Pro, turn
workflows on in `/config`). Claude Code asks you to allow each before it starts. Every build is a front that ends with
a finished plan, then one shared workflow, `make`, that builds what the plan lists: the components, the writers, the
build and its look, and the fact check. A redesign's front (`redesign-front`, a preview or the full build) and a
preview's full build (`carry-on-front`) run `make` inside them, so each is one run; a new site's front asks you
questions, so it runs in the conversation and starts `make` once its plan is done. A step that fails is tried once
more; a run that still stops says which step and why, and once the cause is fixed it resumes from that step. The
agents note any problem with their instructions or tools in the project's `.handoff/problems.md`, and the hand-over
points you to it.

For the estimate, a hook records each of the plugin's agents' token counts and times in the project folder
(`run.json`, `run-agents.jsonl`). It reads only those figures from Claude Code's transcripts, and nothing leaves your
machine.

### A new site, for a business with none

`/b2c-seo-website-builder:build-new-site`, or `rebuild-site` answered "no" to its first question, takes five steps: a
few questions (have your logo and photos in one folder); three local competitors that rank on Google for what you do,
found in your own Chrome (Claude in Chrome), for you to approve; the questions the planned pages need, mostly boxes to
tick; a preview to review, if you want one (recommended); and the full build. Every fact on the site is one the
business gave or has published (its answers, its Google profile, its social pages). The competitors shape which pages
there are and what each covers; none of their words, claims or photos are used. With no logo, the name is drawn as a
wordmark.

### Your Chrome

The steps that use your own Chrome (Claude in Chrome), the reviews and a new site's competitor searches, take turns:
one lock for the whole computer lets one step at a time use the browser, across runs and projects, and each works in
a tab of its own. Google searches are paced, at least 45 seconds apart and at most 45 an hour. A CAPTCHA or an
"unusual traffic" page is never answered: the step stops, Google is left alone for 90 minutes or more, and the run
carries on without it (no reviews; you name the competitors). The lock keeps its state in
`~/.cache/b2c-seo-website-builder/chrome/`, and `npm run -s chrome -- status` in a project shows it.

## Questions

**Will an AI website redesign rank better on Google?**
Nobody can promise that, and the plugin doesn't. Each change follows a check with its sources and a grade for its
evidence. Your Search Console figures, before and after, are how you'll know.

**How long does a website redesign take with Claude Code?**
A preview of a site's main pages takes about 20 minutes. Before the full build starts, it prints its own estimate of
the tokens and time the rest will take.

**Can Claude Code clone a website?**
Not with this plugin. A cloner copies a site as it is, layout problems and SEO problems included. This keeps the content
and the facts, and changes what the evidence says should change. If you want an identical copy of a site, use a cloner.

**How do I update a Claude Code plugin?**
A new version reaches you when its version number changes. Turn on auto-update for this marketplace in `/plugin`
(Marketplaces), or run `/plugin marketplace update b2c-seo-website-builder`, then `/reload-plugins`.

## Settings

Change these in `/plugin`: open the plugin on the Installed tab and choose **Configure**, or run
`/plugin configure b2c-seo-website-builder@b2c-seo-website-builder`. They are also rows in `/config`. A change applies
from the next session.

| Setting | Default | What it does |
|---|---|---|
| Agents at once | 5 | The most agents a run has going at the same time, such as writers and fact-check parts. Claude Code allows at least 20; `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` raises that |
| Model per step | none | `step=model` pairs, such as `write=sonnet, fact-check=opus`. Steps: `photos`, `reviews`, `plan`, `components`, `write`, `build`, `fact-check`, `legal`. A step not listed uses its agent's own model |
| Effort per step | none | `step=effort` pairs (`low`, `medium`, `high`, `xhigh`, `max`), such as `plan=high`. A step not listed runs at its usual effort |
| Preview page cap | 10 | The most pages a preview builds. The others wait for the full build |
| Legal pass | offer | At the end of a full build: `offer` it (the answer defaults to no), run it `always`, or `never` |
| Google reviews through Chrome | use | `use` reads the business's Google reviews in your browser when a browser tool such as Claude in Chrome is connected, `skip` leaves them out |

## What's in this repo

| Folder | Holds |
|---|---|
| `.claude-plugin/` | The plugin manifest |
| `commands/` | The slash commands: the instructions Claude follows. `rebuild-site` (start here) asks what you need, or whether to stop at a preview, and builds the rest of a preview from its folder; `preview-rebuild-site` is its yes without the question; `build-new-site` for a business with no site |
| `agents/` | The specialist agents: `photos`, `reviews`, `plan`, `components`, `write`, `build`, `fact-check`, and the optional `legal` pass |
| `workflows/` | `redesign-front` (the capture to the plan, for a preview or the full build), `carry-on-front` (a preview's full plan) and `make` (the components to the fact check, from a finished plan), which both fronts run inside them |
| `hooks/` | The hook that records each agent's token counts and times, for the estimate |
| `scripts/` | `new-project.mjs`, which starts a project from the template (`--update <folder>` brings an older project's tools up to date), the hook's script, and their tests and the workflow's (`node --test scripts/`). Every other tool lives in `template/scripts/`, so it shares the site's one install |
| `references/` | What the agents read during a run: the catalogue of checks, what a business's site may say in its country (`legal/`: Australia, the USA, the UK and the EU, each an index and a file a section), the style rules, how a step uses Chrome (`chrome.md`), and the snippet the reviews step runs in the browser. Licensed CC BY 4.0, except the snippet, which is MIT |
| `template/` | The starter project every redesigned site is built from: the component library, the capture tool, the checks and the docs (`template/docs/`) |

## The template

Every redesign starts as a copy of `template/`. It ships with a made-up business so it can be built and looked at:

```
cd template
npm install
npm run check        # lint, typecheck, build, links and repeated photos
npm run serve        # the built site at http://localhost:4400/, or the next free port; -- --open opens it
npm run launch-guide # LAUNCH.md: this site's going-live guide, step by step
```

A redesign replaces the example's content, photos and theme with the real business's own. The component library
stays as it is, so every site gets the same tested layout. See [template/docs/components.md](template/docs/components.md).

The first step of a redesign is capturing the original site, which already works on its own:

```
npm run capture -- https://example.com
```

It lists every address the site has, saves each page's words, images and documents, and finds the logo.
`npm run inventory` then lists what the site does: its forms, booking systems, downloads and contact details. See
[template/docs/capture.md](template/docs/capture.md).

`npm run checks` prints the catalogue one line a check, and `npm run checks -- <id>` prints one check in full with its
sources.

## About b2c-seo-website-builder

b2c-seo-website-builder is a free, open source Claude Code plugin for SEO website redesign. Give it a website's address
and it captures the site, plans a new one and builds it on your computer as a Next.js, React, Tailwind and TypeScript
project, with every SEO and UX change following a sourced check from a catalogue of 104. For a business with no site,
it works as a website builder that starts from the owner's answers. It is not a website cloner: it keeps the
business's content and facts and rebuilds the rest. It is made for service businesses first, and MIT licensed.

See the [roadmap](ROADMAP.md) for what comes next.

## Who makes this

Built by [FreeTheDesk](https://freethedesk.com.au), a web and SEO studio in Perth, Western Australia. It began as the
pipeline we use to rebuild sites for local businesses, and we opened it up so anyone running Claude Code can use it.
The plugin's page is at [freethedesk.com.au/b2c-seo-website-builder](https://www.freethedesk.com.au/b2c-seo-website-builder).
