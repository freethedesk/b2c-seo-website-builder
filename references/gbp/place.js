// Reads a Google Maps place page's own record (APP_INITIALIZATION_STATE), for the profile step (agents/profile.md).
// Paste this whole file once a step on any www.google.com page (comments and line breaks kept: one line swallows the
// rest after a `//`); its last line runs 'where'. It stores itself as localStorage.gbp_place, and every later call is
// one line:
//   (0,eval)('(' + localStorage.getItem('gbp_place') + ')')('json')      the profile, a "key": value line a field
//   (0,eval)('(' + localStorage.getItem('gbp_place') + ')')('json', 12)  the lines from 12 on (a long services list)
//   (0,eval)('(' + localStorage.getItem('gbp_place') + ')')('rival')     one JSON line for a rival or another listing
//   (0,eval)('(' + localStorage.getItem('gbp_place') + ')')('where')     where a Maps search landed: place, feed or none
//   (0,eval)('(' + localStorage.getItem('gbp_place') + ')')('boxes')     where the pictures' parts are (shots.md)
//   (0,eval)('(' + localStorage.getItem('gbp_place') + ')')('boxes', 'reviews')  the ratings scrolled up first
//   (0,eval)('(' + localStorage.getItem('gbp_place') + ')')('boxes', 'Sam K')    that reviewer's review scrolled to
// 'boxes' gives each part as computer zoom's region [x0, y0, x1, y1], in the window's pixels; a third argument, the
// width of the frame a screenshot reported where it isn't the window's, scales them to it.
// Open a place as google.com/maps/place/<name>/data=!4m2!3m1!1s<ftid>: a maps/search/<name> jump page has no record,
// and a feed entry's !4m7 URL opens an empty place. 'json' and 'rival' straight after navigate can say "no place
// record yet" (it comes 3-7 s late): wait 3 s and run again.
// Signed out, the record never carries services ("signed_in" says which).
// Paths (checked 2026-10-29 to 11-11): [11] name, [13] categories (the primary first), [2]/[39]/[18] address, [178]
// phone, [7][0] website link with its query (UTM tags show there only), [4][7]/[4][8] rating and count ([4] null: no
// reviews), [9] pin, [10] ftid, [89] kg id, [37][1] photo count including Street View, [75] booking link,
// [154][0][0] description, [100][1] attributes, [125][0][0][1] services, one group per Google service type,
// [203][0]/[34] hours (both can be empty while the page shows hours: then the '<Day>, ...' aria-labels are read),
// [30] timezone. place_id, the Place ID (ChIJ...): [78] where it has a Place ID's shape; else the one ChIJ string in
// the whole record, where there is exactly one; else null.
// ? = & @ % come back as <63> <61> <38> <64> <37>. A line over 900 characters comes in pieces, each after the first
// starting "+> ". The whole record stays in window.__place.
(function gbpPlace(MODE, FROM, FRAME) {
  try { localStorage.setItem('gbp_place', gbpPlace.toString()); } catch (e) {}
  MODE = MODE || 'json';
  if (['json', 'rival', 'where', 'boxes'].indexOf(MODE) < 0) return 'unknown mode ' + MODE + ': paste place.js again';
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
  var ftidOf = function (u) { var m = decodeURIComponent(u || '').match(/1s(0x[0-9a-f]+:0x[0-9a-f]+)/); return m ? m[1] : null; };
  var state = window.APP_INITIALIZATION_STATE && window.APP_INITIALIZATION_STATE[3];
  var raw = null;
  // The key holding the record is minified and changes name; find it by its ")]}'" prefix.
  Object.keys(state || {}).forEach(function (key) {
    var v = state[key];
    if (!raw && Array.isArray(v) && typeof v[6] === 'string' && v[6].indexOf(")]}'") === 0) raw = v[6];
  });
  var place = null;
  try { place = raw ? JSON.parse(raw.slice(raw.indexOf('\n') + 1))[6] : null; } catch (e) {}
  var main = document.querySelector('div[role=main]');
  var mainText = (main && main.innerText) || '';
  if (MODE === 'boxes') {
    var vw = window.innerWidth, vh = window.innerHeight, k = FRAME ? FRAME / vw : 1;
    var rect = function (e) { var r = e && e.getBoundingClientRect(); return r && r.width > 0 && r.height > 0 ? [r.left, r.top, r.right, r.bottom] : null; };
    var join = function (list) {
      list = list.filter(Boolean);
      var side = function (i, f) { return f.apply(null, list.map(function (b) { return b[i]; })); };
      return list.length ? [side(0, Math.min), side(1, Math.min), side(2, Math.max), side(3, Math.max)] : null;
    };
    // Clipped to the window, padded, scaled; null when none of it shows.
    var fit = function (b, pad) {
      pad = pad || 0;
      var c = b && [Math.max(0, b[0] - pad), Math.max(0, b[1] - pad), Math.min(vw, b[2] + pad), Math.min(vh, b[3] + pad)];
      return c && c[2] > c[0] && c[3] > c[1] ? c.map(function (v) { return Math.round(v * k); }) : null;
    };
    var line = function (name, b, pad) {
      var c = fit(b, pad);
      if (!c) return name + ': ' + (b ? 'off screen' : 'not found');
      return name + ' [' + c.join(', ') + ']' + (b[0] < 0 || b[1] < 0 || b[2] > vw || b[3] > vh ? ' (cut at the window\'s edge)' : '');
    };
    var all = function (sel) { return main ? Array.prototype.slice.call(main.querySelectorAll(sel)) : []; };
    var labelled = function (re) { return all('[aria-label]').filter(function (e) { return re.test(e.getAttribute('aria-label')); }); };
    // Scrolls the panel so e sits gap pixels below its top (the tabs stick there).
    var lift = function (e, gap) {
      for (var s = e && e.parentElement; s && !(s.scrollHeight > s.clientHeight + 1); s = s.parentElement);
      if (s && rect(e) && rect(s)) s.scrollTop += rect(e)[1] - rect(s)[1] - gap;
    };
    var out = ['viewport ' + vw + 'x' + vh + (k === 1 ? '' : '; boxes scaled by ' + k.toFixed(3) + ' to the frame')];
    var revs = all('[data-review-id]').filter(function (e) { return !(e.parentElement && e.parentElement.closest('[data-review-id]')); });
    var hist = labelled(/^\s*[1-5] stars?,\s*[\d,]+ reviews?/i), summary = null;
    if (hist.length) for (summary = hist[0].parentElement; summary && !(summary.contains(hist[hist.length - 1]) && /\d\.\d/.test(summary.innerText || '')); summary = summary.parentElement);
    if (FROM === 'reviews' && summary) lift(summary, 60);
    var hits = [];
    if (FROM && FROM !== 'reviews') {
      var who = String(FROM).toLowerCase();
      hits = revs.filter(function (e) { return (e.getAttribute('aria-label') || (e.innerText || '').split('\n')[0]).toLowerCase().indexOf(who) >= 0; });
      if (hits.length) lift(hits[0], 80);
    }
    // An opened hours list runs below the window's foot: lifted whole into view first, under the floating search box,
    // for the hours picture alone (the rows' boxes then follow it).
    var table = all('table').filter(function (t) { return /Monday/.test(t.innerText || '') && /Sunday/.test(t.innerText || ''); })[0];
    var dayEls = labelled(/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),/);
    var listAt = rect(table) || join(dayEls.map(rect));
    if (listAt && (listAt[3] > vh || listAt[1] < 0)) lift(table || dayEls[0], 90);
    var panel = rect(main), px = panel ? [panel[0], panel[2]] : [0, vw];
    var wide = function (b) { return b && [px[0], b[1], px[1], b[3]]; };
    var first = function (sels) { for (var i = 0; i < sels.length; i++) { var b = rect(all(sels[i])[0]); if (b) return b; } return null; };
    var nameB = rect(all('h1')[0]), photo = null;
    var size = function (b) { return (b[2] - b[0]) * (b[3] - b[1]); };
    if (nameB) all('img, button[aria-label^="Photo"]').forEach(function (e) {
      var b = rect(e);
      if (b && b[3] <= nameB[1] + 4 && b[2] - b[0] > 150 && (!photo || size(b) > size(photo))) photo = b;
    });
    var stars = labelled(/^\s*\d(\.\d)?\s*stars?\b/i).map(rect).filter(function (b) { return b && nameB && b[1] >= nameB[1] && b[1] < nameB[3] + 90; })[0];
    var rows = {
      photo: photo, name: nameB, rating: stars,
      category: first(['button[jsaction*="category"]']),
      address: first(['[data-item-id="address"]']),
      hours: first(['[data-item-id="oh"]', '[jsaction*="openhours"]', '[aria-label*="hours for the week"]']),
      website: first(['a[data-item-id="authority"]']),
      phone: first(['[data-item-id^="phone"]']),
    };
    var shown = {}, missing = [];
    Object.keys(rows).forEach(function (n) {
      rows[n] = wide(rows[n]);
      var c = fit(rows[n]);
      if (c) shown[n] = c; else missing.push(n + (rows[n] ? ' off screen' : ' not found'));
    });
    out.push(line('maps-panel', join(Object.keys(rows).map(function (n) { return rows[n]; })), 6));
    out.push('rows ' + JSON.stringify(shown) + (missing.length ? '; ' + missing.join(', ') : ''));
    out.push(line('maps-details', join([rows.address, rows.hours, rows.website, rows.phone]), 6));
    var list = rect(table) || join(dayEls.map(rect));
    out.push(list ? line('hours-list', list, 8) : 'hours-list: not open (click the hours row\'s middle, then boxes again)');
    var sumB = rect(summary);
    var whole = revs.map(rect).filter(function (b) { return b && b[1] >= Math.max(0, sumB ? sumB[3] - 2 : 0) && b[3] <= vh; });
    out.push(sumB || whole.length ? line('reviews', join([sumB].concat(whole.slice(0, 3))), 6) : 'reviews: not on this tab');
    if (FROM && FROM !== 'reviews') {
      out.push(hits.length ? line('review', rect(hits[0]), 6) + (hits.length > 1 ? '; ' + hits.length + ' match: the first' : '') : 'review: no loaded review by ' + FROM);
    }
    return out.map(enc);
  }
  if (MODE === 'where') {
    var feed = document.querySelector('div[role=feed]');
    var kg = decodeURIComponent(location.href).match(/16s(\/g\/[\w-]+|\/m\/[\w-]+)/);
    return [
      'title: ' + enc(document.title),
      'ftid in URL: ' + (ftidOf(location.href) || 'none (a jump writes it 8-10 s after navigate)') + ' | kg in URL: ' + (kg ? kg[1] : 'none'),
      'record: ' + (place ? enc(place[11]) + ' (run json or rival)' : 'none on this page'),
      'feed: ' + (feed ? feed.querySelectorAll('div[role=article]').length + ' entries loaded' : 'none'),
      "can't find: " + /can.t find/i.test(document.body ? document.body.innerText : ''),
      'main: ' + enc((mainText || '(blank: wait, or read the title)').replace(/\s+/g, ' ').slice(0, 300)),
    ];
  }
  if (!place) {
    // The record can come 3-7 s after navigate, later in a long run: say so until 15 s after the page began loading.
    var since = Math.round(performance.now() / 1000);
    if (since < 15 && !document.querySelector('div[role=feed]')) return ['no place record yet, ' + since + ' s after the page began loading: wait 3 s and run it again'];
    return ['no place record on this page (' + since + ' s after it began loading): open the place itself, maps/place/<name>/data=!4m2!3m1!1s<ftid>'];
  }
  window.__place = place;
  var at = function (path) { return path.reduce(function (v, i) { return v == null ? v : v[i]; }, place); };
  var groups = (at([125, 0, 0, 1]) || []).map(function (g) {
    return {type: g[0] && g[0][0], services: ((g[1] || [])[0] || []).map(function (s) { return s && s[0] && s[0][0]; })};
  });
  var attrs = (at([100, 1]) || []).map(function (g) {
    return {group: g[1], items: (g[2] || []).map(function (x) { return x && x[1]; })};
  });
  var DAYS = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/;
  var hours = (at([203, 0]) || []).map(function (r) {
    var flat = [];
    (function walk(v) { if (typeof v === 'string') flat.push(v); else if (Array.isArray(v)) v.forEach(walk); })(r && r[3]);
    return r && typeof r[0] === 'string' ? r[0] + ': ' + (flat.join(', ') || '?') : null;
  }).filter(Boolean);
  if (!hours.length) {
    var seenH = {};
    Array.prototype.forEach.call(document.querySelectorAll('[aria-label]'), function (e) {
      var l = e.getAttribute('aria-label');
      l = l.replace(/[,\s]*Copy open hours\s*$/i, '');
      if (DAYS.test(l) && l.length < 120 && !seenH[l]) { seenH[l] = 1; hours.push(l); }
    });
  }
  var website = at([7, 0]);
  var booking = at([75]);
  var bookingUrl = null;
  (function walk(v) { if (!bookingUrl) { if (typeof v === 'string' && /^https?:\/\//.test(v)) bookingUrl = v; else if (Array.isArray(v)) v.forEach(walk); } })(booking);
  var tabs = Array.prototype.map.call(document.querySelectorAll('[role=tab]'), function (e) { return (e.innerText || e.getAttribute('aria-label') || '').trim(); }).filter(Boolean);
  var PLACE_ID = /^ChIJ[\w-]{10,}$/;
  var placeId = (function () {
    var own = at([78]);
    if (typeof own === 'string' && PLACE_ID.test(own)) return own;
    var found = {};
    (function walk(v) { if (typeof v === 'string') { if (PLACE_ID.test(v)) found[v] = 1; } else if (Array.isArray(v)) v.forEach(walk); })(place);
    var all = Object.keys(found);
    return all.length === 1 ? all[0] : null;
  })();
  var address = at([39]) || (at([2]) || []).join(', ') || at([18]) || null;
  var pin = at([9]);
  if (MODE === 'rival') {
    return pieces([enc(JSON.stringify({
      name: at([11]), categories: at([13]) || [], address: address, rating: at([4, 7]), count: at([4, 8]) || 0,
      website: website || null, phone: at([178, 0, 0]) || null, ftid: at([10]), kg: at([89]),
      pin: pin ? [pin[2], pin[3]] : null, description: at([154, 0, 0]) ? 'yes' : 'none',
    }))]);
  }
  var buttons = Array.prototype.map.call((main || document).querySelectorAll('button[aria-label], a[aria-label]'), function (e) { return e.getAttribute('aria-label'); });
  // Signed in as one of its managers, Maps shows the owner's view: "You manage this Business Profile", its own
  // panel ("Your business on Google") and "Edit profile" where a customer sees "Suggest an edit".
  var manager = [];
  if (/You manage this Business Profile/i.test(mainText)) manager.push('You manage this Business Profile');
  if (/Your business on Google|Manage your Business Profile/i.test(mainText)) manager.push('the owner\'s panel');
  if (buttons.some(function (l) { return /^Edit (your )?(business )?profile$/i.test(l || ''); }) || /\bEdit profile\b/.test(mainText)) manager.push('Edit profile');
  var record = {
    name: at([11]),
    categories: at([13]) || [],
    address: address,
    phone: at([178, 0, 0]) || at([3]) || null,
    website: website || null,
    rating: at([4, 7]),
    count: at([4, 8]) || 0,
    pin: pin ? [pin[2], pin[3]] : null,
    ftid: at([10]),
    place_id: placeId,
    kg: at([89]),
    timezone: at([30]),
    photo_count: at([37, 1]),
    booking: bookingUrl || null,
    description: at([154, 0, 0]) || null,
    hours: hours,
    attributes: attrs,
    services: groups,
    tabs: tabs,
    signed_in: !!document.querySelector('a[aria-label*="Google Account"], a[href*="SignOutOptions"]'),
    flags: {
      claim_link: /Claim this business|Own this business\?/i.test(mainText) || buttons.some(function (l) { return /Claim this business/i.test(l || ''); }),
      you_manage: manager.length > 0,
      manager_signs: manager,
      temporarily_closed: /Temporarily closed/i.test(mainText),
      permanently_closed: /Permanently closed/i.test(mainText),
      hours_might_differ: /hours (might|may) differ/i.test(hours.join(' ') + ' ' + mainText),
      fake_reviews_notice: /fake reviews|reviews? (have been|were) removed/i.test(mainText),
      reviews_paused: /(not accepting|can.t accept|paused).{0,30}reviews|reviews.{0,30}(paused|temporarily (disabled|unavailable))/i.test(mainText),
      opened: (mainText.match(/\bOpened (in )?[A-Z]?[a-z]* ?\d{4}\b/) || [null])[0],
      open_24_hours: /Open 24 hours/i.test(hours.join(' ') + ' ' + mainText),
    },
  };
  var lines = Object.keys(record).map(function (k) { return enc(JSON.stringify(k) + ': ' + JSON.stringify(record[k])); });
  var out = [], size = 0, i = FROM || 0;
  for (; i < lines.length && (size + lines[i].length < 8500 || !out.length); i++) { out.push(lines[i]); size += lines[i].length; }
  if (i < lines.length) out.push('more: run json again with ' + i);
  return pieces(out);
})('where');
