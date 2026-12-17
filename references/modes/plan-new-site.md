# Plan: a new site

Told the run is a new site, there is no original. Plan the site from the competitors' structure and the business's
own facts.

- **Its sources** are what the business has said: in `capture/`, its answers (`answers.txt`), its Google profile
  (`gbp.txt`), its social pages and any old site. A page's `from` names each by its address, or a file by its name
  (`answers`, `gbp`). The rules on keeping an original's addresses and jobs apply only to an old site. The
  business's own photos have no `on:`: give a page any that fits it.
- **The competitors** are in `competitors/<name>/`, captured as a site is: read each one's `site-map.json`,
  `inventory.json` and the pages a customer opens first. They give structure only: the pages, what each covers, the
  questions customers ask, what a visitor can do. Never their words, claims or photos, nor their areas: the
  service area's `claimed` comes from the business's answers and profile.
- `"fromScratch": true`. `site` is the business's own domain, or `https://<name>.example/` until it has one, which
  `owner` says.
- **No logo:** the colours and the two faces are yours, to suit the trade. Draw the name as the logo
  (`npm run wordmark -- "<name>" --font "<heading face>" --colour <hex>`). It prints the mark's width to its height:
  over 6:1, draw it stacked as well (`--stack`, or `--stack 2` for two words on
  the large line; it writes `wordmark-stacked.png`). Look at what you drew, and name the one that fits as
  `brand.logo`. On a dark footer it gets a light copy (another `--out`) as `footer.logo`.
- **First, the questions.** Write the plan, then `questions.json`: only what the planned pages need that nothing the
  business has published says, each with why and, where it has them, its options. The services are a checklist of
  every service the competitors offer that the business may do. Hand back, before the shared files. `services.json`
  waits for the answers: until then `check:plan` names it missing, and that alone is fine.
- **Told the answers are in** (`capture/answers.txt`), finish the plan from them: the services ticked are the service
  pages, and `services.json` lists them, ranked by what the business says it does most and its profile's categories
  (the draft has little else to go on: write it from the answers, the profile and the competitors' searches); a part
  about the business with nothing to fill it is left out. Then write the shared files, their facts from
  the answers and the profiles beside them, not an inventory. The form is the short one, with any field the answers
  ask for.
- `learned`: a line for each choice the competitors taught, naming which of them do it ("All three have a page for
  each service").
