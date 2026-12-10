// The newest Google reviews of a place, read from Google Maps for the reviews step (agents/reviews.md). Open the
// place on Google Maps in English (`hl=en`) and click its Reviews tab, then run this file's whole text with the
// browser's JavaScript tool. It sorts the reviews by newest, scrolls the panel until WANT are loaded or no more come,
// opens each "More", and waits until no text ends in "…" (10 seconds at most).
//
// The JavaScript tool returns only about 1,000 characters, so the reviews stay on the page, in `window.reviewsRead`
// ({ sorted, loaded, blank, reviews: [{ name, date, stars, text, cut }], part(k) }), and it returns a summary:
// { sorted, loaded, read, blank, cut, fiveStar, parts, stars }. `cut`: how many texts still end in "…". `blank`:
// reviews read without a name, a date or stars. `stars`: each review's stars, newest first. Then read the five-star
// reviews with text with `window.reviewsRead.part(1)`, part(2) and so on up to `parts`: plain text, under 800
// characters each. A long review runs on into the next part: join the two exactly. Google changes its page often:
// where it finds no reviews, or can read nothing of them, it throws and says so.
await (async () => {
  const WANT = 60;
  const PART = 800;
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const changed = "Google's page has changed: read the reviews with the page-text tool instead, and say so in your hand-back.";
  // Google marks a review and its buttons with data-review-id: a review's card is the outermost.
  const cards = () => [...new Map([...document.querySelectorAll('[data-review-id]')]
    .filter((el) => !el.parentElement?.closest('[data-review-id]'))
    .map((el) => [el.getAttribute('data-review-id'), el])).values()];
  // The owner's reply has a text of its own: never the review's.
  const textOf = (card) => {
    const all = [...card.querySelectorAll('div, span')];
    const reply = all.find((el) => /^response from the owner/i.test(el.textContent.trim()));
    return ([...card.querySelectorAll('.wiI7pd')].find((el) => !reply?.contains(el))?.innerText ?? '').trim();
  };
  const isMore = (button) => /^(see )?more$/i.test(button.textContent.trim()) || /^see more$/i.test(button.getAttribute('aria-label') ?? '');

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

  // A "More" opens its review's whole text a moment later. Read again until no text ends in "…", clicking a "More"
  // still shown once its last click is 3 seconds old.
  const clicked = new Map();
  for (let waited = 0; waited <= 10000; waited += 500) {
    const open = cards().slice(0, WANT).filter((card) => /…$/.test(textOf(card)));
    if (!open.length) break;
    for (const button of open.flatMap((card) => [...card.querySelectorAll('button')].filter(isMore))) {
      if (waited - (clicked.get(button) ?? -Infinity) < 3000) continue;
      clicked.set(button, waited);
      button.click();
    }
    await sleep(500);
  }

  const ago = /^(edited )?(a|an|\d+) (minute|hour|day|week|month|year)s? ago\b/i;
  const reviews = cards().slice(0, WANT).map((card) => {
    const all = (selector) => [...card.querySelectorAll(selector)];
    const text = textOf(card);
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

  // The five-star reviews with text, numbered as read (newest first), in parts the tool returns whole.
  const parts = [];
  let part = '';
  reviews.forEach((review, at) => {
    if (review.stars !== 5 || !review.text) return;
    let block = `#${at + 1} | ${review.name} | ${review.date}${review.cut ? ' | cut' : ''}\n${review.text}\n\n`;
    if (part.length + block.length > PART) {
      if (part) parts.push(part);
      part = '';
    }
    while (block.length > PART) {
      parts.push(`${block.slice(0, PART)}\n[runs on in the next part]`);
      block = block.slice(PART);
    }
    part += block;
  });
  if (part) parts.push(part);
  window.reviewsRead = {
    sorted: Boolean(newest),
    loaded: cards().length,
    blank,
    reviews,
    part: (k) => (parts[k - 1] === undefined ? `no part ${k}: there are ${parts.length}` : `part ${k} of ${parts.length}\n${parts[k - 1]}`),
  };
  return JSON.stringify({
    sorted: Boolean(newest),
    loaded: cards().length,
    read: reviews.length,
    blank,
    cut: reviews.filter((review) => review.cut).length,
    fiveStar: reviews.filter((review) => review.stars === 5 && review.text).length,
    parts: parts.length,
    stars: reviews.map((review) => review.stars ?? '-').join(' '),
  });
})();
