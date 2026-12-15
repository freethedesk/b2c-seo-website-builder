// Reads a Google Search Business Profile panel (google.com/search?kgmid=<kg>&hl=en, one paced page), for the profile
// step (agents/profile.md). Paste this whole file with javascript_tool on the panel page; it stores itself as
// localStorage.gbp_panel, and a later read (a second panel, or the rest of a long one) is one line:
//   (0,eval)('(' + localStorage.getItem('gbp_panel') + ')')('json')        the panel, a "key": value line a field
//   (0,eval)('(' + localStorage.getItem('gbp_panel') + ')')('text', 8000)  the panel's own text from character 8000 on
// The panel is #rhs on a kgmid page, but in the main column (with #rhs empty) on a pack entry opened by click or on
// some kgmid pages: the snippet takes #rhs when it holds text, else the page body. get_page_text is refused on
// google.com. 'json' gives: every [data-attrid] row as shown (address, phone, hours, 'Appointments', 'Profiles' ...);
// the service areas, which only the data-service-area-description attribute holds (none: not public, as on a
// hidden-address profile); each outbound link with its real target (an aclk or googleadservices link is the business's
// own ad, kept apart, never one of its links), its query kept but for tracking tags (a Facebook profile.php?id=...);
// appointment links, by the row's data-attrid or the "Appointments:" text around the link (they can be on the panel
// only, never on Maps); the social profiles; the full description (data-long-text when long); whether 'Own this
// business?' shows; `fields`, the labelled rows read from the panel's text (address, phone, hours, appointments ...),
// since some panels carry those rows with no data-attrid; and `you_manage` with `manager_signs`, where this Chrome is
// signed in as a manager and sees the owner's view ("You manage this Business Profile", "Your business on Google",
// "Edit profile").
// Output: ? = & @ % come back as <63> <61> <38> <64> <37>: put them back when writing the file. A line over 900
// characters comes in pieces, each after the first starting "+> ": join it to the line before, "+> " taken off.
(function gbpPanel(MODE, FROM) {
  try { localStorage.setItem('gbp_panel', gbpPanel.toString()); } catch (e) {}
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
  var rhs = document.querySelector('#rhs');
  var root = rhs && (rhs.innerText || '').trim().length > 20 ? rhs : document.body;
  var text = (root.innerText || '').replace(/\n{2,}/g, '\n');
  var bt = document.body.innerText || '';
  if (location.pathname.indexOf('/sorry') === 0 || /unusual traffic/i.test(bt)) return ['blocked: a /sorry/ or unusual-traffic page. Stop using Google.'];
  if (MODE === 'text') {
    var chunk = [], i = FROM || 0;
    for (; i < text.length && chunk.length < 12; i += 700) chunk.push(enc(text.slice(i, i + 700)));
    if (i < text.length) chunk.push('more: text again from ' + i);
    return chunk;
  }
  var rows = [], seenR = {};
  root.querySelectorAll('[data-attrid]').forEach(function (e) {
    var id = e.getAttribute('data-attrid');
    var t = (e.innerText || '').replace(/\s+/g, ' ').trim();
    if (!t || t.length > 400 || seenR[id + t]) return;
    seenR[id + t] = 1;
    rows.push(id + ' = ' + t);
  });
  // The panel's labelled rows from its text, since some panels carry no data-attrid on them: "Phone: ...", or the
  // label on its own line and the value on the next.
  var LABEL = /^(Address|Phone|Hours|Appointments|Areas served|Service options|Located in|Founded|Providers)\s*:\s*(.*)$/;
  var fields = {};
  var tlines = text.split('\n').map(function (l) { return l.trim(); });
  tlines.forEach(function (l, i) {
    var m = LABEL.exec(l);
    if (!m) return;
    var k = m[1].toLowerCase().replace(/\s+/g, '_');
    var v = m[2] || (tlines[i + 1] && !LABEL.test(tlines[i + 1]) ? tlines[i + 1] : '');
    if (v && !(k in fields)) fields[k] = v.replace(/\s+/g, ' ').slice(0, 300);
  });
  var areas = Array.prototype.map.call(document.querySelectorAll('[data-service-area-description]'), function (e) { return e.getAttribute('data-service-area-description'); });
  var links = [], ads = [], appointments = [], profiles = [];
  var SOCIAL = /(^|\.)(facebook|instagram|linkedin|youtube|tiktok|twitter|x|pinterest)\.com$/;
  root.querySelectorAll('a[href]').forEach(function (a) {
    var h = a.getAttribute('href') || '';
    var label = (a.innerText || a.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (/aclk|googleadservices/.test(h)) { ads.push(label); return; }
    var u; try { u = new URL(h, location.href); } catch (e) { return; }
    if (/(^|\.)google\./.test(u.hostname) && u.pathname === '/url') { var q = u.searchParams.get('q') || u.searchParams.get('url'); if (q) { try { u = new URL(q); } catch (e) {} } }
    if (!/^https?:$/.test(u.protocol) || /(^|\.)google\./.test(u.hostname) || /(^|\.)gstatic\./.test(u.hostname)) return;
    var row = a.closest('[data-attrid]');
    // An Appointments row can lack its data-attrid: then the nearest block of text starting "Appointments" says so.
    var appt = !!(row && /appointment/i.test(row.getAttribute('data-attrid')));
    for (var p = a.parentElement, n = 0; !appt && p && p !== root && n < 5; p = p.parentElement, n++) {
      var pt = (p.innerText || '').trim();
      if (pt.length < 300 && /^Appointments?\s*:/i.test(pt)) appt = true;
    }
    // The query is kept but for tracking tags: a Facebook profile.php?id=... is the profile's own address.
    var q = [];
    u.searchParams.forEach(function (v, k) { if (!/^(utm_|fbclid$|gclid$|igsh|mibextid$)/i.test(k)) q.push(k + '=' + v); });
    var item = {label: label, url: u.origin + u.pathname + (q.length ? '?' + q.join('&') : ''), utm: /utm_/.test(u.search)};
    var list = appt ? appointments : SOCIAL.test(u.hostname) ? profiles : links;
    if (!list.some(function (x) { return x.url === item.url; })) list.push(item);
  });
  // Signed in as one of its managers, Search shows the owner's view: "You manage this Business Profile", the owner's
  // panel ("Your business on Google") and "Edit profile" where a customer sees "Suggest an edit".
  var manager = [];
  if (/You manage this Business Profile/i.test(bt)) manager.push('You manage this Business Profile');
  if (/Your business on Google/i.test(bt)) manager.push('the owner\'s panel');
  if (/(^|\n)\s*Edit profile\s*(\n|$)/.test(bt) || document.querySelector('[aria-label="Edit profile" i]')) manager.push('Edit profile');
  var long = root.querySelector('[data-long-text]');
  var record = {
    page: document.title,
    panel_in: root === rhs ? '#rhs' : 'the page body (#rhs empty)',
    rows: rows,
    service_areas: areas.length ? areas : null,
    links: links,
    appointment_links: appointments,
    profiles: profiles,
    own_ad_links: ads,
    description: long ? long.getAttribute('data-long-text') : ((text.match(/From [^\n]+\n([^\n]{40,})/) || [])[1] || null),
    own_this_business: /Own this business\?|Are you the business owner\?/.test(text),
    you_manage: manager.length > 0,
    manager_signs: manager,
    fields: fields,
    text_length: text.length,
  };
  return pieces(Object.keys(record).map(function (k) { return enc(JSON.stringify(k) + ': ' + JSON.stringify(record[k])); }));
})('json');
