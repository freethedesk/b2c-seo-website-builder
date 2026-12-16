import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { checks } from './gbp-checks.mjs';
import { fixture, unclaimed } from './gbp-fixture.mjs';
import { asksOf, checkedHtml, escape, imageData, loadShots, MANAGER_NOTE, offers, ordered, parseSteps, pasteHtml, problems, reportHtml, RUN_TALK, shotsFor, show, summary, viewerOf } from './gbp-report.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalogue = JSON.parse(readFileSync(join(root, 'references/catalogue.json'), 'utf8'));
const steps = parseSteps(readFileSync(join(root, 'references/gbp/google-steps.md'), 'utf8'));
const work = mkdtempSync(join(tmpdir(), 'gbp-report-'));
after(() => rmSync(work, { recursive: true, force: true }));

/** A judged run: an unclaimed profile with a duplicate, an unanswered complaint and a missing description. */
function judged() {
  const input = unclaimed(fixture());
  input.listings.listings.push({ name: 'Harbourline plumbing', relation: 'duplicate', count: 3, ftid: '0xa:0xb' });
  input.reviews.low.push({ i: 50, name: 'K. Example', stars: 1, age: 'a month ago', days: 30, text: 'Leak came back <again>.', reply: null });
  const rows = checks({ ...input, catalogue }).map((row) => {
    const { judge, ...rest } = row;
    if (!judge) return rest;
    return { ...rest, state: rest.state === 'unchecked' ? 'pass' : rest.state === 'warn' && row.id === 'details-match-everywhere' ? 'pass' : rest.state };
  });
  const fixes = [
    { id: 'profile-description', part: null, title: 'Add a description', saw: 'None.', why: 'Most top profiles have one.', how: 'Paste this in Edit profile, then Description.', paste: [{ label: 'Description', text: 'Harbourline Plumbing fixes leaks, blocked drains and hot water systems for homes in Fremantle and nearby suburbs.' }], source: { title: 'Google: profile guidelines', url: 'https://support.google.com/business/answer/3038177', strength: 'Google policy' } },
    { id: 'profile-real', part: 'duplicates', title: 'Ask Google to merge your second listing', saw: 'A second listing with 3 reviews.', why: 'Google hides duplicates.', how: 'Ask for a merge.', source: { title: 'Duplicate profiles', url: 'https://support.google.com/business/answer/12756178', strength: 'Google policy' }, steps: ['merge', 'ownership'] },
    { id: 'negative-reviews-answered', part: 'unanswered', title: 'Reply to the complaint from a month ago', saw: '1 star: "Leak came back <again>."', why: 'Readers trust a business that answers.', how: 'Reply calmly:\n1. Thank them.\n2. Take it offline.', paste: [{ label: 'Reply to K. Example', quote: '1 star, a month ago: "Leak came back <again>."', text: 'Sorry the leak came back. Please call us on 0412 345 678 so we can look at it again.' }], source: { title: 'Google: tips for replying', url: 'https://support.google.com/business/answer/3474122', strength: 'Google advice' } },
    { id: 'profile-claimed', part: null, title: 'Claim your profile', saw: 'The profile shows "Claim this business".', why: 'Only a claimed profile shows your replies and photos.', how: 'Claim and verify it.', source: { title: 'Google: verify', url: 'javascript:alert(1)', strength: 'Google statement' } },
  ];
  return { input, rows, fixes };
}

test("Google's steps parse, and every step has its page and the date it was read", () => {
  for (const key of ['merge', 'ownership', 'remove', 'update-address', 'move-reviews', 'moved', 'appeal-merge']) {
    assert.ok(steps[key], key);
    assert.ok(steps[key].pages.length && steps[key].pages.every((page) => page.url.startsWith('https://support.google.com/')), key);
    assert.match(steps[key].read, /\d{1,2} \w+ \d{4}/, key);
    assert.ok(steps[key].steps.length >= 2, key);
  }
  assert.match(steps.merge.steps[2], /"Duplicate of another place", and pick your main profile\.$/, 'a wrapped step is joined');
});

test('the report refuses while a row waits for judgement, or a row has no fix', () => {
  const { rows, fixes } = judged();
  assert.deepEqual(problems(rows, fixes, steps), []);
  const waiting = [...rows, { id: 'profile-hours', part: '24-hours', state: 'warn', saw: '', judge: 'decide' }];
  assert.ok(problems(waiting, fixes, steps).some((line) => /still has "judge"/.test(line)));
  assert.ok(problems(waiting, fixes, steps).some((line) => /profile-hours\/24-hours is warn but no fix covers it/.test(line)));
  assert.ok(problems(rows, [...fixes, { id: 'rating-threshold', part: null, title: 'x', saw: 'x', why: 'x', how: 'x' }], steps).some((line) => /no fail, warning or advice/.test(line)));
  assert.ok(problems(rows, [{ ...fixes[1], steps: ['teleport'] }, ...fixes.slice(2), fixes[0]], steps).some((line) => /step "teleport"/.test(line)));
});

test('the claim comes first, then fails, warnings and advice', () => {
  const { rows, fixes } = judged();
  const list = ordered(rows, fixes);
  assert.deepEqual(list.map((fix) => fix.id), ['profile-claimed', 'profile-real', 'negative-reviews-answered', 'profile-description']);
  assert.deepEqual(list.map((fix) => fix.n), [1, 2, 3, 4]);
  assert.deepEqual(list.map((fix) => fix.state), ['fail', 'fail', 'fail', 'warn']);
});

/** A tiny PNG: the picture's bytes don't matter to the report, only that it is one. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const pictures = (names) => ({ taken_at: '2026-12-16', viewer: 'customer', shots: names.map((name) => ({ name, file: `shots/${name}.png`, where: name === 'search-panel' ? 'On Google Search' : 'Google Maps', data: imageData(PNG) })) });

test('the report is the issues only, one file, escaped, links only http(s) sources, and prints', () => {
  const { input, rows, fixes } = judged();
  const html = reportHtml({ business: 'Harbourline <Plumbing>', site: input.site.servedAt, profileUrl: input.profile.url, date: '15 December 2026', rows, fixes, steps });
  assert.match(html, /^<!doctype html>/);
  assert.ok(!/<link|@import|<script[^>]*\ssrc=|<img[^>]*src="(?!data:)/i.test(html), 'no stylesheet, script or picture fetched');
  assert.ok(!/url\((?!data:)/.test(html), 'fonts inlined');
  assert.match(html, /@font-face\{font-family:"Archivo"/);
  assert.match(html, /Harbourline &lt;Plumbing&gt;/);
  assert.match(html, /Leak came back &lt;again&gt;/);
  assert.ok(!html.includes('javascript:'), 'a source that is not http(s) is shown as text, never linked');
  assert.match(html, /<h1>Harbourline &lt;Plumbing&gt;<span class="masthead__second">4 fixes for your Google profile<\/span><\/h1>/, 'the cover leads with the issues');
  assert.ok(!/stat-row|stat__value/.test(html), 'no counts line');
  assert.match(html, /<a href="checked\.html"><span class="contents__n">\+<\/span><span>What passed \(\d+\)<\/span><\/a>/, 'what passed is in the contents');
  assert.match(html, /<strong class="card__label">The fix:<\/strong> Reply calmly:<\/p><ol class="steps"><li>Thank them\.<\/li><li>Take it offline\.<\/li><\/ol>/, 'numbered steps become a list');
  assert.match(html, /Google's steps\.<\/strong> <a href="https:\/\/support\.google\.com\/business\/answer\/12756178"[^>]*>Ask Google to merge two listings/, "Google's steps are linked");
  assert.ok(!html.includes('First make the two listings'), "Google's steps are not copied in");
  assert.ok(!/What was checked|Left out on purpose/.test(html), 'no passed checks in the report');
  assert.ok(!/class="more"|see them<\/a>/.test(html), 'no "What passed" box: the contents link to it');
  assert.match(html, /<footer class="credits"><span class="credit"><img class="credit__mark" src="data:image\/png;base64,[^"]+" alt="freethedesk"><span class="credit__text"><span class="credit__role">Software by<\/span><span class="credit__name credit__name--freethedesk">free<span class="wordmark__the">the<\/span>desk/, 'the byline under the hero');
  assert.match(html, /No one can promise a place in Google(&#39;|')s results/);
  assert.match(html, /@media print/);
  assert.match(html, /<h3 class="card__title">Claim your <span class="card__end">profile <span class="tag tone-fail">Fix first<\/span><\/span><\/h3>/, 'the badge is glued to the last word');
  assert.ok(html.indexOf('Claim your profile') < html.indexOf('Ask Google to merge'));
  assert.match(html, /<a href="#issue-1"><span class="contents__n">1<\/span><span>Claim your profile<\/span><\/a>/, 'the contents list every issue');
});

test('ready-to-paste text: a copy button for each part, the count against Google\'s limit, and the quote it answers', () => {
  const { rows, fixes } = judged();
  const html = reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps });
  assert.match(html, /<p class="label">Ready to paste<\/p>/);
  assert.match(html, /<span class="paste__count">\d+ of 750 characters<\/span><button type="button" class="copy" data-copy="paste-\d+">Copy<\/button>/, 'a description shows its count');
  assert.match(html, /class="paste__quote">1 star, a month ago: &quot;Leak came back &lt;again&gt;\.&quot;<\/p>/);
  assert.match(html, /<script>\ndocument\.addEventListener\('click'/, 'one inline script, for the copy buttons');
  const ids = [...html.matchAll(/data-copy="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(ids.length >= 2 && ids.every((id) => html.includes(`id="${id}"`)), 'every copy button has its text');
  const items = pasteHtml({ label: 'Additional categories', items: [{ text: 'Drainage service', note: "If your editor doesn't list it, search its first word" }, { text: 'Gas fitter', detail: 'Gas appliances <installed>' }] });
  assert.equal((items.match(/class="copy"/g) ?? []).length, 3, 'each category, and each service description, copies on its own');
  assert.match(items, /Gas appliances &lt;installed&gt;/);
  assert.match(items, /If your editor doesn&#39;t list it, search its first word/);
  const hours = pasteHtml({ label: 'Hours', hours: [{ day: 'Monday', opens: '7:00 AM', closes: '5:00 PM' }, { day: 'Sunday', closed: true }] });
  assert.match(hours, /<tr><th>Monday<\/th><td>7:00 AM to 5:00 PM<\/td><\/tr><tr><th>Sunday<\/th><td>Closed<\/td><\/tr>/);
  assert.ok(!/class="copy"/.test(hours), 'hours are set in the editor, not pasted');
});

test('a fix that is words typed into Google has them, or says why not, and a description keeps to Google\'s rules', () => {
  const { rows, fixes } = judged();
  const bare = fixes.map((fix) => (fix.id === 'profile-description' ? { ...fix, paste: undefined } : fix));
  assert.ok(problems(rows, bare, steps).some((line) => /"Add a description" is words to type into Google/.test(line)));
  assert.deepEqual(problems(rows, bare.map((fix) => (fix.id === 'profile-description' ? { ...fix, no_paste: 'The site says too little to write one from.' } : fix)), steps), []);
  const swap = (text) => fixes.map((fix) => (fix.id === 'profile-description' ? { ...fix, paste: [{ label: 'Description', text }] } : fix));
  assert.ok(problems(rows, swap('x'.repeat(751)), steps).some((line) => /750 characters at most, and this is 751/.test(line)));
  assert.ok(problems(rows, swap('Plumbing in Fremantle. See www.harbourline.example for more.'), steps).some((line) => /ban links/.test(line)));
  assert.ok(problems(rows, swap('Plumbing in Fremantle from $99 a visit.'), steps).some((line) => /ban prices/.test(line)));
  assert.ok(problems(rows, fixes.map((fix) => (fix.id === 'profile-description' ? { ...fix, paste: [{ label: 'Description', text: 'x', items: [{ text: 'y' }] }] } : fix)), steps).some((line) => /one of text, items or hours/.test(line)));
  assert.ok(problems(rows, fixes.map((fix) => (fix.id === 'profile-description' ? { ...fix, how: 'Paste it. Ask me to draft a description.' } : fix)), steps).some((line) => /take out "Ask me to draft"/.test(line)));
});

test('pictures: the cover shows the profile on Maps and Search, a card the pictures of its check, and none from a manager\'s view', () => {
  const { rows, fixes } = judged();
  const shots = pictures(['maps-panel', 'search-panel', 'maps-details', 'hours', 'listing-1', 'photos']);
  assert.deepEqual(shotsFor({ id: 'profile-real', part: 'duplicates' }, shots.shots).map((shot) => shot.name), ['listing-1']);
  assert.deepEqual(shotsFor({ id: 'profile-hours', part: '24-hours' }, shots.shots).map((shot) => shot.name), ['hours']);
  assert.deepEqual(shotsFor({ id: 'profile-real', part: 'address' }, shots.shots).map((shot) => shot.name), ['maps-details']);
  assert.deepEqual(shotsFor({ id: 'profile-real', part: 'address', shots: ['photos', 'hours'] }, shots.shots).map((shot) => shot.name), ['photos', 'hours'], 'a fix may name its own');
  assert.deepEqual(shotsFor({ id: 'review-count', part: null }, shots.shots), [], 'the cover\'s pictures are not repeated on a card');
  const html = reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps, shots });
  assert.equal((html.match(/<figure class="frame">/g) ?? []).length, 3, 'two on the cover, one on the merge card');
  const whole = reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps, shots: pictures(['maps-page', 'search-panel', 'maps-panel']) });
  assert.match(whole, /<div class="cover-shot"><p class="cover-shot__label">Your profile on Google now<\/p><div class="cover-shot__stage"><figure class="frame">.*<figure class="cover-shot__over"><img [^>]+><figcaption>On Google Search<\/figcaption>/s, 'the whole Maps page, the Search panel over its corner');
  assert.equal((whole.match(/<figure class="frame">/g) ?? []).length, 1, 'with the whole page, the Maps panel is not shown again');
  assert.match(html, /<figcaption><b>On Google Search<\/b><\/figcaption>/);
  assert.ok(!html.includes('16 December 2026'), "one date, the read's: none for the pictures");
  assert.match(html, /<li class="card has-shots" id="issue-2">\n<h3 [^\n]+\n<div class="card__shots"><p class="label">On Google now<\/p><figure class="frame">.*\n<div class="card__words">/, 'the picture comes before the words, to float beside them');
  const pasted = html.split('id="issue-').find((card) => card.includes('Reply to K. Example'));
  assert.ok(pasted.indexOf('card__words') < pasted.indexOf('card__paste') && pasted.indexOf('card__paste') < pasted.indexOf('class="sources"'), 'then the words to paste, then the source');
  assert.ok(problems(rows, fixes.map((fix) => (fix.id === 'profile-claimed' ? { ...fix, shots: ['nowhere'] } : fix)), steps, shots).some((line) => /picture "nowhere", which data\/shots\.json lacks/.test(line)));
  const owner = reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps, shots: { ...shots, viewer: 'manager' } });
  assert.ok(!owner.includes('<figure'), "a manager's view is never shown as a customer's");
  assert.ok(!/No pictures|this Chrome/.test(owner), 'nothing about the run');
});

test('a picture file is read as PNG, JPEG or WebP, and one missing or outside the folder is left out', () => {
  assert.match(imageData(PNG), /^data:image\/png;base64,/);
  assert.match(imageData(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), /^data:image\/jpeg;base64,/);
  assert.equal(imageData(Buffer.from('<svg onload="x">')), null);
  const dir = join(work, 'pictures');
  mkdirSync(join(dir, 'data'), { recursive: true });
  mkdirSync(join(dir, 'shots'), { recursive: true });
  writeFileSync(join(dir, 'shots/hours.png'), PNG);
  writeFileSync(join(dir, 'data/shots.json'), JSON.stringify({ taken_at: '2026-12-15', viewer: 'customer', shots: [{ name: 'hours', file: 'shots/hours.png' }, { name: 'photos', file: 'shots/photos.png' }, { name: 'away', file: '../../away.png' }] }));
  const said = [];
  const shots = loadShots(dir, (line) => said.push(line));
  assert.ok(shots.shots[0].data.startsWith('data:image/png'));
  assert.ok(!shots.shots[1].data && !shots.shots[2].data);
  assert.equal(said.length, 2);
});

test('checked.html has what passed, what could not be checked and what is left out, and no issues', () => {
  const { input, rows } = judged();
  const all = [...rows.filter((row) => row.id !== 'profile-opening-date'), { id: 'profile-opening-date', part: null, state: 'unchecked', saw: '', why: 'the public profile shows no opening date' }];
  const html = checkedHtml({ business: 'Harbourline Plumbing', site: input.site.servedAt, date: '15 December 2026', rows: all, catalogue });
  assert.ok(!/<script|<link|@import/i.test(html));
  assert.match(html, new RegExp(`${all.filter((row) => row.state === 'pass').length} checks passed`));
  assert.match(html, /\d+ couldn(&#39;|')t be checked/);
  assert.match(html, /the public profile shows no opening date/);
  assert.match(html, /Left out on purpose/);
  assert.match(html, /<a href="report\.html">the report<\/a>/);
  assert.ok(!html.includes('Claim your profile'), 'no issues on the passed page');
});

test('the summary lists the issues, and the menu offers what has no ready text, then what passed', () => {
  const { rows, fixes } = judged();
  assert.deepEqual(offers(rows, fixes).map((offer) => offer.key), ['merges'], 'the replies and the description are ready in the report');
  assert.deepEqual(offers(rows).map((offer) => offer.key), ['review-replies', 'description', 'merges']);
  const text = summary({ business: 'Harbourline Plumbing', rows, fixes });
  assert.match(text, /^Harbourline Plumbing's Google profile: 4 issues \(3 to fix first, 1 worth fixing\)\. Nothing was changed on Google\.\n- Claim your profile \[Fix first\]\n/);
  assert.match(text, /- Add a description \[Worth fixing\] \(text ready to paste\)/);
  assert.match(text, /\nWhat next\?\n1\. Draft the merge and ownership requests\n2\. Rewrite one of the ready-to-paste texts \(say which, and how\)\n3\. Show Google's steps for your merges and moves\n4\. See everything that passed \(\d+ checks\)/);
  assert.match(show('fixes', { rows, fixes, steps }), /^1\. Claim your profile \[Fix first\]/);
  assert.match(show('paste', { rows, fixes, steps }), /Description:\n  Harbourline Plumbing fixes leaks/);
  assert.match(show('steps', { rows, fixes, steps }), /Ask Google to merge two listings/);
  assert.match(show('checked', { rows, fixes, steps }), /^Passed \(\d+\):\n- /);
  assert.ok(!show('checked', { rows, fixes, steps }).includes('Claim your profile'));
  assert.throws(() => show('everything', { rows, fixes, steps }), /--show takes/);
  assert.equal(escape(`"a" & 'b'`), '&quot;a&quot; &amp; &#39;b&#39;');
});

test('run on a folder: it writes report.html and checked.html and prints the menu, and refuses rows still to judge', async () => {
  const { input, rows, fixes } = judged();
  const dir = join(work, 'harbourline');
  mkdirSync(join(dir, 'data'), { recursive: true });
  writeFileSync(join(dir, 'data/checks.json'), JSON.stringify({ checked_at: '2026-12-15T02:00:00Z', business: 'Harbourline Plumbing', rows }));
  writeFileSync(join(dir, 'data/fixes.json'), JSON.stringify({ fixes }));
  writeFileSync(join(dir, 'data/profile.json'), JSON.stringify(input.profile));
  writeFileSync(join(dir, 'data/listings.json'), JSON.stringify(input.listings));
  const run = (...args) => promisify(execFile)('node', [join(root, 'scripts/gbp-report.mjs'), '--dir', dir, ...args]);
  const { stdout } = await run();
  assert.match(stdout, /4 issues/);
  assert.match(stdout, /\d\. See everything that passed/);
  assert.match(readFileSync(join(dir, 'report.html'), 'utf8'), /Harbourline Plumbing: Google Business Profile audit/);
  assert.match(readFileSync(join(dir, 'checked.html'), 'utf8'), /Harbourline Plumbing: what passed/);
  assert.match((await run('--show', 'checked')).stdout, /Left out on purpose:/);
  writeFileSync(join(dir, 'data/checks.json'), JSON.stringify({ business: 'Harbourline Plumbing', rows: [...rows, { id: 'profile-hours', part: 'x', state: 'warn', saw: '', judge: 'decide' }] }));
  await assert.rejects(run(), /still has "judge"/);
});

test("a fix's \"Ask me to draft\" brings its draft to the menu, and one the menu can't draft is refused", () => {
  const { rows, fixes } = judged();
  const address = { id: 'profile-real', part: 'address', state: 'advise', saw: 'x' };
  const fix = { id: 'profile-real', part: 'address', title: 'Show your street or your suburbs', saw: 'x', why: 'x', how: 'Remove the address and set the suburbs you serve. Ask me to draft the service area.' };
  assert.deepEqual(asksOf(fix), ['the service area']);
  assert.ok(offers([...rows, address], [...fixes, fix]).some((offer) => offer.key === 'service-area'), 'an address issue offers the service area');
  assert.ok(offers(rows, [...fixes, { ...fix, id: 'profile-hours', part: 'closed' }]).some((offer) => offer.key === 'service-area'), 'any fix asking for it does');
  assert.deepEqual(problems([...rows, address], [...fixes, fix], steps), []);
  const odd = { ...fix, how: 'Ask me to draft a press release.' };
  assert.ok(problems([...rows, address], [...fixes, odd], steps).some((line) => /a press release", which no draft on the menu is/.test(line)));
  const ask = fixes.map((fix) => (fix.id === 'negative-reviews-answered' ? { ...fix, paste: undefined, no_paste: 'Asked for on the menu.', how: 'Reply calmly. Ask me to draft it.' } : fix));
  assert.deepEqual(problems(rows, ask, steps), [], '"Ask me to draft it" under a complaint is the replies draft');
});

test('a read made signed in as a manager says so in the report, on the passed page and in the summary', () => {
  const { input, rows, fixes } = judged();
  assert.equal(viewerOf({ place: { flags: { you_manage: true } } }), 'manager');
  assert.equal(viewerOf({ viewer: 'customer', panel: { you_manage: false } }), 'customer');
  const html = reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps, viewer: 'manager' });
  assert.ok(html.includes(escape(MANAGER_NOTE)));
  assert.match(checkedHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, catalogue, viewer: 'manager' }), /signed in as one of the profile&#39;s managers|signed in as one of the profile's managers/);
  assert.ok(summary({ business: 'Harbourline Plumbing', rows, fixes, viewer: 'manager' }).includes(MANAGER_NOTE));
  assert.ok(!reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps }).includes(escape(MANAGER_NOTE)));
  assert.ok(input);
});

test("a note about the run, not the business, is refused, in fixes.json and shots.json", () => {
  const { rows, fixes } = judged();
  for (const note of ["the rest of the 20 couldn't be filled, as OpenStreetMap didn't answer", "Taken a day after the read: the order differs", 'The page timed out']) assert.match(note, RUN_TALK, note);
  for (const note of ['Named on your home page, 1.4 km', "Held by all 5 top businesses for \"IT support\". If your editor doesn't list it, search its first word.", 'Where you are based, 0.8 km from your pin']) assert.doesNotMatch(note, RUN_TALK, note);
  const noted = fixes.map((fix) => (fix.id === 'profile-description' ? { ...fix, paste: [{ ...fix.paste[0], note: "The site couldn't be read in full." }] } : fix));
  assert.ok(problems(rows, noted, steps).some((line) => /paste "Description": its note .* is about the run/.test(line)));
  const shots = pictures(['hours']);
  shots.shots[0].note = 'Taken a day after the read';
  assert.ok(problems(rows, fixes, steps, shots).some((line) => /picture "hours" in data\/shots\.json: its note/.test(line)));
  assert.deepEqual(problems(rows, fixes, steps, pictures(['hours'])), []);
});
