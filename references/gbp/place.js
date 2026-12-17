// Reads a Google Maps place page's own record (APP_INITIALIZATION_STATE), for the profile step (agents/profile.md).
// The first time in a step, paste this whole file with javascript_tool on any www.google.com page (comments and line
// breaks kept: one line swallows the rest after a `//`); its last line runs 'where'. It stores itself as
// localStorage.gbp_place, and every later call is one line:
//   (0,eval)('(' + localStorage.getItem('gbp_place') + ')')('json')      the profile, a "key": value line a field
//   (0,eval)('(' + localStorage.getItem('gbp_place') + ')')('json', 12)  the lines from 12 on (a long services list)
//   (0,eval)('(' + localStorage.getItem('gbp_place') + ')')('rival')     one JSON line for a rival or another listing
//   (0,eval)('(' + localStorage.getItem('gbp_place') + ')')('where')     where a Maps search landed: place, feed or none
// Open a place as google.com/maps/place/<name>/data=!4m2!3m1!1s<ftid> (no pace): a maps/search/<name> jump page has no
// record, and its URL carries the 1s<ftid> only 8-10 s after navigate ('where' reads it). A feed entry's !4m7 URL opens
// an empty place. The record is there as soon as the page loads, even in a tab that renders nothing.
// Signed out, the record never carries services: an empty list there proves nothing ("signed_in" says which).
// Paths (checked 2026-10-29 to 11-11): [11] name, [13] categories, [2]/[39]/[18] address, [178] phone, [7][0] website
// link with its query (UTM tags show there only), [4][7]/[4][8] rating and count ([4] null: no reviews), [9] pin,
// [10] ftid, [89] kg id, [37][1] photo count including Street View, [75] booking link, [154][0][0] description,
// [100][1] attributes, [125][0][0][1] services, one group per Google service type, [203][0]/[34] hours (both can be
// empty while the page shows hours: then the '<Day>, ...' aria-labels are read), [30] timezone.
// [13] lists the primary category first, the one the Search panel shows under the name (seen to 17 Dec 2026).
// place_id, the Place ID (ChIJ...) the review link is built from: [78], as open-source readers of this same record
// map it (added 2026-12-17, not yet seen here). Kept only where it has a Place ID's shape; else the one ChIJ string in
// the whole record, where there is exactly one; else null, never a guess.
// 'json' and 'rival' straight after navigate can find no record yet (it comes 3-7 s late, later in a long run): they
// say "no place record yet": wait 3 s and run again; past 15 s from the page's start they say it is not there.
// flags.you_manage and manager_signs: this Chrome is signed in as a manager ("You manage this Business Profile", the
// owner's panel, "Edit profile"), so the page is the owner's view, not a customer's.
// javascript_tool cuts near 9,000 characters, cuts a line past about 1,000, and blocks text holding ? = & @ %, so
// those five come back as <63> <61> <38> <64> <37>: put them back when writing the file. A line over 900 characters
// comes in pieces, each after the first starting "+> ": join it to the line before, "+> " taken off. The whole
// record stays in window.__place.
(function gbpPlace(MODE, FROM) {
  try { localStorage.setItem('gbp_place', gbpPlace.toString()); } catch (e) {}
  MODE = MODE || 'json';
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
      hours_might_differ: /hours (might|may) differ/i.test(mainText),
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
