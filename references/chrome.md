# Using Chrome

A step that uses the person's Chrome (Claude in Chrome) holds this machine's one lock on it from its first browser
call to its hand-back. Run each command from the project folder. `npm run -s chrome -- --help` says
more.

Outside a project (the profile audit), run `node "<plugin>/template/scripts/chrome-lock.mjs"` in place of
`npm run -s chrome --`, with the same words after it, `<plugin>` being the plugin's folder your step is given. It is
the same lock.

`<id>` is your step and the project folder's name, such as `reviews-example-com`.

1. **Take the lock** before your first browser call: `npm run -s chrome -- take --wait --holder <id>`.
   - `held`: it is yours.
   - `waiting`: another step has Chrome. Run the same command again at once, as often as it says so: a place not claimed
     for 3 minutes is lost.
   - `refused`: Google blocked this machine lately. Don't use Chrome: do what your step says for a block.
2. **Renew it** every 5 minutes or so while you work: `npm run -s chrome -- renew --holder <id>`. Where `renew` says
   `not held`, take it again before your next browser call.
3. **Use the Chrome in use**, or the one the person (or your caller, for them) names. A named one that isn't connected:
   use the one in use, and say so in your notes and hand-back. Otherwise select no other browser. The extension can
   reconnect mid-run and move the session to another browser: after any reconnect or browser error, check the
   selected browser is still the one you started with, select it again if not, and say so. Open a tab of your own,
   pass its `tabId` to every browser call, and close only that tab. Never touch the person's other tabs.
   Where that Chrome is signed in to Google as a manager of the business's profile, Google shows the owner's view
   ("You manage this Business Profile", "Edit profile"), which differs from a customer's: say so in what you write.
4. **Pace Google's result pages.** Before each search results page:
   `npm run -s chrome -- pace --where "<the search>"`. `go`: open it now. `pause`: not before the time it gives; run
   `pace` again then, or carry on without searching where your step allows. A search with quotes or an operator
   (`site:`, `-site:`, `inurl:`) counts as two pages. Google Maps pages need no pace.
5. **A block** is a CAPTCHA, an "unusual traffic" page, or Google's bare 403. Never solve one or answer it, and never
   sign in. Stop using Google at once, run `npm run -s chrome -- blocked --holder <id>` (it releases your lock), close
   your tab, and do what your step says for a block. Say so in your hand-back: no Google page loads on this machine
   for 90 minutes or more.
6. **Release the lock** before you hand back, whatever happened: close your tab, then
   `npm run -s chrome -- release --holder <id>`.

With no browser tool, you need no lock: do what your step says.
