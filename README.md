# seo-website-redesign

Redesign any website from its URL. A Claude Code plugin that rebuilds the site in React and backs every SEO and UX change with a cited study. A business with no website gets a new one, built from its own answers and from what the local competitors that rank do.

> **Status: early development.** Every stage exists and has been run on one real site. Expect rough edges: it is not published, and the stages have not been tried on many kinds of site yet.

## What it does

You give it the address of an existing website. It reads that site, then builds a new version on your machine:

- **Same business, same facts.** Every claim about the business has to appear on the old site. Thin pages are filled with general explanation of the subject, which promises nothing about the business, and a fact-check pass enforces the line.
- **Better structure.** Pages, headings, titles, internal links and calls to action are rebuilt against a catalogue of checks.
- **Choices you can trace.** The plan names the checks each page follows, and each check lists the studies behind it and how strong the evidence is.
- **A real codebase.** The output is a Next.js, React, Tailwind and TypeScript project you can run locally, edit and host anywhere.

It works on any site you can open in a browser, whatever it was built with: WordPress, Wix, Squarespace or hand-written HTML.

**The first version is for service businesses:** trades, clinics, professional services and others that sell a service and want a call, a booking or an enquiry. A business that sells products online needs a different kind of site, which is on the [roadmap](ROADMAP.md).

## How this differs from a website cloner

A cloner copies a site as it is, layout problems and SEO problems included. This plugin keeps the content and the facts, and changes what the evidence says should change. If you want an identical copy of a site, use a cloner.

## The evidence

The checks come from a catalogue of 104 rules, in [references/catalogue.json](references/catalogue.json). Every rule lists its sources and is graded high, medium or low by the strength of the evidence behind it. Sources include Google's own Search documentation, published split tests (SearchPilot, Semrush), local search research (Sterling Sky, BrightLocal), and usability research (Nielsen Norman Group, Baymard Institute).

A grade is an honest label, not a promise. Many of the strongest studies were run on large sites, and results on a small site can differ. The plan names the checks each page rests on, so you can look up a choice's grade and decide what to keep.

## Usage

Start here, with your site's address:

```
/seo-website-redesign:preview https://example.com
```

Or with nothing: it asks whether you have a website to improve. If you don't, it builds you a new one (below).

With an address, it builds the site's main pages, and every other page says it isn't built yet. It ends with an estimate of the
full build's tokens and time, from what the preview used. To build the rest, give the redesign command the
preview's folder; it keeps the preview's work:

```
/seo-website-redesign:redesign /path/to/example-com
```

Or build the whole site in one go: `/seo-website-redesign:redesign https://example.com`.

Either makes a project folder and works through these stages in it:

| Stage | What it does |
|---|---|
| Capture | Lists every address, saves each page's words, images and documents, and finds the logo |
| Inventory | Lists what the site does: forms, booking systems, downloads, maps, contact details |
| Plan | Decides the new site's pages and addresses, the redirects, where every form and download ends up, and the brand direction. A check fails a plan that loses a page or a job |
| Foundation | Writes what every page shares: the business's facts, the menu and footer, the theme and fonts |
| Write | Writes the pages from the business's own words, several writers at once |
| Build and look | Builds the site, runs the checks, then looks at the pages on a phone and a desktop and fixes what it sees |
| Fact check | Ties every claim on the new site to the original's words. A check fails any quote it cannot find |
| Hand-over | Tells you what the business must confirm, the decisions the plan made, what is not done, and the redirects for the host |
| Legal pass (optional) | Offered at the end of a full build, and skipped unless you say yes. Works out which laws in the business's country reach its site, reads them that day from official sources, and lists concerns by number: the rule's exact words, a suggested change and the source. You pick which to apply. Not legal advice: it never says a site complies |

Nothing is published or put live: the result is a folder on your machine. The command name may change before release.

For the estimate, a hook records each of the plugin's agents' token counts and times in the project folder
(`run.json`, `run-agents.jsonl`). It reads only those figures from Claude Code's transcripts, and nothing leaves your
machine.

### A new site, for a business with none

```
/seo-website-redesign:new-site
```

goes straight there. It takes five steps: a few questions (have your logo and photos in one folder); three local
competitors that rank on Google for what you do, found in your own Chrome (Claude in Chrome), for you to approve; the
questions the planned pages need, mostly boxes to tick; a preview to review; and the full build. Every fact on the
site is one the business gave or has published (its answers, its Google profile, its social pages). The competitors
shape which pages there are and what each covers; none of their words, claims or photos are used. With no logo, the
name is drawn as a wordmark.

## Install

Not published yet.

## What's in this repo

| Folder | Holds |
|---|---|
| `.claude-plugin/` | The plugin manifest |
| `commands/` | The slash commands: the instructions Claude follows. `redesign` for a whole site, `preview` for its main pages (start here), `new-site` for a business with no site |
| `agents/` | The specialist agents: `photos`, `plan`, `foundation`, `write`, `build`, `fact-check`, and the optional `legal` pass |
| `hooks/` | The hook that records each agent's token counts and times, for the estimate |
| `scripts/` | `new-project.mjs`, which starts a project from the template (`--update <folder>` brings an older project's tools up to date), and the hook's script. Every other tool lives in `template/scripts/`, so it shares the site's one install |
| `references/` | What the agents read during a run: the catalogue of checks, what a business's site may say in its country (`legal/`: Australia, the USA, the UK and the EU) and the style rules. Licensed CC BY 4.0 |
| `template/` | The starter project every redesigned site is built from: the component library, the capture tool, the checks and the docs (`template/docs/`) |

## The template

Every redesign starts as a copy of `template/`. It ships with a made-up business so it can be built and looked at:

```
cd template
npm install
npm run check        # lint, typecheck, build, links and repeated photos
npm run serve        # the built site at http://localhost:4400/
```

A redesign replaces the example's content, photos and theme with the real business's own. The component library stays as it is, so every site gets the same tested layout. See [template/docs/components.md](template/docs/components.md).

The first step of a redesign is capturing the original site, which already works on its own:

```
npm run capture -- https://example.com
```

It lists every address the site has, saves each page's words, images and documents, and finds the logo. `npm run inventory` then lists what the site does: its forms, booking systems, downloads and contact details. See [template/docs/capture.md](template/docs/capture.md).

`npm run checks` prints the catalogue one line a check, and `npm run checks -- <id>` prints one check in full with its sources.

## Roadmap

See [ROADMAP.md](ROADMAP.md).

## Who makes this

Built by [FreeTheDesk](https://freethedesk.com.au), a web and SEO studio in Perth, Western Australia. It began as the pipeline we use to rebuild sites for local businesses.
