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
// own ad, kept apart, never one of its links); appointment links (they can be on the panel only, never on Maps); the
// social profiles; the full description (data-long-text when long); and whether 'Own this business?' shows.
// Output: ? = & @ % come back as <63> <61> <38> <64> <37>: put them back when writing the file.
(function gbpPanel(MODE, FROM) {
  try { localStorage.setItem('gbp_panel', gbpPanel.toString()); } catch (e) {}
  MODE = MODE || 'json';
  var enc = function (s) { return String(s).replace(/[?=&@%]/g, function (c) { return '<' + c.charCodeAt(0) + '>'; }); };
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
    var item = {label: label, url: u.origin + u.pathname, utm: /utm_/.test(u.search)};
    var list = row && /appointment/i.test(row.getAttribute('data-attrid')) ? appointments : SOCIAL.test(u.hostname) ? profiles : links;
    if (!list.some(function (x) { return x.url === item.url; })) list.push(item);
  });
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
    you_manage: /You manage this Business Profile/.test(bt),
    text_length: text.length,
  };
  return Object.keys(record).map(function (k) { return enc(JSON.stringify(k) + ': ' + JSON.stringify(record[k])); });
})('json');
