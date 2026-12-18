# Plan: carrying on from a preview

Told the run carries on from a preview, extend the preview's plan (`plan-preview.json`) into the full plan, by the
rules of your instructions. Don't start again.

- Keep the brand, the built pages' entries, the jobs, `services.json`, `pinned` and `navServices`. Drop `preview`.
  Mark each page the preview built `"carried": true`. Where the preview stopped `navServices` short, it lists the
  top five services' pages now. A preview made before `services.json` has none: make it as your instructions say,
  ranked so its top services are the preview's `pinned` and `navServices` where those still hold.
- Make each stub a full page entry, or a redirect with its reason. Read each stub's sources now.
- Plan what the preview left, by those rules: the redirects, each group's `plan` (and `redirectTo`), and any
  service the preview's gap missed.
- Change any carried page the full site needs changed: give it `revise`, saying what to change. A hub that names
  pages without a link needs it, as do the home page's cards and picker where new pages belong, and any page that
  links a stub now redirected. A preview made before the service-area rule (a `service-area` block or a long list
  of suburbs off the original's own areas page) needs it too: plan `serviceArea`, and say what to change.
- The jobs still point at the right entries. A new entry is at the end of its
  list and needs a job of its own.
- `writerBatches` hold the new and revised pages only.
- The person's changes to the preview, where they gave any, are in `capture/answers.txt`, under the review's
  question. Make each. Every built page a change touches, named or not, gets a `revise` saying what to change; a
  change to the look or the shared parts is made in the shared files. A change you can't or won't make goes in
  `risks`, with why. Their words ask for changes and are not copy: a fact in them is cited as `answers`, and a change
  that needs a fact nothing in `capture/` gives isn't made.
- The facts, the theme and the fonts are settled, but for those changes: `npm run foundation` leaves every shared
  file as it is, and names the pages `data.ts` and `related.ts` leave out. Add them to the menu, the footer and
  `related.ts`, and give the reviews about new service pages their `about`. A preview with no privacy page gets one
  now, and `business.ts` its `privacy`.
