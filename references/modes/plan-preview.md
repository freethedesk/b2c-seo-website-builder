# Plan: a preview

Told the run is a preview, plan only what it builds, with `"preview": true`: its main pages in full, and every other
page as a stub, a page at its address that says it isn't built yet. Every one-off page the full site will have is one
or the other, the service gap's new pages too (in `serviceGap`, as in a full build). The rest is the full build's:
the redirects and the groups' plans.

- **Built:** the home page; the contact page; the page about the business; the services page, where the site has
  one; every other page the original menu's top level names; the `pinned` and `navServices` pages; and every page
  the new home page's blocks link to. No more than your instructions allow a preview: where that is too many, keep
  the pages a customer opens first. Legal pages are stubs, the privacy page too.
- **A stub** is `{ "path", "kind", "from", "name", "stub": true }`: its `name` is what a menu would call it. Every
  one-off page the capture saved that is neither built nor folded into a built page is one, a draft or a duplicate
  too. A new page's stub may leave `from` out.
- **Read less.** Read the home page, the pages its menu names and the inventory's list of pages. Read another
  page only to decide what it is, or whether it is built.
- **Groups** are `{ "id", "decision" }`, the capture's decision. A group's saved pages are stubs. In a group of 60 pages or fewer the pages never saved are stubs too, named as the hub names them. A
  larger group's other pages are named without a link.
- A built page's `cards` and `picker`, the menu and `related.ts` name built pages only (the draft's do): a stub is a
  link in the text, and the footer may link one. A review's `about` may name a stub. Nothing links the original
  site.
- `writerBatches` holds the built pages only, about six a batch.
- `services.json` lists every service, stubs' too. Where the page cap can't build the top five services' pages,
  `navServices` may stop short, the top ones in order, the pinned at least.
