// The newest Google reviews of a place, read from Google Maps for the reviews step (agents/reviews.md). Open the
// place on Google Maps in English (`hl=en`) and click its Reviews tab, then run this file's whole text with the
// browser's JavaScript tool. It sorts the reviews by newest, scrolls the panel until WANT are loaded or no more come,
// opens each "More", and returns { sorted, loaded, blank, reviews: [{ name, date, stars, text, cut }] } as JSON.
// `cut`: the text still ends in "…". `blank`: reviews read without a name, a date or stars. Google changes its
// page often: where it finds no reviews, or can read nothing of them, it throws and says so.
await (async () => {
  const WANT = 60;
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const changed = "Google's page has changed: read the reviews with the page-text tool instead, and say so in your hand-back.";
  // Google marks a review and its buttons with data-review-id: a review's card is the outermost.
  const cards = () => [...new Map([...document.querySelectorAll('[data-review-id]')]
    .filter((el) => !el.parentElement?.closest('[data-review-id]'))
    .map((el) => [el.getAttribute('data-review-id'), el])).values()];

  const tab = document.querySelector('[role="tab"][aria-selected="true"]');
  if (tab && !/review/i.test(`${tab.textContent} ${tab.getAttribute('aria-label')}`)) throw new Error('reviews-extract: the Reviews tab is not open. Open it and run this again.');
  if (!cards().length) throw new Error(`reviews-extract: no reviews panel found. Open the place's Reviews tab on Google Maps and run this again. If it is open, ${changed}`);
  document.querySelector('button[aria-label*="sort" i], button[data-value="Sort"]')?.click();
  await sleep(1000);
  const newest = [...document.querySelectorAll('[role="menuitemradio"]')].find((item) => /newest/i.test(item.textContent));
  newest?.click();
  await sleep(newest ? 2500 : 0);
  for (let wait = 0; wait < 10 && !cards().length; wait++) await sleep(500);

  let pane = cards()[0]?.parentElement;
  if (!pane) throw new Error(`reviews-extract: the reviews did not come back after sorting by newest. Run this again. If they still don't, ${changed}`);
  while (pane && !(pane.scrollHeight > pane.clientHeight + 10 && /auto|scroll/.test(getComputedStyle(pane).overflowY))) pane = pane.parentElement;
  // No pane that scrolls: every review is on the screen already.
  for (let last = 0, still = 0, round = 0; pane && cards().length < WANT && still < 3 && round < 20; round++) {
    pane.scrollTop = pane.scrollHeight;
    await sleep(1500);
    still = cards().length === last ? still + 1 : 0;
    last = cards().length;
  }

  for (const button of document.querySelectorAll('[data-review-id] button')) {
    if (/^(see )?more$/i.test(button.textContent.trim()) || /^see more$/i.test(button.getAttribute('aria-label') ?? '')) button.click();
  }
  await sleep(1000);

  const ago = /^(edited )?(a|an|\d+) (minute|hour|day|week|month|year)s? ago\b/i;
  const reviews = cards().slice(0, WANT).map((card) => {
    const all = (selector) => [...card.querySelectorAll(selector)];
    // The owner's reply has a text of its own: never the review's.
    const reply = all('div, span').find((el) => /^response from the owner/i.test(el.textContent.trim()));
    const text = (all('.wiI7pd').find((el) => !reply?.contains(el))?.innerText ?? '').trim();
    const stars = all('[role="img"][aria-label]').map((el) => el.getAttribute('aria-label')).find((label) => /star/i.test(label));
    return {
      name: (card.querySelector('.d4r55')?.textContent || card.getAttribute('aria-label') || '').trim(),
      date: (card.querySelector('.rsqaWe')?.textContent || all('span').map((el) => el.textContent.trim()).find((words) => ago.test(words)) || '').trim(),
      stars: Number(/\d/.exec(stars ?? '')?.[0]) || null,
      text,
      cut: /…$/.test(text),
    };
  });
  const blank = reviews.filter((review) => !review.name || !review.date || !review.stars).length;
  if (blank === reviews.length) throw new Error(`reviews-extract: found ${reviews.length} reviews, but no name, date or stars in any. ${changed}`);
  return JSON.stringify({ sorted: Boolean(newest), loaded: cards().length, blank, reviews });
})();
