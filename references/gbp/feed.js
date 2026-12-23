// Loads and reads a Google Maps results feed, for the profile step (agents/profile.md): a service searched from the
// business's base, for its rivals, or a trade at an address, in the listing hunt. Paste this whole file once a step
// on any www.google.com page; it stores itself as localStorage.gbp_feed, and every later call is one line:
//   (0,eval)('(' + localStorage.getItem('gbp_feed') + ')')('start')                    scroll the feed ~16 s, in the page
//   (0,eval)('(' + localStorage.getItem('gbp_feed') + ')')('read', 'harbour\\s*plumb')  rows so far, and the business's place
//   (0,eval)('(' + localStorage.getItem('gbp_feed') + ')')('read', 'harbour', 60)      the rows from 60 on
//   (0,eval)('(' + localStorage.getItem('gbp_feed') + ')')('boxes')                    the results picture's region
//   await (0,eval)('(' + localStorage.getItem('gbp_feed') + ')')('fetch', 'harbour')  the top 5 unpaid rows' records
// 'boxes' stops the scroll, scrolls the list back to its first unpaid row, and gives computer zoom's region [x0, y0,
// x1, y1] for it and the 3 below, each row's too, in the window's pixels; ('boxes', '', <width>) scales them to the
// frame a screenshot reported where it isn't the window's.
// 'fetch' (needs place.js stored, and 'read' first) reads the top unpaid rows' place records without opening them, the
// business (its pattern) left out, ('fetch', 'harbour', 3) the top 3: each place page loads in a hidden frame on this
// page, one after another with a pause, and place.js 'rival' reads it there. A plain fetch() of a place page has no
// record: Maps sends it later, packed. A line a rival: "<position>. " and its 'rival' line, or "<position>. MANUAL
// <name> <ftid>: <why>", that one to open and read by hand. "STOP" (a consent or other page in the frame) or "BLOCK"
// (unusual traffic, a CAPTCHA): nothing more is fetched. It takes 3-5 s a rival; run it with await, and if the call
// times out run it again: it carries on and gives the same lines.
// 'start' returns at once: wait in separate calls (browser_batch waits are 10 s at most), then 'read', which also
// works without 'start' and after a stalled scroll. Where Maps opened one listing in place of a list, 'read' says so
// first ("no results list: ...", with "(the business)" where BIZ matches it). A city-wide feed can stall for good at
// 6-31 rows: record how many loaded, and search from the base at 13z. A background tab can stall too: bring it forward. A Sponsored row is kept
// apart and never counted as a position. Most service-area rows carry no category (left blank, never guessed).
// ? = & @ % come back as <63> <61> <38> <64> <37>. Rows stay in window.__gbpFeed.rows as
// {i, name, rating, count, cat, addr, ad, ftid}.
(function gbpFeed(MODE, BIZ, FROM, TICKS) {
  try { localStorage.setItem('gbp_feed', gbpFeed.toString()); } catch (e) {}
  if (!MODE) return 'stored as localStorage.gbp_feed';
  if (['start', 'read', 'boxes', 'fetch'].indexOf(MODE) < 0) return 'unknown mode ' + MODE + ': paste feed.js again';
  var enc = function (s) { return String(s).replace(/[?=&@%]/g, function (c) { return '<' + c.charCodeAt(0) + '>'; }); };
  // The search itself, not the whole path: Maps adds /@lat,lng,zoom and /data=... to the address as the feed loads,
  // which must not reset the rows and ticks 'start' gathered.
  var search = decodeURIComponent(location.pathname).split(/\/@|\/data=/)[0];
  var F = window.__gbpFeed = window.__gbpFeed || {rows: [], seen: {}, ticks: 0, end: false, page: search};
  if (F.page !== search) { clearInterval(F.timer); F = window.__gbpFeed = {rows: [], seen: {}, ticks: 0, end: false, page: search}; }
  var collect = function () {
    document.querySelectorAll('div[role=article]').forEach(function (a) {
      var text = a.innerText || '';
      var lines = text.split('\n').map(function (s) { return s.replace(/·?\s*Visited link/g, '').trim(); }).filter(Boolean);
      var inner = a.querySelector('a[aria-label]');
      var name = (a.getAttribute('aria-label') || (inner && inner.getAttribute('aria-label')) || lines[0] || '').replace(/·?\s*Visited link/g, '').trim();
      if (!name) return;
      var rt = text.match(/(\d\.\d)\s*\(([\d,]+)\)/);
      var cat = '', addr = '';
      for (var i = 1; i < lines.length; i++) {
        var m = lines[i].match(/^([^·]+?)\s*·\s*(.*)$/);
        if (m && m[1] !== name && !/^(Open|Closed|Opens|Closes|\d\.\d|No reviews|Sponsored)/.test(m[1])) {
          cat = m[1].trim(); addr = (m[2] || '').split('·')[0].trim(); break;
        }
      }
      var ad = /\bSponsored\b/.test(text);
      var link = a.querySelector('a[href*="/maps/place"]');
      var ft = link ? decodeURIComponent(link.href).match(/1s(0x[0-9a-f]+:0x[0-9a-f]+)/) : null;
      var key = name + '|' + (rt ? rt[1] + '/' + rt[2] : '-') + (ad ? '|ad' : '');
      if (F.seen[key]) return;
      F.seen[key] = 1;
      F.rows.push({i: F.rows.length + 1, name: name, rating: rt ? +rt[1] : null, count: rt ? +rt[2].replace(/,/g, '') : 0,
                   cat: cat, addr: addr, ad: ad, ftid: ft ? ft[1] : null});
    });
    F.end = F.end || /You.ve reached the end of the list/.test(document.body.innerText);
  };
  if (MODE === 'boxes') {
    clearInterval(F.timer);
    var vw = window.innerWidth, vh = window.innerHeight, k = FROM ? FROM / vw : 1;
    var feed = document.querySelector('div[role=feed]');
    var unpaid = feed ? Array.prototype.filter.call(feed.querySelectorAll('div[role=article]'), function (a) { return !/\bSponsored\b/.test(a.innerText || ''); }) : [];
    if (!unpaid.length) return 'no unpaid results rows on this page' + (feed ? ' yet: wait, then run it again' : '');
    var rect = function (e) { var r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    feed.scrollTop += rect(unpaid[0])[1] - rect(feed)[1];
    var fx = rect(feed);
    var fit = function (b, pad) {
      return [Math.max(0, fx[0]), Math.max(0, b[1] - pad), Math.min(vw, fx[2]), Math.min(vh, b[3] + pad)].map(function (v) { return Math.round(v * k); });
    };
    var rows = unpaid.slice(0, 4).map(rect);
    var whole = rows.filter(function (b) { return b[3] <= vh; });
    var last = (whole.length ? whole : rows)[(whole.length || 1) - 1];
    var out = ['viewport ' + vw + 'x' + vh + (k === 1 ? '' : '; boxes scaled by ' + k.toFixed(3) + ' to the frame'),
               'results [' + fit([0, rows[0][1], 0, last[3]], 6).join(', ') + '] (' + (whole.length || 1) + ' rows' + (whole.length ? '' : ', cut at the window\'s edge') + ')'];
    rows.forEach(function (b, i) { out.push('row ' + (i + 1) + ' [' + fit(b, 0).join(', ') + ']' + (b[3] > vh ? ' (cut at the window\'s edge)' : '')); });
    return out;
  }
  if (MODE === 'fetch') {
    var placeSrc = localStorage.getItem('gbp_place');
    if (!placeSrc) return 'place.js is not stored: paste it, then run fetch again';
    collect();
    var skip = BIZ ? new RegExp(BIZ, 'i') : null, want = [];
    F.rows.filter(function (r) { return !r.ad; }).forEach(function (r, i) {
      if (want.length < (FROM || 5) && !(skip && skip.test(r.name))) want.push({pos: i + 1, row: r});
    });
    if (!want.length) return 'no unpaid rows read yet: run read first';
    var key = want.map(function (w) { return w.row.name + '|' + w.row.ftid; }).join(',');
    if (F.fetch && F.fetch.key === key) return F.fetch.done;
    var sleep = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
    var frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-4000px;top:0;width:1024px;height:768px;border:0';
    document.body.appendChild(frame);
    // One rival: its 'rival' line once the frame holds its record; a STOP or BLOCK line; or null after 12 s.
    var readOne = async function (w) {
      var url = '/maps/place/' + encodeURIComponent(w.row.name) + '/data=!4m2!3m1!1s' + w.row.ftid + '?hl=en';
      frame.src = url;
      for (var t = 0; t < 24; t++) {
        await sleep(500);
        var win = frame.contentWindow, doc = null;
        try { doc = frame.contentDocument; } catch (e) {}
        if (!doc) return {stop: 'STOP at ' + w.row.name + ': the frame left www.google.com (a consent or sign-in page?)'};
        var out = null;
        try { out = (0, win.eval)('(' + placeSrc + ')')('rival'); } catch (e) {}
        if (out && out.join('').indexOf('"ftid":"' + w.row.ftid + '"') >= 0) return {lines: out};
        var text = (doc.body && doc.body.innerText) || '';
        if (/^\/sorry\//.test(win.location.pathname) || /unusual traffic|not a robot|captcha/i.test(text)) {
          return {stop: 'BLOCK at ' + w.row.name + ': Google\'s unusual-traffic page. Stop using Google: do as chrome.md says for a block'};
        }
        if (/Before you continue to Google/i.test(text)) return {stop: 'STOP at ' + w.row.name + ': a consent page in the frame'};
      }
      return null;
    };
    F.fetch = {key: key, done: (async function () {
      var lines = [], read = 0, stopped = null;
      for (var n = 0; n < want.length; n++) {
        var w = want[n], got = null;
        if (!w.row.ftid) { lines.push(w.pos + '. MANUAL ' + enc(w.row.name) + ' (no ftid): open it from the list'); continue; }
        if (stopped) { lines.push(w.pos + '. MANUAL ' + enc(w.row.name) + ' ' + w.row.ftid + ': not fetched after the stop'); continue; }
        if (n) await sleep(1500 + Math.round(Math.random() * 1000));
        try { got = await readOne(w); } catch (e) { got = null; }
        if (got && got.stop) { stopped = got.stop; lines.push(w.pos + '. MANUAL ' + enc(w.row.name) + ' ' + w.row.ftid + ': not fetched after the stop'); continue; }
        if (!got) { lines.push(w.pos + '. MANUAL ' + enc(w.row.name) + ' ' + w.row.ftid + ': no record in the frame in 12 s'); continue; }
        read++;
        got.lines.forEach(function (l, i) { lines.push(i ? l : w.pos + '. ' + l); });
      }
      frame.remove();
      return ['fetch: ' + read + ' of ' + want.length + ' read' + (read < want.length ? '; read each MANUAL one by hand' : '')]
        .concat(stopped ? [stopped] : [], lines);
    })()};
    return F.fetch.done;
  }
  if (MODE === 'start') {
    clearInterval(F.timer);
    var limit = TICKS || 16, waited = 0;
    F.timer = setInterval(function () {
      var feed = document.querySelector('div[role=feed]');
      if (!feed && waited++ < 8) return;
      if (feed) feed.scrollTop = feed.scrollHeight;
      document.querySelectorAll('div[role=main] .m6QErb').forEach(function (e) { if (e.scrollHeight > e.clientHeight) e.scrollTop = e.scrollHeight; });
      collect();
      F.ticks++;
      if (F.end || F.ticks >= limit) clearInterval(F.timer);
    }, 1000);
    return 'started: ' + limit + ' ticks of 1 s; read after the waits';
  }
  collect();
  var re = BIZ ? new RegExp(BIZ, 'i') : null;
  var organic = F.rows.filter(function (r) { return !r.ad; });
  var pos = -1, adPos = -1;
  organic.forEach(function (r, i) { if (re && pos < 0 && re.test(r.name)) pos = i + 1; });
  F.rows.forEach(function (r) { if (re && r.ad && re.test(r.name)) adPos = r.i; });
  var cats = {};
  organic.forEach(function (r) { var c = r.cat || '(none)'; cats[c] = (cats[c] || 0) + 1; });
  var top = organic.slice(0, 20).map(function (r) { return r.count; }).sort(function (a, b) { return a - b; });
  var median = top.length ? top[Math.floor((top.length - 1) / 2)] : null;
  // A search Maps answers with one place, not a list: its panel shows (a heading), no feed.
  var main = document.querySelector('div[role=main]');
  var one = !document.querySelector('div[role=feed]') && main && main.querySelector('h1');
  var oneName = one ? main.getAttribute('aria-label') || one.innerText.trim() : '';
  var out = (one ? ['no results list: Maps opened one listing, ' + enc(oneName) + (re && re.test(oneName) ? ' (the business)' : '')] : []).concat([
    'feed: ' + organic.length + ' places + ' + (F.rows.length - organic.length) + ' sponsored rows; end of list ' + F.end + '; ticks ' + F.ticks +
      (F.timer && F.ticks < (TICKS || 16) && !F.end ? ' (still scrolling)' : ''),
    'business: ' + (re ? (pos > 0 ? 'place ' + pos + ' of ' + organic.length : 'not among ' + organic.length) + (adPos > 0 ? '; its Sponsored row at ' + adPos : '') : 'no BIZ regex given'),
    'categories: ' + enc(Object.keys(cats).map(function (k) { return k + ' ' + cats[k]; }).join(', ')),
    'median reviews, first 20: ' + median + '; under 20 reviews: ' + organic.filter(function (r) { return r.count < 20; }).length,
  ]);
  var size = 0, i = FROM || 0;
  for (; i < F.rows.length && size < 7500; i++) {
    var r = F.rows[i];
    var l = enc(r.i + '. ' + r.name + ' ' + (r.rating == null ? 'no reviews' : r.rating + ' (' + r.count + ')') + ' {' + r.cat + '}' +
      (r.addr ? ' ' + r.addr : '') + (r.ad ? ' [AD]' : '') + (r.ftid ? ' ' + r.ftid : '')).slice(0, 700);
    out.push(l); size += l.length;
  }
  if (i < F.rows.length) out.push('more: read again with FROM ' + i);
  return out;
})();
