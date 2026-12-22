# The profile audit's tools

What `commands/audit-gbp.md` and its agents use. Everything runs from the plugin's own folder (`<plugin>`): nothing
is copied into the audit's folder, and nothing needs `npm install`. The files each step writes: `profile-files.md`
and `rivals-files.md`.

## In Chrome

Snippets for the browser's JavaScript tool. Paste a file whole, once (comments and line breaks kept); it stores
itself in `www.google.com`'s `localStorage`, which every tab and step in this Chrome shares, and every later call is
the one line its header gives: `(0,eval)('(' + localStorage.getItem('gbp_<name>') + ')')('<mode>', ...)`, `<name>`
being `place`, `feed`, `panel` or `reviews`. A call that fails as "not a function" means it isn't stored, and one
that answers "unknown mode" that an older copy is: paste that file, then call again. (A copy stored before that answer
existed gives a wrong answer instead; the profile step pastes every file afresh each run, which replaces it.)
Each returns lines of text with `? = & @ %` written `<63> <61> <38> <64> <37>`: put them back when writing the
data files. A line over 900 characters comes in pieces: each piece after the first starts with `+> `, to be joined
to the line before with nothing between, the `+> ` taken off.

| Snippet | Reads |
|---|---|
| `place.js` | A Maps place page's own record: name, categories, address, phone, links, rating, count, pin, the Place ID, hours, attributes, services, the claim link, a manager's view and Google's notices (`json`); one line for a rival (`rival`); where a search landed (`where`); where the pictures' parts are on screen (`boxes`, `shots.md`). "No place record yet": wait 3 s and run it again |
| `feed.js` | A Maps results list: scrolls it (`start`), then its rows in order, sponsored rows apart (`read`); the results picture's region (`boxes`); the top unpaid rows' place records without opening them, each loaded in a hidden frame (`fetch`, run with `await`) |
| `panel.js` | The Search panel (`google.com/search?kgmid=<kg>&hl=en`): its rows, and the labelled ones from its text (`fields`), service areas, links, appointment links, social profiles, description, "Own this business?", a manager's view |
| `reviews.js` | The Reviews tab: loads them (`load`), opens each "More" (`more`), the figures (`read`), each review of 3 stars or fewer (`low`), the newest 10's ages (`newest`, run again until it gives them) |

## Scripts

Each answers `--help`. `<dir>` is the audit's folder, `gbp-audit/<business>/`.

| Script | Does |
|---|---|
| `node "<plugin>/scripts/site-nap.mjs" --dir <dir> <address>` | Reads the business's own site (8 pages at most): its phones, addresses, names, hours (its JSON-LD's apart, `hours_ld`), areas, socials, map place ids, how it asks for reviews. Writes `data/site.json` |
| `node "<plugin>/scripts/gbp-base.mjs" --dir <dir>` | Where the business is based (`profile-files.md`). Writes `data/base.json` and prints the `--centre` to search from |
| `node "<plugin>/scripts/gbp-urls.mjs" ...` | The Maps searches for the listing hunt and the rivals, centred on the city or the base; `--batch <tabId>` as a `browser_batch` list |
| `node "<plugin>/template/scripts/chrome-lock.mjs" ...` | The one lock on Chrome (`references/chrome.md`) |
| `node "<plugin>/template/scripts/services.mjs" --audit <dir>` | Drafts `data/services.json` (`profile-files.md`), best first with the reasons for each; `--check` checks the finished list |
| `node "<plugin>/scripts/gbp-checks.mjs" --dir <dir>` | The checks from the data files. Writes `data/checks.json`. `--trade` only prints each rival search kept, flagged (`flag "<search>": ... decide`) or left out; `--open` only prints, for the judge, the rows left to judge with the data each cites, the settled rows that need a fix, and each check's why and sources |
| `node "<plugin>/template/scripts/nearest-areas.mjs" --audit <dir>` | Ranks the suburbs in `data/area.json` by distance from the base (`--at <lat,lng>` above it), 20 at most. Writes `data/areas.json`. OpenStreetMap failing: exit 1, nothing ranked |
| `node "<plugin>/scripts/gbp-report.mjs" --dir <dir>` | Writes `report.html` (the issues only) and prints the chat's menu; `--show fixes`, `paste`, `steps` or `checked` prints a part. It puts the business's own review link on the reviews card. `--new-run`, at a run's start: an earlier run's report and set-up kept under their dates, its other files cleared. Its stylesheet and fonts are in `report/` (the fonts under the SIL Open Font License, `report/OFL.txt`) |
| `node "<plugin>/scripts/gbp-setup.mjs" --dir <dir>` | With no profile: writes `setup.html`, the profile to create, from `data/setup.json` (its shape: `--help`), and prints the chat's summary |

## Sources

Every check, its strength and its sources are in `references/catalogue.json` (`"audit": "gbp"`).
