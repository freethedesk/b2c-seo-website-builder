// Loads and reads a Google Maps place's reviews on its Reviews tab (hl=en), for the profile step (agents/profile.md).
// The first time in a step, paste this whole file with javascript_tool on any www.google.com page (its last line only
// stores it); it stores itself as localStorage.gbp_reviews, and every later call is one line:
//   (0,eval)('(' + localStorage.getItem('gbp_reviews') + ')')('load', 35)  scroll until 35 reviews (the count) are loaded
//   (0,eval)('(' + localStorage.getItem('gbp_reviews') + ')')('status')    how far loading got
//   (0,eval)('(' + localStorage.getItem('gbp_reviews') + ')')('more')      open every "More" (after loading)
//   (0,eval)('(' + localStorage.getItem('gbp_reviews') + ')')('read')      the figures, a "key": value line each
//   (0,eval)('(' + localStorage.getItem('gbp_reviews') + ')')('low', 0)    the reviews of 3 stars or fewer, a JSON line each
//   (0,eval)('(' + localStorage.getItem('gbp_reviews') + ')')('newest')    sorts by newest and gives the newest 10's ages
// 'newest' takes two or three calls: it opens the sort menu, clicks "Newest" (wait 3 s), then returns the ages. Maps
// never marks the chosen item (aria-checked stays "false"), so the snippet remembers its own click on this page, and
// also takes the page's "sorted from newest" wording; a list empty after the sort is scrolled once (run it again).
// A line over 900 characters comes back in pieces: each piece after the first starts with "+> " (three characters);
// join it to the line before with nothing between, after taking off the "+> ".
// Open the Reviews tab first with a real click (find, then a left click: a JS .click() on the tab does nothing), and
// check it is selected. Use a tab of your own, in front: a background Maps tab loads the record but renders no list.
// 'load' returns at once: wait in separate calls (browser_batch waits are 10 s at most), then 'status'. It scrolls every
// .m6QErb that overflows, up 400 px then to the bottom (a scroll to a bottom it already sits at loads nothing), every
// 0.8 s, until the count is reached, 40 ticks pass with no growth, or 400 ticks (about 560 reviews in 2.5 min).
// 'read' parses each review once (by data-review-id): stars, its age as Google labels it ("3 months ago"; "Edited ..."
// counted apart), text (the owner's reply is never taken for the review's), the owner's reply, its age and text. It
// counts what the checks need: stars, replies, replies to 3 stars or fewer, the newest age, reviews in about the last 90
// days, replies that are the same word for word, replies greeting another name than the reviewer's, reviews that
// mention a reward, the names and words most repeated across the positive reviews, and Google's review topics (the chips
// over the list, "topics": [[topic, count]]). Reviewer names come back only
// in 'low', to find the review again. Output: ? = & @ % come back as <63> <61> <38> <64> <37>: put them back when
// writing the file. Parsed rows stay in window.__gbpReviews.rows.
(function gbpReviews(MODE, ARG) {
  try { localStorage.setItem('gbp_reviews', gbpReviews.toString()); } catch (e) {}
  if (!MODE) return 'stored as localStorage.gbp_reviews';
  var enc = function (s) { return String(s).replace(/[?=&@%]/g, function (c) { return '<' + c.charCodeAt(0) + '>'; }); };
  // javascript_tool cuts a returned line past about 1,000 characters: a longer line goes in 900-character pieces.
  var pieces = function (lines) {
    var out = [];
    lines.forEach(function (l) {
      l = String(l);
      for (var at = 0, first = true; first || at < l.length; first = false) {
        var end = Math.min(l.length, at + 900);
        if (end < l.length && /[\uDC00-\uDFFF]/.test(l.charAt(end))) end--;
        out.push((first ? '' : '+> ') + l.slice(at, end));
        at = end;
      }
    });
    return out;
  };
  var R = window.__gbpReviews = window.__gbpReviews || {ticks: 0, ids: 0, target: null, still: 0, done: false};
  var count = function () {
    var ids = {};
    document.querySelectorAll('[data-review-id]').forEach(function (e) { ids[e.getAttribute('data-review-id')] = 1; });
    return Object.keys(ids).length;
  };
  // "a month ago", "3 weeks ago", "Edited 2 years ago": days, roughly (a month 30, a year 365).
  var days = function (label) {
    var m = /(a|an|\d+)\s+(minute|hour|day|week|month|year)s?\s+ago/i.exec(label || '');
    if (!m) return null;
    var n = /^an?$/i.test(m[1]) ? 1 : Number(m[1]);
    return Math.round(n * {minute: 0, hour: 0, day: 1, week: 7, month: 30, year: 365}[m[2].toLowerCase()]);
  };
  if (MODE === 'load') {
    clearInterval(R.timer);
    R.ticks = 0; R.still = 0; R.done = false; R.target = ARG || null; R.ids = count();
    R.timer = setInterval(function () {
      var last = document.querySelectorAll('[data-review-id]');
      if (last.length) last[last.length - 1].scrollIntoView({block: 'end'});
      document.querySelectorAll('.m6QErb').forEach(function (e) {
        if (e.scrollHeight > e.clientHeight + 50) {
          e.scrollTop = e.scrollHeight - e.clientHeight - 400;
          setTimeout(function () { e.scrollTop = e.scrollHeight; e.dispatchEvent(new Event('scroll')); }, 300);
        }
      });
      var n = count();
      R.still = n > R.ids ? 0 : R.still + 1;
      R.ids = n; R.ticks++;
      if ((R.target && n >= R.target) || R.still >= 40 || R.ticks >= 400) { R.done = true; clearInterval(R.timer); }
    }, 800);
    return 'started at ' + R.ids + ' reviews' + (R.target ? ' of ' + R.target : '');
  }
  if (MODE === 'status') {
    return 'reviews loaded ' + count() + (R.target ? ' of ' + R.target : '') + '; ticks ' + R.ticks + '; done ' + R.done +
      (R.done && R.still >= 40 ? ' (stalled: no growth for 40 ticks)' : '') + '; visibility ' + document.visibilityState;
  }
  if (MODE === 'more') {
    var c = 0;
    document.querySelectorAll('button').forEach(function (b) {
      var l = b.getAttribute('aria-label') || '';
      if ((/^See more$/i.test(l) || /^More$/.test((b.innerText || '').trim())) && b.closest('[data-review-id]')) { b.click(); c++; }
    });
    return 'opened ' + c;
  }
  if (MODE === 'newest') {
    // Sort by newest, then the newest 10's ages: a rival's pace, without loading all its reviews. Returns at once
    // while the menu opens or the sort applies: run it again.
    var page = (decodeURIComponent(location.href).match(/1s(0x[0-9a-f]+:0x[0-9a-f]+)/) || [])[1] || location.pathname;
    var item = Array.prototype.find.call(document.querySelectorAll('[role="menuitemradio"]'), function (x) { return /newest/i.test(x.textContent); });
    var sortBtn = document.querySelector('button[aria-label*="sort" i], button[data-value="Sort"]');
    var sorted = R.newestOn === page || (item && item.getAttribute('aria-checked') === 'true') ||
      /sorted (from )?newest/i.test((sortBtn && (sortBtn.getAttribute('aria-label') + ' ' + sortBtn.innerText)) || '');
    if (!sorted) {
      if (!item) {
        if (!sortBtn) return 'no sort button: open the Reviews tab first';
        sortBtn.click();
        return 'sort menu opened: run newest again';
      }
      item.click();
      R.newestOn = page; R.emptyTries = 0;
      return 'sorted by newest: wait 3 s and run newest again';
    }
    var ages = [];
    document.querySelectorAll('div[data-review-id]').forEach(function (e) {
      var a = e.querySelector('.rsqaWe');
      var id = e.getAttribute('data-review-id');
      if (a && ages.length < 10 && !ages.some(function (x) { return x.id === id; })) ages.push({id: id, age: a.innerText.trim()});
    });
    if (!ages.length) {
      // A long profile's list can stay empty after the sort until the panel scrolls.
      R.emptyTries = (R.emptyTries || 0) + 1;
      if (R.emptyTries > 3) return 'sorted, but no reviews listed after 3 scrolls: read the tab on screen';
      document.querySelectorAll('.m6QErb').forEach(function (e) { if (e.scrollHeight > e.clientHeight + 50) { e.scrollTop += 600; e.dispatchEvent(new Event('scroll')); } });
      return 'sorted, but the list is empty: scrolled it; wait 2 s and run newest again';
    }
    var d = ages.map(function (x) { return days(x.age); }).filter(function (x) { return x !== null; });
    var inOrder = d.every(function (x, i) { return !i || x >= d[i - 1]; });
    return pieces([enc(JSON.stringify({newest: ages.map(function (x) { return x.age; }), in_90_days_of_10: d.filter(function (x) { return x <= 90; }).length, in_order: inOrder}))]);
  }
  var seen = {}, rows = [];
  var nodes = document.querySelectorAll('div.jftiEf[data-review-id]');
  if (!nodes.length) nodes = document.querySelectorAll('div[data-review-id][aria-label]');
  nodes.forEach(function (e) {
    var id = e.getAttribute('data-review-id');
    var ageEl = e.querySelector('.rsqaWe');
    if (seen[id] || !ageEl) return;
    seen[id] = 1;
    var all = e.innerText || '';
    var st = e.querySelector('[role=img][aria-label*="star"]');
    var replyEl = e.querySelector('.CDe7pd');
    var ri = all.indexOf('Response from the owner');
    var text = '';
    Array.prototype.some.call(e.querySelectorAll('.wiI7pd'), function (w) {
      if (replyEl && replyEl.contains(w)) return false;
      if (!replyEl && ri >= 0 && all.indexOf(w.innerText.slice(0, 30)) > ri) return false;
      text = w.innerText.trim(); return true;
    });
    var reply = !!(replyEl || ri >= 0);
    var replyAll = replyEl ? replyEl.innerText : (ri >= 0 ? all.slice(ri) : '');
    var replyAge = reply ? ((replyAll.match(/Response from the owner\s*([^\n]+)/) || [])[1] || '').trim() : null;
    var replyText = reply ? ((replyEl && replyEl.querySelector('.wiI7pd')) ? replyEl.querySelector('.wiI7pd').innerText : replyAll.split('\n').slice(2).join(' ')).trim() : '';
    var name = (e.getAttribute('aria-label') || (e.querySelector('.d4r55') || {}).innerText || '').trim();
    var greet = (replyText.match(/^\s*(?:Hi|Hey|Hello|Dear|Thanks|Thank you(?: so much)?|Thankyou)[\s,!]+([A-Z][a-z]+)/) || [])[1];
    var slip = !!(greet && name && !/^(For|So|You|Very|Again|Everyone|All|Team|Guys|We|Our|It|This|Its)$/.test(greet) &&
                  name.split(/\s+/)[0].toLowerCase() !== greet.toLowerCase());
    var age = ageEl.innerText.trim();
    rows.push({i: rows.length, name: name, stars: st ? parseInt(st.getAttribute('aria-label'), 10) : null, age: age, days: days(age),
               edited: /^Edited/i.test(age), text: text, reply: reply, reply_age: replyAge, reply_days: days(replyAge),
               reply_text: replyText, slip: slip});
  });
  R.rows = rows;
  if (MODE === 'low') {
    var pick = rows.filter(function (r) { return r.stars != null && r.stars <= 3; }).slice(+ARG || 0);
    var out = [], size = 0, k = 0;
    for (; k < pick.length && (size < 7500 || !out.length); k++) {
      var r = pick[k];
      var l = enc(JSON.stringify({i: r.i, name: r.name, stars: r.stars, age: r.age, days: r.days, edited: r.edited, text: r.text,
        reply: r.reply ? {age: r.reply_age, days: r.reply_days, text: r.reply_text} : null}));
      out.push(l); size += l.length;
    }
    if (k < pick.length) out.push('more: low again from ' + ((+ARG || 0) + k));
    return out.length ? pieces(out) : ['no reviews of 3 stars or fewer among the ' + rows.length + ' parsed'];
  }
  var tally = {};
  rows.forEach(function (r) { tally[r.stars] = (tally[r.stars] || 0) + 1; });
  var norm = function (s) { return s.toLowerCase().replace(/\s+/g, ' ').replace(/[^\w ]/g, '').trim(); };
  var same = {};
  rows.forEach(function (r) { if (r.reply_text && r.reply_text.length > 20) { var k = norm(r.reply_text); same[k] = same[k] || {text: r.reply_text.slice(0, 120), count: 0, low: 0}; same[k].count++; if (r.stars <= 3) same[k].low++; } });
  var REWARD = /\b(discount|voucher|gift ?card|free (gift|service|coffee|drink)|prize|draw|giveaway|in return for|for (a|my|our) review|% off|cash ?back|reward)/i;
  var STOP = /^(the|and|for|with|they|them|their|this|that|were|was|have|had|very|would|from|will|again|just|what|when|there|your|our|you|are|all|but|not|out|did|get|got|been|great|good|highly|recommend|recommended|service|thanks|thank|really|work|job|done|time|also|which|who|made|make|about|could|one|after|even|well|would)$/;
  var positive = rows.filter(function (r) { return r.stars >= 4 && r.text; });
  var words = {}, names = {};
  positive.forEach(function (r) {
    var w = {}, n = {};
    r.text.split(/[^A-Za-z']+/).forEach(function (t, j, arr) {
      if (t.length < 4) return;
      if (/^[A-Z][a-z]+$/.test(t) && j > 0 && !/[.!?]\s*$/.test(arr[j - 1] || '')) n[t] = 1;
      var lw = t.toLowerCase();
      if (!STOP.test(lw)) w[lw] = 1;
    });
    Object.keys(w).forEach(function (k) { words[k] = (words[k] || 0) + 1; });
    Object.keys(n).forEach(function (k) { names[k] = (names[k] || 0) + 1; });
  });
  // Google's review topics, the chips over the list ("hot water, mentioned in 12 reviews"): what customers say they
  // hired the business for. [] where the tab shows none or Google's markup has changed.
  var topics = function () {
    var out = [], seen = {};
    document.querySelectorAll('button[aria-label], [role="radio"][aria-label]').forEach(function (b) {
      var m = /^(.+?),\s*mentioned in ([\d,]+) reviews?$/i.exec((b.getAttribute('aria-label') || '').trim());
      if (m && !seen[m[1].toLowerCase()]) { seen[m[1].toLowerCase()] = 1; out.push([m[1].trim(), parseInt(m[2].replace(/,/g, ''), 10)]); }
    });
    return out.slice(0, 20);
  };
  var top = function (o) { return Object.keys(o).map(function (k) { return [k, o[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 8); };
  var dated = rows.filter(function (r) { return r.days !== null; });
  var record = {
    parsed: rows.length,
    loaded: count(),
    stars: tally,
    page_star_split: Array.prototype.map.call(document.querySelectorAll('[aria-label*=" stars, "]'), function (e) { return e.getAttribute('aria-label'); }).filter(function (l) { return /^\d stars?, [\d,]+ reviews?$/.test(l); }),
    with_text: rows.filter(function (r) { return r.text; }).length,
    replied: rows.filter(function (r) { return r.reply; }).length,
    low: rows.filter(function (r) { return r.stars <= 3; }).length,
    low_replied: rows.filter(function (r) { return r.stars <= 3 && r.reply; }).length,
    low_past_year_unanswered: rows.filter(function (r) { return r.stars <= 3 && !r.reply && r.days !== null && r.days <= 365; }).length,
    newest_days: dated.length ? Math.min.apply(null, dated.map(function (r) { return r.days; })) : null,
    in_90_days: dated.filter(function (r) { return r.days <= 90; }).length,
    identical_replies: Object.keys(same).map(function (k) { return same[k]; }).filter(function (x) { return x.count > 1; }).sort(function (a, b) { return b.count - a.count; }).slice(0, 5),
    reply_slips: rows.filter(function (r) { return r.slip; }).map(function (r) { return r.i; }),
    reward_mentions: rows.filter(function (r) { return REWARD.test(r.text); }).slice(0, 8).map(function (r) {
      var m = REWARD.exec(r.text); var at = m ? m.index : 0;
      return {i: r.i, stars: r.stars, age: r.age, words: r.text.slice(Math.max(0, at - 60), at + 60)};
    }),
    positive_with_text: positive.length,
    names_repeated: top(names),
    words_repeated: top(words),
    topics: topics(),
  };
  return pieces(Object.keys(record).map(function (k) { return enc(JSON.stringify(k) + ': ' + JSON.stringify(record[k])); }));
})();
