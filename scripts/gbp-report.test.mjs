import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { checks, inReviewsCard, SITE_ONLY } from './gbp-checks.mjs';
import { fixture, unclaimed } from './gbp-fixture.mjs';
import { asksOf, escape, newRun, LABEL, RISK, riskOf, imageData, loadShots, MANAGER_NOTE, markers, offers, ordered, parseSteps, pasteHtml, problems, rankBand, reportHtml, REVIEW_LINK_WHERE, reviewLink, rowFor, RUN_TALK, runNotes, scorecard, SITE_LINK, scorecardHtml, shotsFor, show, summary, viewerOf, withReviewLink } from './gbp-report.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalogue = JSON.parse(readFileSync(join(root, 'references/catalogue.json'), 'utf8'));
const steps = parseSteps(readFileSync(join(root, 'references/gbp/google-steps.md'), 'utf8'));
const work = mkdtempSync(join(tmpdir(), 'gbp-report-'));
after(() => rmSync(work, { recursive: true, force: true }));

/** A judged run: an unclaimed profile with a duplicate, an unanswered complaint and a missing description. */
function judged() {
  const input = unclaimed(fixture());
  input.services = { services: [{ name: 'Blocked drains', search: 'blocked drains' }, { name: 'Hot water repairs', search: 'hot water repairs' }] };
  input.listings.listings.push({ name: 'Harbourline plumbing', relation: 'duplicate', count: 3, ftid: '0xa:0xb' });
  input.reviews.low.push({ i: 50, name: 'K. Example', stars: 1, age: 'a month ago', days: 30, text: 'Leak came back <again>.', reply: null });
  const rows = checks({ ...input, catalogue }).map((row) => {
    const { judge, ...rest } = row;
    if (!judge) return rest;
    return { ...rest, state: rest.state === 'unchecked' ? 'pass' : rest.state === 'warn' && row.id === 'details-match-everywhere' ? 'pass' : rest.state };
  });
  const fixes = [
    { id: 'profile-description', part: null, title: 'Add a description', saw: 'None.', why: 'Most top profiles have one.', risk: { level: 'none' }, how: 'Paste this in Edit profile, then Description.', paste: [{ label: 'Description', text: 'Harbourline Plumbing fixes leaks, blocked drains and hot water systems for homes in Fremantle and nearby suburbs.' }], source: { title: 'Google: profile guidelines', url: 'https://support.google.com/business/answer/3038177', strength: 'Google policy' } },
    { id: 'profile-real', part: 'duplicates', title: 'Ask Google to merge your second listing', saw: 'A second listing with 3 reviews.', why: 'Google hides duplicates.', risk: { level: 'medium', text: 'If the wrong listing goes, its reviews go with it.' }, how: 'Ask for a merge.', source: { title: 'Duplicate profiles', url: 'https://support.google.com/business/answer/12756178', strength: 'Google policy' }, steps: ['merge', 'ownership'] },
    { id: 'negative-reviews-answered', part: 'unanswered', title: 'Reply to the complaint from a month ago', saw: '1 star: "Leak came back <again>."', why: 'Readers trust a business that answers.', risk: { level: 'none' }, how: 'Reply calmly:\n1. Thank them.\n2. Take it offline.', paste: [{ label: 'Reply to K. Example', quote: '1 star, a month ago: "Leak came back <again>."', text: 'Sorry the leak came back. Please call us on 0412 345 678 so we can look at it again.' }], source: { title: 'Google: tips for replying', url: 'https://support.google.com/business/answer/3474122', strength: 'Google advice' } },
    { id: 'profile-claimed', part: null, title: 'Claim your profile', saw: 'The profile shows "Claim this business".', why: 'Only a claimed profile shows your replies and photos.', risk: { level: 'none' }, how: 'Claim and verify it.', source: { title: 'Google: verify', url: 'javascript:alert(1)', strength: 'Google statement' } },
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
  assert.match(steps.merge.steps[4], /"Duplicate of another place", and pick your main profile\.$/, 'a wrapped step is joined');
  assert.match(steps.merge.steps[1], /can't be undone, can go the wrong way, can lose photos and can take months/, 'a merge carries its warning');
  assert.match(steps.remove.title, /few reviews or a low rating/, 'a duplicate with few reviews or a low rating is removed');
});

test('the report refuses while a row waits for judgement, or a row has no fix', () => {
  const { rows, fixes } = judged();
  assert.deepEqual(problems(rows, fixes, steps), []);
  const waiting = [...rows, { id: 'profile-hours', part: '24-hours', state: 'warn', saw: '', judge: 'decide' }];
  assert.ok(problems(waiting, fixes, steps).some((line) => /still has "judge"/.test(line)));
  assert.ok(problems(waiting, fixes, steps).some((line) => /profile-hours\/24-hours is warn but no fix covers it/.test(line)));
  assert.ok(problems(rows, [...fixes, { id: 'profile-hours', part: 'closed', title: 'x', saw: 'x', why: 'x', how: 'x' }], steps).some((line) => /no fail or warning/.test(line)));
  assert.ok(problems(rows, [{ ...fixes[1], steps: ['teleport'] }, ...fixes.slice(2), fixes[0]], steps).some((line) => /step "teleport"/.test(line)));
});

test('the claim comes first, then fails, then warnings', () => {
  const { rows, fixes } = judged();
  const list = ordered(rows, fixes);
  assert.deepEqual(list.map((fix) => fix.id), ['profile-claimed', 'profile-real', 'negative-reviews-answered', 'profile-description']);
  assert.deepEqual(list.map((fix) => fix.n), [1, 2, 3, 4]);
  assert.deepEqual(list.map((fix) => fix.state), ['fail', 'fail', 'fail', 'warn']);
});

test('a card is Fix first or Worth fixing: no other level, and a row in another state is refused', () => {
  const { rows, fixes } = judged();
  assert.deepEqual(Object.keys(LABEL).filter((state) => !['pass', 'unchecked'].includes(state)), ['fail', 'warn']);
  const photos = { id: 'profile-photos-own', part: 'counts', state: 'warn', saw: 'Fewer than 3 of the team.' };
  const fix = { id: 'profile-photos-own', part: 'counts', title: 'Add photos of your team', saw: 'x', why: 'x', risk: { level: 'none' }, how: 'Add 3.' };
  assert.deepEqual(problems([...rows, photos], [...fixes, fix], steps), []);
  const html = reportHtml({ business: 'Harbourline Plumbing', date: '19 December 2026', rows: [...rows, photos], fixes: [...fixes, fix], steps });
  assert.ok(html.includes('Add photos of your <span class="card__end">team <span class="tag tone-warn">Worth fixing</span>'), 'a warning shows as Worth fixing');
  assert.ok(!/suggestion/i.test(html.replace(/<style>[\s\S]*?<\/style>/, '') + summary({ business: 'Harbourline Plumbing', rows: [...rows, photos], fixes: [...fixes, fix] })), 'no suggestions');
  assert.ok(problems([...rows, { ...photos, state: 'advise' }], fixes, steps).some((line) => /profile-photos-own\/counts is "advise", which is no state/.test(line)));
});

test('a card is a change made in the Google profile: a fix on the website alone is refused, and the chat lists it as a site note', () => {
  const { rows, fixes } = judged();
  const address = { id: 'details-match-everywhere', part: 'address', state: 'warn', saw: 'The profile shows 12 Wharf St; the site shows no street address.', site_only: true };
  const ask = { id: 'reviews-ask-allowed', part: null, state: 'fail', saw: 'The site offers a free coffee for a review.' };
  const all = [...rows.filter((row) => !['details-match-everywhere/address', 'reviews-ask-allowed/'].includes(`${row.id}/${row.part ?? ''}`)), address, ask];
  assert.deepEqual(problems(all, fixes, steps), [], 'a site note needs no fix');
  const card = (row) => ({ id: row.id, part: row.part, title: 'Put your street address on your website', saw: 'x', why: 'x', risk: { level: 'none' }, how: 'Add it to the footer.' });
  for (const row of [address, ask]) assert.ok(problems(all, [...fixes, card(row)], steps).some((line) => /whose fix is on the website, not in the Google profile/.test(line)), `${row.id} is refused`);
  assert.equal(ordered(all, fixes).length, fixes.length, 'no card for either');
  const chat = summary({ business: 'Harbourline Plumbing', rows: all, fixes });
  assert.match(chat, /^Harbourline Plumbing's Google profile: 4 issues /, 'the tally counts the profile\'s issues only');
  assert.match(chat, /\nFor the website, not the Google profile, so not in the report: The profile shows 12 Wharf St; the site shows no street address\. The site offers a free coffee for a review\.\n/);
  assert.match(show('checked', { rows: all, fixes, steps }), /\nFor the website, not the Google profile \(2\):\n- details-match-everywhere \(address\): The profile shows 12 Wharf St/);
  assert.ok(!offers([...all, { ...address, id: 'profile-real' }], fixes).some((offer) => offer.key === 'service-area'), 'a site note brings no draft');
});

/** A tiny PNG: the picture's bytes don't matter to the report, only that it is one. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const pictures = (names) => ({ taken_at: '2026-12-16', viewer: 'customer', shots: names.map((name) => ({ name, file: `shots/${name}.png`, where: 'Google Maps', data: imageData(PNG) })) });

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
  assert.ok(!/checked\.html|What passed|What was checked|Left out on purpose/.test(html), 'nothing of what passed: the chat shows it');
  assert.ok(!/class="closing"|Read from Google Search and Maps/.test(html), 'no closing line under the cards');
  assert.match(html, /<strong class="card__label">The fix:<\/strong> Reply calmly:<\/p><ol class="steps"><li>Thank them\.<\/li><li>Take it offline\.<\/li><\/ol>/, 'numbered steps become a list');
  assert.match(html, /Google's steps\.<\/strong> <a href="https:\/\/support\.google\.com\/business\/answer\/12756178"[^>]*>Ask Google to merge two listings/, "Google's steps are linked");
  assert.ok(!html.includes('Make the two listings show the same details'), "Google's steps are not copied in");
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

test('pictures: the hero shows the Maps panel, a card the pictures of its check, and none from a manager\'s view', () => {
  const { rows, fixes } = judged();
  const shots = pictures(['maps-panel', 'maps-details', 'hours', 'listing-1', 'photos']);
  assert.deepEqual(shotsFor({ id: 'profile-real', part: 'duplicates' }, shots.shots).map((shot) => shot.name), ['listing-1']);
  assert.deepEqual(shotsFor({ id: 'profile-hours', part: '24-hours' }, shots.shots).map((shot) => shot.name), ['hours']);
  assert.deepEqual(shotsFor({ id: 'details-match-everywhere', part: 'address' }, shots.shots).map((shot) => shot.name), ['maps-details']);
  assert.deepEqual(shotsFor({ id: 'details-match-everywhere', part: 'address', shots: ['photos', 'hours'] }, shots.shots).map((shot) => shot.name), ['photos', 'hours'], 'a fix may name its own');
  assert.deepEqual(shotsFor({ id: 'review-count', part: null }, shots.shots), [], 'the hero\'s picture is not repeated on a card');
  const html = reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps, shots });
  assert.equal((html.match(/<figure class="frame">/g) ?? []).length, 1, 'one on the merge card');
  assert.match(html, /<div class="cover hero hero--shot"><div class="hero__text"><header class="masthead">.*<\/header><\/div><figure class="frame hero__shot">.*<\/div><\/div><\/figure><\/div><footer class="credits">/s, 'the Maps panel beside the title, the byline under');
  assert.ok(!html.includes('as any customer sees it'), 'no caption under the Maps panel');
  assert.ok(!html.includes('class="hero__pin"'), 'no row boxes recorded, no markers');
  assert.match(html, /<figcaption><b>Google Maps<\/b><\/figcaption>/);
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

test('the summary lists the issues, and the menu offers what has no ready text, then what passed', () => {
  const { rows, fixes } = judged();
  assert.deepEqual(offers(rows, fixes).map((offer) => offer.key), ['merges'], 'the replies and the description are ready in the report');
  assert.deepEqual(offers(rows).map((offer) => offer.key), ['review-replies', 'description', 'merges']);
  const text = summary({ business: 'Harbourline Plumbing', rows, fixes });
  assert.match(text, /^Harbourline Plumbing's Google profile: 4 issues \(3 to fix first, 1 worth fixing\)\. Nothing was changed on Google\.\n- Claim your profile \[Fix first\]\n/);
  assert.match(text, /- Add a description \[Worth fixing\] \(text ready to paste\)/);
  assert.match(text, /\nWhat next\?\n1\. Draft the merge, removal and ownership requests\n2\. Rewrite one of the ready-to-paste texts \(say which, and how\)\n3\. Show Google's steps for your merges, removals and moves\n4\. See everything that passed \(\d+ checks\)/);
  assert.match(show('fixes', { rows, fixes, steps }), /^1\. Claim your profile \[Fix first\]/);
  assert.match(show('paste', { rows, fixes, steps }), /Description:\n  Harbourline Plumbing fixes leaks/);
  assert.match(show('steps', { rows, fixes, steps }), /Ask Google to merge two listings/);
  assert.match(show('checked', { rows, fixes, steps }), /^Passed \(\d+\):\n- /);
  assert.ok(!show('checked', { rows, fixes, steps }).includes('Claim your profile'));
  assert.throws(() => show('everything', { rows, fixes, steps }), /--show takes/);
  assert.equal(escape(`"a" & 'b'`), '&quot;a&quot; &amp; &#39;b&#39;');
});

test('run on a folder: it writes report.html alone and prints the menu, what passed is shown in the chat, and it refuses rows still to judge', async () => {
  const { input, rows, fixes } = judged();
  const dir = join(work, 'harbourline');
  mkdirSync(join(dir, 'data'), { recursive: true });
  writeFileSync(join(dir, 'data/checks.json'), JSON.stringify({ checked_at: '2026-12-15T02:00:00Z', business: 'Harbourline Plumbing', rows }));
  writeFileSync(join(dir, 'data/fixes.json'), JSON.stringify({ fixes }));
  writeFileSync(join(dir, 'data/profile.json'), JSON.stringify(input.profile));
  writeFileSync(join(dir, 'data/listings.json'), JSON.stringify(input.listings));
  const run = (...args) => promisify(execFile)('node', [join(root, 'scripts/gbp-report.mjs'), '--dir', dir, ...args]);
  writeFileSync(join(dir, 'data/rivals.json'), JSON.stringify({ ...input.rivals, dropped: [{ service: 'business automation', reason: 'its results were another trade' }] }));
  const { stdout } = await run();
  assert.match(stdout, /4 issues/);
  assert.ok(!/business automation|left out/.test(stdout), 'the chat says nothing of the run');
  assert.match(readFileSync(join(dir, '.handoff/notes.md'), 'utf8'), /\n- "business automation" left out: its results were another trade\.\n/, 'the run notes name a search left out');
  assert.ok(!/business automation/.test(readFileSync(join(dir, 'report.html'), 'utf8')), 'the report does not');
  assert.match(stdout, /\d\. See everything that passed/);
  assert.match(readFileSync(join(dir, 'report.html'), 'utf8'), /Harbourline Plumbing: Google Business Profile audit/);
  assert.ok(!existsSync(join(dir, 'checked.html')), 'no page of what passed');
  const passed = (await run('--show', 'checked')).stdout;
  assert.match(passed, /^Passed \(\d+\):\n- /);
  assert.match(passed, /Left out on purpose:/);
  writeFileSync(join(dir, 'data/checks.json'), JSON.stringify({ business: 'Harbourline Plumbing', rows: [...rows, { id: 'profile-hours', part: 'x', state: 'warn', saw: '', judge: 'decide' }] }));
  await assert.rejects(run(), /still has "judge"/);
});

test('a shop front\'s service-area suburbs: a card with the suburbs to paste, its risk none', () => {
  const { rows, fixes } = judged();
  const suburbs = { id: 'service-area-set', part: 'suburbs', state: 'warn', saw: 'Google shows no service area for this profile: none of its 20 are set.' };
  const fix = {
    id: 'service-area-set', part: 'suburbs', title: 'Fill all 20 service-area suburbs', saw: 'Google lists no service-area suburbs for you.',
    why: 'It shows customers the suburbs you cover.', risk: { level: 'none' },
    how: '1. In your Business Profile, open Edit profile, then Location, then Edit next to "Service area".\n2. Add these, nearest first, until you have 20.\n3. Your address stays: the suburbs go beside it.',
    paste: [{ label: 'Service-area suburbs', items: [{ text: 'Example Suburb 1 WA', note: '0 km' }, { text: 'Example Suburb 2 WA', note: '2 km' }] }],
    source: { title: 'Google: service areas', url: 'https://support.google.com/business/answer/9157481', strength: "Google's advice" },
  };
  assert.equal(riskOf(fix), 'none');
  assert.equal(riskOf({ id: 'service-area-set', part: null }), 'medium', 'an old radius stays medium');
  assert.deepEqual(problems([...rows, suburbs], [...fixes, fix], steps), []);
  assert.ok(!offers([...rows, suburbs], [...fixes, fix]).some((offer) => offer.key === 'service-area'), 'ready in the report, so no draft offered');
});

test("a fix's \"Ask me to draft\" brings its draft to the menu, and one the menu can't draft is refused", () => {
  const { rows, fixes } = judged();
  const address = { id: 'service-area-set', part: 'suburbs', state: 'warn', saw: 'x' };
  const fix = { id: 'service-area-set', part: 'suburbs', title: 'List the suburbs you serve, up to 20', saw: 'x', why: 'x', risk: { level: 'medium', text: 'x' }, no_paste: 'Asked for on the menu.', how: 'Add the suburbs you serve. Ask me to draft the service area.' };
  assert.deepEqual(asksOf(fix), ['the service area']);
  assert.ok(offers([...rows, address], [...fixes, fix]).some((offer) => offer.key === 'service-area'), 'a service-area issue offers the service area');
  assert.ok(!offers([...rows, { id: 'details-match-everywhere', part: 'address', state: 'fail', saw: 'x' }], fixes).some((offer) => offer.key === 'service-area'), 'an address issue alone never does');
  assert.ok(offers(rows, [...fixes, { ...fix, id: 'profile-hours', part: 'closed' }]).some((offer) => offer.key === 'service-area'), 'any fix asking for it does');
  assert.deepEqual(problems([...rows, address], [...fixes, fix], steps), []);
  const odd = { ...fix, how: 'Ask me to draft a press release.' };
  assert.ok(problems([...rows, address], [...fixes, odd], steps).some((line) => /a press release", which no draft on the menu is/.test(line)));
  const ask = fixes.map((fix) => (fix.id === 'negative-reviews-answered' ? { ...fix, paste: undefined, no_paste: 'Asked for on the menu.', how: 'Reply calmly. Ask me to draft it.' } : fix));
  assert.deepEqual(problems(rows, ask, steps), [], '"Ask me to draft it" under a complaint is the replies draft');
  const removal = fixes.map((fix) => (fix.id === 'profile-real' ? { ...fix, how: 'Ask Google to remove it. Ask me to draft the merge or removal requests.' } : fix));
  assert.deepEqual(problems(rows, removal, steps), [], 'the duplicates fix asks for the merge or removal requests');
  assert.deepEqual(offers(rows, removal).map((offer) => offer.key), ['merges']);
});

test('a read made signed in as a manager says so in the report and in the run notes', () => {
  const { rows, fixes } = judged();
  assert.equal(viewerOf({ place: { flags: { you_manage: true } } }), 'manager');
  assert.equal(viewerOf({ viewer: 'customer', panel: { you_manage: false } }), 'customer');
  const html = reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps, viewer: 'manager' });
  assert.ok(html.includes(escape(MANAGER_NOTE)));
  assert.ok(!summary({ business: 'Harbourline Plumbing', rows, fixes, viewer: 'manager' }).includes(MANAGER_NOTE), 'not in the chat');
  assert.deepEqual(runNotes({ rows, viewer: 'manager' }), [MANAGER_NOTE], 'in the run notes');
  assert.ok(!reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps }).includes(escape(MANAGER_NOTE)));
});

test("a note about the run, not the business, is refused, in fixes.json and shots.json", () => {
  const { rows, fixes } = judged();
  for (const note of ["the rest of the 20 couldn't be filled, as OpenStreetMap didn't answer", "Taken a day after the read: the order differs", 'The page timed out']) assert.match(note, RUN_TALK, note);
  for (const note of ['Named on your home page, 1.4 km', "Held by all 5 top businesses for \"IT support\". If your editor doesn't list it, search its first word.", 'Where you are based, 0.8 km from your pin']) assert.doesNotMatch(note, RUN_TALK, note);
  const noted = fixes.map((fix) => (fix.id === 'profile-description' ? { ...fix, paste: [{ ...fix.paste[0], note: "The site couldn't be read in full." }] } : fix));
  assert.ok(problems(rows, noted, steps).some((line) => /paste "Description": .* is about the run/.test(line)));
  const shots = pictures(['hours']);
  shots.shots[0].note = 'Taken a day after the read';
  assert.ok(problems(rows, fixes, steps, shots).some((line) => /picture "hours" in data\/shots\.json: .* is about the run/.test(line)));
  assert.deepEqual(problems(rows, fixes, steps, pictures(['hours'])), []);
});

test("a picture's note that says the site links to or embeds the listing is refused", () => {
  const { rows, fixes } = judged();
  for (const note of ["The site's map links to this listing", 'The website embeds this listing', 'Your site points to it']) assert.match(note, SITE_LINK, note);
  for (const note of ['The profile shows no website link', 'Same name and phone as the main profile', 'The website row is empty']) assert.doesNotMatch(note, SITE_LINK, note);
  const shots = pictures(['hours']);
  shots.shots[0].note = "The site's map links to this listing";
  assert.ok(problems(rows, fixes, steps, shots).some((line) => /picture "hours" in data\/shots\.json: .* says the site links to or embeds the listing/.test(line)));
});

/** Rivals for two searches, and the business's own figures, as the profile step writes them. */
const rival = (position, rating, count, categories) => ({ name: `Rival ${position}`, position, rating, count, categories });
const field = () => ({
  services: [
    { service: 'plumber', rows_loaded: 60, business_position: 4, rivals: [rival(1, 4.9, 120, ['Plumber', 'Drainage service']), rival(2, 4.7, 40, ['Plumber']), rival(3, 5, 12, ['Plumber', 'Drainage service', 'Gas fitter']), rival(5, 4.8, 300, ['Plumber', 'Drainage service']), rival(6, 4.6, 80, ['Plumber']), rival(7, 4.2, 9, ['Plumber'])] },
    { service: 'blocked drains', rows_loaded: 40, business_position: null, rivals: [rival(1, 5, 20, ['Plumber', 'Drainage service']), rival(2, 4.5, 60, ['Plumber', 'Drainage service'])] },
  ],
});
const owner = { place: { rating: 4.8, count: 50, categories: ['Plumber'] } };

test('the scorecard: where you rank in each search, your figures in the You column, the top 5\'s middle figures', () => {
  const card = scorecard(field(), owner);
  const [plumber, drains] = card.searches;
  assert.equal(plumber.n, 5, 'the top 5 only, by position');
  assert.deepEqual(plumber.rating, { median: 4.8, min: 4.6, max: 5, n: 5 });
  assert.deepEqual(plumber.count, { median: 80, min: 12, max: 300, n: 5 });
  assert.deepEqual(plumber.categories, { median: 2, min: 1, max: 3, n: 5 });
  assert.equal(plumber.position, 4);
  assert.deepEqual(drains.rating, { median: 4.75, min: 4.5, max: 5, n: 2 }, 'fewer than 5: what there is');
  assert.equal(drains.position, null);
  assert.deepEqual(card.me, { rating: 4.8, count: 50, categories: 1 });
  const html = scorecardHtml(card);
  assert.match(html, /<div class="hero__card"><p class="hero__label">You against the median of the top businesses for 2 queries<\/p><div class="sc"/, 'the searches differ in size: no count named');
  assert.match(scorecardHtml(scorecard({ services: [field().services[0], { ...field().services[0], service: 'gas fitter' }] }, owner)), /<p class="hero__label">You against the median of the top 5 businesses for 2 queries<\/p>/);
  assert.match(scorecardHtml(scorecard({ services: [field().services[0]] }, owner)), /<p class="hero__label">You against the median of the top 5 businesses for 1 query<\/p>/);
  assert.match(html, /<div class="sc__cell sc__head sc__side" style="--o:0"><span class="sc__kicker">Searched on Maps<\/span><\/div>/, 'the top-left box only says where');
  assert.match(html, /<span class="sc__query">“plumber”<\/span><\/div>/, 'a search\'s header is the search in quotes');
  assert.match(html, /<span class="sc__label">Where you rank<\/span><\/div><div class="sc__cell sc__mine"><\/div>/, 'the first row, its You cell empty');
  assert.match(html, /<div class="sc__cell sc__head sc--fail" style="--o:20"><span class="sc__query">“blocked drains”/);
  assert.ok(!/first \d|of the first|among the|4th/.test(html), 'no exact place and no count of rows');
  assert.match(html, /<div class="sc__cell sc__head sc__mine"><span class="sc__kicker">You<\/span><\/div><div class="sc__cell sc__head /, 'the You column headed You, beside the search names');
  assert.ok(!/sc__strip|typical/.test(html), 'no label strip');
  assert.match(html, /<span class="sc__label">Rating<\/span><\/div><div class="sc__cell sc__mine"><span class="sc__val">4\.8<\/span><\/div>/, 'your figure in the You column, not under the row name');
  assert.match(html, /<span class="sc__label">Reviews<\/span><\/div><div class="sc__cell sc__mine"><span class="sc__val">50<\/span>/);
  assert.match(html, /<span class="sc__label">Number of categories<\/span><\/div><div class="sc__cell sc__mine"><span class="sc__val">1<\/span>/);
  assert.match(html, /title="top 5: 4\.6 to 5\.0"><span class="sc__val">4\.8<\/span><span class="tag chip--level">Level<\/span>/);
  assert.match(html, /<span class="sc__val">80<\/span><span class="tag chip--behind">Behind<\/span>/);
  assert.match(html, /<span class="sc__val">4\.8<\/span><span class="tag chip--ahead">Ahead<\/span>/, 'a middle figure of 4.75 shows as 4.8, the comparison on the figure itself');
  assert.ok(!/dots|sc__frac|not on yours|of 5<\/span>/.test(html), 'no category rows');
  assert.ok(!/You&#39;re/.test(html), 'the pills are one short word, to sit beside the figure');
});

test('where you rank is a band: top 3 green, top 10 amber, to 20th low and further or not found very low, both red', () => {
  const bands = [[1, 'good', 'Top 3'], [3, 'good', 'Top 3'], [4, 'warn', 'Top 10'], [10, 'warn', 'Top 10'], [11, 'fail', 'Low'], [20, 'fail', 'Low'], [21, 'fail', 'Very low'], [89, 'fail', 'Very low'], [null, 'fail', 'Very low']];
  for (const [position, tone, word] of bands) {
    assert.deepEqual(rankBand(position), { tone, word }, `position ${position}`);
    const one = field().services[0];
    const html = scorecardHtml(scorecard({ services: [{ ...one, business_position: position }] }, owner));
    assert.match(html, new RegExp(`<span class="sc__band sc--${tone}">${word}</span>`), `position ${position} in the cell`);
    assert.match(html, new RegExp(`<div class="sc__cell sc__head sc--${tone}" style="--o:10">`), `position ${position} on the top bar`);
  }
});

test('the scorecard never makes up a figure: a missing one is left blank, and no rivals at all leaves it out', () => {
  const thin = field();
  thin.services[1].rivals.forEach((entry) => delete entry.rating);
  delete thin.services[1].rows_loaded;
  const card = scorecard(thin, { place: { rating: null, categories: ['Plumber'] } });
  assert.equal(card.searches[1].rating, null);
  assert.equal(card.me.rating, null);
  assert.equal(card.me.count, null);
  const html = scorecardHtml(card);
  assert.match(html, /<span class="sc__band sc--fail">Very low<\/span>/, 'not found, with no rows loaded either: very low');
  assert.match(html, /<span class="sc__label">Rating<\/span><\/div><div class="sc__cell sc__mine"><\/div>/, 'no rating of your own, an empty You cell');
  assert.ok(!/sc__you/.test(html.split('>Rating<')[1].split('>Reviews<')[0]), 'and none in the narrow label');
  assert.ok(!/chip--/.test(html.split('>Reviews<')[1].split('>Number of categories<')[0]), 'no count of your own, no comparison');
  assert.equal(scorecard({ services: [{ service: 'plumber', rivals: [] }] }, owner), null);
  assert.equal(scorecard(null, owner), null);
  assert.equal(scorecardHtml(null), '');
  const { rows, fixes } = judged();
  const html2 = reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps });
  assert.match(html2, /<div class="cover"><header class="masthead">/, 'no scorecard and no picture: the title alone');
  assert.match(reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps, rivals: field(), profile: owner }), /<div class="cover hero"><div class="hero__text">.*class="sc"/s);
});

test("the markers: each issue's row on the Maps panel outlined and numbered, from the boxes the profile step recorded", () => {
  assert.equal(rowFor({ id: 'profile-hours', part: '24-hours' }), 'hours');
  assert.equal(rowFor({ id: 'details-match-everywhere', part: 'address' }), 'address');
  assert.equal(rowFor({ id: 'profile-real', part: 'duplicates' }), null);
  const shot = { region: [100, 50, 500, 850], rows: { hours: [120, 450, 300, 490], photo: [100, 50, 500, 250] } };
  const list = [{ id: 'profile-hours', part: '24-hours', n: 1 }, { id: 'profile-photos-own', part: 'counts', n: 2 }, { id: 'profile-description', part: null, n: 3 }, { id: 'profile-hours', part: 'regular', n: 4 }];
  const out = markers(shot, list);
  assert.equal(out.filter((line) => line.includes('hero__box')).length, 2, 'a row outlined once');
  assert.match(out[0], /left:5\.00%;top:50\.00%;width:45\.00%;height:5\.00%/);
  assert.match(out[1], /href="#issue-1" style="left:55\.50%;top:52\.50%"/, 'beside the row');
  assert.match(out.find((line) => line.includes('#issue-2')), /left:91\.50%;top:4\.25%/, 'inside the top corner where it would overhang');
  assert.ok(!out.some((line) => line.includes('#issue-3')), 'an issue with no row on the panel gets no marker');
  assert.match(out.find((line) => line.includes('#issue-4')), /left:63\.00%/, 'a second issue on a row sits beside the first');
  assert.deepEqual(markers({ rows: shot.rows }, list), [], 'no region, no markers');
});

test("a row unchecked for the run's reason: the run notes name it, the chat doesn't, and a passed or unchecked row's words never talk about the run", () => {
  const { rows } = judged();
  const all = [...rows.filter((row) => row.id !== 'socials-match'), { id: 'socials-match', part: 'profile', state: 'unchecked', saw: '', why: 'the Search panel was not read', gap: true }];
  assert.deepEqual(runNotes({ rows: all }), ['Not settled by this run, and not said in the report: socials-match/profile (the Search panel was not read).']);
  assert.ok(!/Not settled|Search panel/.test(summary({ business: 'Harbourline Plumbing', rows: all, fixes: [] })));
  const said = all.map((row) => (row.id === 'socials-match' ? { ...row, gap: undefined, why: 'the read kept the Facebook link without its page id' } : row));
  assert.ok(problems(said, [], steps).some((line) => /socials-match\/profile in data\/checks\.json, its why: .* is about the run/.test(line)));
  for (const input of [fixture(), { ...fixture(), reviews: null, photos: null, site: null }, { ...fixture(), profile: null }]) {
    for (const row of checks({ ...input, catalogue }).filter((entry) => !entry.gap && !entry.judge)) {
      for (const text of [row.saw, row.why]) if (text) assert.doesNotMatch(text, RUN_TALK, `${row.id}/${row.part}`);
    }
  }
});

test('a fix whose words the data can\'t give says what to enter', () => {
  const { rows, fixes } = judged();
  const html = reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes: fixes.map((fix) => (fix.id === 'profile-description' ? { ...fix, paste: undefined, no_paste: 'Say what you do and where.' } : fix)), steps });
  assert.match(html, /<p class="label">What to enter<\/p><div class="paste"><p class="paste__none">Say what you do and where\.<\/p>/);
});

test('a search whose results were another trade: out of the scorecard, its query count follows, and only the run notes name it', () => {
  const factories = { service: 'business automation', business_position: 1, rivals: [rival(1, 4.1, 3, ['Industrial equipment supplier']), rival(2, 5, 2, ['Machine shop'])] };
  const off = { services: [...field().services, factories] };
  const card = scorecard(off, owner);
  assert.deepEqual(card.searches.map((search) => search.service), ['plumber', 'blocked drains']);
  const html = scorecardHtml(card);
  assert.match(html, /for 2 queries<\/p>/);
  assert.ok(!/business automation/.test(html));
  assert.match(scorecardHtml(scorecard({ services: [field().services[0], factories] }, owner)), /You against the median of the top 5 businesses for 1 query<\/p>/, 'the top 5 named again once the short search leaves');
  assert.match(scorecardHtml(scorecard({ services: [field().services[0]], dropped: [{ service: 'gas fitting' }] }, owner)), /for 1 query<\/p>/);
  const { rows, fixes } = judged();
  assert.ok(!/business automation|another trade/.test(reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps, rivals: off, profile: owner })), 'the report says nothing of it');
  assert.deepEqual(runNotes({ rows, dropped: [] }), [], 'none left out, no line');
});

test('a search where Maps opened one listing: no scorecard column, nothing in the report, named in the run notes alone', () => {
  const reason = 'no results list: Maps opened one listing, Quayside Taps';
  const landed = { ...field(), dropped: [{ service: 'tap repair', query: 'tap repair', reason }] };
  assert.deepEqual(scorecard(landed, owner).searches.map((search) => search.service), ['plumber', 'blocked drains']);
  const { rows, fixes } = judged();
  assert.ok(!/tap repair|no results list/.test(reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps, rivals: landed, profile: owner })));
  assert.deepEqual(runNotes({ rows, dropped: [{ service: 'tap repair', reason }] }), [`"tap repair" left out: ${reason}.`]);
});

test("a search the profile step kept on its call, though few of its rivals share a category, is a scorecard column; one it called another trade is not", () => {
  const renovators = { service: 'bathroom renovations', query: 'bathroom renovations', business_position: 9, rivals: [rival(1, 4.9, 40, ['Bathroom remodeler']), rival(2, 4.7, 25, ['Bathroom remodeler', 'Plumber']), rival(3, 4.8, 12, ['Remodeler']), rival(4, 5, 8, ['Bathroom remodeler']), rival(5, 4.6, 30, ['Plumber'])] };
  const off = { services: [field().services[0], renovators] };
  const call = (trade) => ({ services: [{ name: 'Bathroom renovations', search: 'bathroom renovations', reasons: ['r'], page: null, trade, trade_why: 'its customers would hire these renovators', matched: '2 of 5' }] });
  assert.deepEqual(scorecard(off, owner).searches.map((search) => search.service), ['plumber'], 'no call: 2 of 5, left out by the count');
  const card = scorecard(off, owner, call('own'));
  assert.deepEqual(card.searches.map((search) => search.service), ['plumber', 'bathroom renovations']);
  assert.match(scorecardHtml(card), /for 2 queries<\/p>/);
  assert.deepEqual(scorecard(off, owner, call('other')).searches.map((search) => search.service), ['plumber']);
  const { rows, fixes } = judged();
  assert.match(reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes, steps, rivals: off, profile: owner, services: call('own') }), /bathroom renovations/);
});

test('the scorecard takes five searches: five columns, the heading counts them, and a layout of its own beside the panel', () => {
  const one = field().services[0];
  const five = { services: ['plumber', 'hot water system repair', 'blocked drains', 'gas fitting', 'leak detection'].map((service, at) => ({ ...one, service, business_position: [4, 2, null, 14, 7][at] })) };
  const card = scorecard(five, owner);
  assert.equal(card.searches.length, 5);
  const html = scorecardHtml(card);
  assert.match(html, /<p class="hero__label">You against the median of the top 5 businesses for 5 queries<\/p><div class="sc sc--many" style="--searches:5">/);
  for (const query of ['plumber', 'hot water system repair', 'blocked drains', 'gas fitting', 'leak detection']) assert.match(html, new RegExp(`<span class="sc__query">“${query}”</span>`));
  assert.equal((html.match(/class="sc__band /g) ?? []).length, 5, 'a band a search');
  assert.match(html, /style="--o:50"><span class="sc__query">“leak detection”/, 'the phone order runs on to the fifth');
  assert.match(scorecardHtml(scorecard(field(), owner)), /<div class="sc" style="--searches:2">/, 'two or three searches: the table as designed');
  const { rows, fixes } = judged();
  const shots = { viewer: 'customer', shots: [{ name: 'maps-panel', data: 'data:image/png;base64,iVBORw0KGgo=', region: [0, 0, 10, 10], rows: {} }] };
  assert.match(reportHtml({ business: 'Harbourline Plumbing', date: '17 December 2026', rows, fixes, steps, shots, rivals: five, profile: owner }), /<div class="cover hero hero--shot hero--many">/);
  assert.match(reportHtml({ business: 'Harbourline Plumbing', date: '17 December 2026', rows, fixes, steps, shots, rivals: field(), profile: owner }), /<div class="cover hero hero--shot">/);
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../references/gbp/report/report.css'), 'utf8');
  assert.match(css, /@media screen and \(min-width: 701px\) \{\n {2}\.sc--many \{ grid-template-columns:/, 'narrower side columns beside the panel');
  assert.match(css, /@media screen and \(min-width: 1024px\) and \(max-width: 1279px\) \{\n {2}\.hero--shot\.hero--many \{ grid-template-columns: minmax\(0, 1fr\)/, 'a laptop too narrow for five beside the panel puts the panel under them');
  assert.match(css, /\.hero--many \.hero__card \{ grid-column: 1 \/ -1; \}/, 'in print, five go across the sheet');
});

test("the reviews card: the business's own review link from its Place ID, ready to copy; none without one, and where to copy it instead", async () => {
  const id = 'ChIJN1t_tDeuEmsRUsoyG83frY4';
  const link = `https://search.google.com/local/writereview?placeid=${id}`;
  assert.equal(reviewLink(id), link);
  for (const none of [null, undefined, '', '0x1:0x2', 'not a place id', 'ChIJ<script>']) assert.equal(reviewLink(none), null, `no link from ${none}`);
  const { input, rows: judgedRows, fixes: judgedFixes } = judged();
  const rows = [...judgedRows.filter((row) => row.id !== 'review-count'), { id: 'review-count', part: null, state: 'warn', saw: '5 reviews.', why: 'Reviews count.' }];
  const card = { id: 'review-count', part: null, title: 'Ask every customer for a Google review', saw: '5 reviews, against 80 for the top plumbers.', why: 'Reviews count toward where you show.', risk: { level: 'none' }, how: '1. Ask every customer as the job ends.\n2. Send your review link by text and by email.', source: { title: 'Google: get more reviews', url: 'https://support.google.com/business/answer/16816815', strength: "Google's advice" } };
  const fixes = [...judgedFixes, card];
  const profile = { ...input.profile, place: { ...input.profile.place, place_id: id } };

  const linked = withReviewLink(fixes, profile).find((fix) => fix.id === 'review-count');
  assert.deepEqual(linked.paste.map((entry) => [entry.label, entry.text]), [['Your review link', link]]);
  assert.equal(withReviewLink(withReviewLink(fixes, profile), profile).find((fix) => fix.id === 'review-count').paste.length, 1, 'added once');
  assert.deepEqual(withReviewLink(fixes, profile).filter((fix) => fix.id !== 'review-count'), judgedFixes, 'no other card changes');
  const html = reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes: withReviewLink(fixes, profile), steps });
  assert.match(html, new RegExp(`<p class="label">Ready to copy</p><div class="paste"><div class="paste__head"><p class="label">Your review link</p><button type="button" class="copy" data-copy="(paste-\\d+)">Copy</button></div><p class="paste__text" id="\\1">${link.replace(/[.?]/g, '\\$&')}</p>`));
  assert.deepEqual(problems(rows, withReviewLink(fixes, profile), steps), []);
  assert.match(show('paste', { rows, fixes: withReviewLink(fixes, profile), steps }), new RegExp(`Your review link:\n  ${link.replace(/[.?]/g, '\\$&')}`));
  const chat = summary({ business: 'Harbourline Plumbing', rows, fixes: withReviewLink(fixes, profile) });
  assert.match(chat, /- Ask every customer for a Google review \[Worth fixing\] \(your review link, ready to copy\)/);
  assert.equal(chat.match(/Rewrite one of the ready-to-paste texts/g)?.length, 1, 'the link alone brings no rewrite offer; the other texts still do');

  for (const without of [input.profile, { ...input.profile, place: { ...input.profile.place, place_id: null } }, { ...input.profile, place: { ...input.profile.place, place_id: '0x1:0x2' } }, null]) {
    const plain = withReviewLink(fixes, without).find((fix) => fix.id === 'review-count');
    assert.deepEqual(plain.paste, [], 'no Place ID, no link');
    assert.equal(plain.no_paste, REVIEW_LINK_WHERE);
    const page = reportHtml({ business: 'Harbourline Plumbing', date: '15 December 2026', rows, fixes: withReviewLink(fixes, without), steps });
    assert.ok(!/writereview/.test(page), 'never a made-up link');
    assert.match(page, /<p class="label">Your review link<\/p><div class="paste"><p class="paste__none">Your review link is in your Business Profile: on a computer, search &quot;my business&quot; on Google, choose Read reviews, then Get more reviews, and copy the link it gives\.<\/p>/);
  }
  assert.ok(!/QR/i.test(REVIEW_LINK_WHERE));
  const cardWording = readFileSync(join(root, 'references/gbp/wording.md'), 'utf8').split('## The duplicates fix')[0];
  assert.match(cardWording, /QR code from your Business Profile/, 'the printed QR advice is Google\'s own code');
  assert.match(cardWording, /never makes a QR code itself/);

  const dir = join(work, 'review-link');
  mkdirSync(join(dir, 'data'), { recursive: true });
  writeFileSync(join(dir, 'data/checks.json'), JSON.stringify({ checked_at: '2026-12-15T02:00:00Z', business: 'Harbourline Plumbing', rows }));
  writeFileSync(join(dir, 'data/fixes.json'), JSON.stringify({ fixes }));
  writeFileSync(join(dir, 'data/profile.json'), JSON.stringify(profile));
  const run = (...args) => promisify(execFile)('node', [join(root, 'scripts/gbp-report.mjs'), '--dir', dir, ...args]);
  await run();
  assert.ok(readFileSync(join(dir, 'report.html'), 'utf8').includes(`>${link}</p>`), 'the run puts the link on the card');
  assert.match((await run('--show', 'paste')).stdout, /Your review link:\n  https:\/\/search\.google\.com\/local\/writereview\?placeid=ChIJ/);
  assert.ok(!JSON.parse(readFileSync(join(dir, 'data/fixes.json'), 'utf8')).fixes.some((fix) => fix.paste?.some((entry) => /writereview/.test(entry.text))), 'fixes.json is left as the agent wrote it');
});

test('the reviews: too few, rated low and none lately share one card, the most urgent of them; a second is refused, and replies keep their own', () => {
  const { rows: judgedRows, fixes: judgedFixes } = judged();
  const reviews = { 'review-count': 'warn', 'rating-threshold': 'fail', 'reviews-recent': 'warn' };
  const rows = judgedRows.map((row) => (reviews[row.id] ? { ...row, state: reviews[row.id], saw: `${row.id} seen.` } : row));
  const card = { id: 'review-count', part: null, title: 'Ask every customer for a Google review', saw: '30 reviews against 80 for the top plumbers, rated 3.9, the newest 4 months old.', why: 'Reviews count toward where you show.', risk: { level: 'none' }, how: '1. Ask every customer as the job ends.', source: { title: 'Google: get more reviews', url: 'https://support.google.com/business/answer/16816815', strength: "Google's advice" } };
  assert.deepEqual(problems(rows, [...judgedFixes, card], steps), [], 'one card covers all three');
  assert.equal(ordered(rows, [...judgedFixes, card]).find((fix) => fix.id === 'review-count').state, 'fail', 'the most urgent of them');
  assert.ok(problems(rows, judgedFixes, steps).some((line) => /rating-threshold\/ is fail but no fix covers it \(the reviews card/.test(line)));
  for (const id of ['rating-threshold', 'reviews-recent']) assert.ok(problems(rows, [...judgedFixes, card, { ...card, id }], steps).some((line) => line.includes(`names ${id}/: the reviews share one card`)), `${id} is no card of its own`);
  assert.ok(problems(rows, [...judgedFixes, card, { ...card }], steps).some((line) => /a second reviews card/.test(line)));
  const lowOnly = rows.map((row) => (row.id === 'review-count' || row.id === 'reviews-recent' ? { ...row, state: 'pass' } : row));
  assert.deepEqual(problems(lowOnly, [...judgedFixes, card], steps), [], 'the card stands for the rating alone, with the count passed');
  assert.ok(problems(judgedRows.map((row) => (inReviewsCard(row) ? { ...row, state: 'pass' } : row)), [...judgedFixes, card], steps).some((line) => /names review-count\/, which has no fail or warning/.test(line)));
  assert.ok(judgedFixes.some((fix) => fix.id === 'negative-reviews-answered'), 'a reply to a complaint keeps its own card');
  assert.match(show('checked', { rows, fixes: [...judgedFixes, card], steps }), /\nIn the one reviews card \(3\):\n- /);
});

test('the services list: a bad name and a main service missing share one card, the more urgent; a second is refused, attributes keep their own', () => {
  const { rows: judgedRows, fixes: judgedFixes } = judged();
  const rows = judgedRows.map((row) => (row.id === 'profile-services-attributes' && row.part !== 'attributes' ? { ...row, state: 'warn', saw: `${row.part} seen.`, why: undefined } : row));
  const card = { id: 'profile-services-attributes', part: 'services', title: 'Add your main services to your Google services list', saw: 'Your list lacks "Blocked drains", and one name holds a price.', why: "Google's own service names help you show for them.", risk: { level: 'none' }, how: "In Edit services, tick Google's own service where one matches; else Add custom service with this name.", paste: [{ label: 'Services to add', items: [{ text: 'Blocked drains', detail: 'Blocked drains cleared the same day.' }] }], source: { title: 'Google: manage services', url: 'https://support.google.com/business/answer/9455399', strength: "Google's advice" } };
  assert.deepEqual(problems(rows, [...judgedFixes, card], steps), [], 'one card covers both');
  assert.ok(problems(rows, judgedFixes, steps).some((line) => /profile-services-attributes\/main is warn but no fix covers it \(the services card, id profile-services-attributes, part services/.test(line)));
  assert.ok(problems(rows, [...judgedFixes, card, { ...card, part: 'main' }], steps).some((line) => line.includes('names profile-services-attributes/main: the services share one card')), 'the main part is no card of its own');
  assert.ok(problems(rows, [...judgedFixes, card, { ...card }], steps).some((line) => /a second services card/.test(line)));
  const mainOnly = rows.map((row) => (row.id === 'profile-services-attributes' && row.part === 'services' ? { ...row, state: 'pass' } : row));
  assert.deepEqual(problems(mainOnly, [...judgedFixes, card], steps), [], 'the card stands for a missing main service alone');
  assert.ok(problems(mainOnly, [...judgedFixes, { ...card, paste: undefined }], steps).some((line) => /is words to type into Google/.test(line)), 'its names to paste, or why not');
  const urgent = rows.map((row) => (row.id === 'profile-services-attributes' && row.part === 'main' ? { ...row, state: 'fail' } : row));
  assert.equal(ordered(urgent, [...judgedFixes, card]).find((fix) => fix.id === 'profile-services-attributes').state, 'fail', 'the more urgent of them');
  assert.match(show('checked', { rows, fixes: [...judgedFixes, card], steps }), /\nIn the one services card \(2\):\n- /);
  const attributes = rows.map((row) => (row.id === 'profile-services-attributes' && row.part === 'attributes' ? { ...row, state: 'warn', saw: 'No attributes.' } : row));
  assert.ok(problems(attributes, [...judgedFixes, card], steps).some((line) => /profile-services-attributes\/attributes is warn but no fix covers it$/.test(line)), 'attributes are a card of their own');
  assert.equal(riskOf({ id: 'profile-services-attributes', part: 'main' }), 'none', 'adding a service makes nothing worse');
});

test("a main-category change: the card names the main service it went by, keeps the old one, and gives the reward and the risk apart", () => {
  const { rows, fixes } = judged();
  const primary = rows.find((entry) => entry.id === 'profile-category' && entry.part === 'primary');
  Object.assign(primary, { state: 'fail', saw: 'The primary is Plumber; the main service is hot water repairs, and Google has Water heater installation service.' });
  const wording = readFileSync(join(root, 'references/gbp/wording.md'), 'utf8');
  const why = wording.match(/"(Profiles with a specific main category[^"]+)"/)[1].replace(/\s+/g, ' ');
  const text = wording.match(/^\| A new main category \|[^|]+\| medium \| ([^|]+) \|$/m)[1];
  const fix = {
    id: 'profile-category',
    part: 'primary',
    title: 'Make Water heater installation service your main category',
    saw: 'Your main category is Plumber; Google has Water heater installation service, and 3 of the top 5 for "hot water repairs" use it.',
    why,
    risk: { level: 'medium', text },
    how: '1. Your site leads with hot water repairs, so your main category should be Water heater installation service. If another service matters more to you, choose its category instead.\n2. In your Business Profile, open Edit profile and make Water heater installation service your primary category.\n3. Keep Plumber as an additional category.',
    paste: [{ label: 'Main category', items: [{ text: 'Water heater installation service', note: 'Your main category' }] }],
    source: { title: 'Google: manage your business category', url: 'https://support.google.com/business/answer/7249669', strength: "Google's advice" },
  };
  assert.deepEqual(problems(rows, [...fixes, fix], steps), []);
  const html = reportHtml({ business: 'Harbourline Plumbing', date: '17 December 2026', rows, fixes: [...fixes, fix], steps });
  assert.match(html, /Make Water heater installation service your main category/);
  assert.match(html, /Your site leads with hot water repairs, so your main category should be Water heater installation service\. If another service matters more to you, choose its category instead\./, 'the main service it went by, for the owner to correct');
  assert.match(html, /Keep Plumber as an additional category\./, 'the old one stays');
  assert.match(html, /<strong class="card__label">Risk:<\/strong> Medium\. Your main category counts most, so you may drop in searches you show for now, and Google may ask you to verify the business again; keeping the old one as an additional category softens that\.<\/p>/, 'the risk in its own section');
  assert.doesNotMatch(why, /risk|On balance|worth it/i, 'the why is the reward only, and the card being there is the verdict');
  assert.match(html, /make the top 10 more often than those with a general one, and Google names categories as a ranking input/);
});

test("a unit the profile's address lacks: the card adds it, at the address row's medium, and says nothing of hiding it", () => {
  const { rows, fixes } = judged();
  const address = rows.find((entry) => entry.id === 'details-match-everywhere' && entry.part === 'address');
  Object.assign(address, { state: 'warn', saw: 'The site gives Unit 5 at this address ("Unit 5 / 12 Wharf Street"); the profile\'s address, "12 Wharf St, Fremantle WA 6160", lacks it.' });
  const wording = readFileSync(join(root, 'references/gbp/wording.md'), 'utf8').split('## The unit number')[1].split('\n## ')[0];
  const text = wording.match(/"(Google may ask you to verify the business again after\s+an address edit\.)"/)[1].replace(/\s+/g, ' ');
  const fix = {
    id: 'details-match-everywhere',
    part: 'address',
    title: 'Add Unit 5 to your address',
    saw: 'Your website gives Unit 5 / 12 Wharf Street; your profile shows 12 Wharf St.',
    why: 'Customers find the right door, and Google asks for a precise address with the unit in it.',
    risk: { level: 'medium', text },
    how: '1. In your Business Profile, open Edit profile, then Location, then Edit next to "Business location".\n2. Add Unit 5 to the address, as your website gives it, and Save.',
    source: { title: 'Google: manage your business address', url: 'https://support.google.com/business/answer/2853879', strength: "Google's advice" },
  };
  assert.deepEqual(problems(rows, [...fixes, fix], steps), [], 'no paste needed, and medium is its level');
  assert.ok(problems(rows, [...fixes, { ...fix, risk: { level: 'low', text } }], steps).some((line) => /below medium/.test(line)), 'never lower');
  const html = reportHtml({ business: 'Harbourline Plumbing', date: '19 December 2026', rows, fixes: [...fixes, fix], steps });
  assert.match(html, /Add Unit 5 to your address/);
  assert.match(html, /Medium\. Google may ask you to verify the business again after an address edit\./);
  assert.doesNotMatch(`${wording} ${html}`, /\bhid(e|ing)\b|remove (the|your) address|PO Box/i);
});

test("every fix has a risk, by wording.md's table, which covers every kind of fix the checks can raise", () => {
  const { rows, fixes } = judged();
  const table = readFileSync(join(root, 'references/gbp/wording.md'), 'utf8').split('## Every fix\'s risk')[1].split('\n## ')[0];
  const fromTable = table.split('\n').filter((line) => /^\| [^-]/.test(line) && !/^\| Kind of fix/.test(line)).flatMap((line) => {
    const [, , kinds, level] = line.split('|').map((cell) => cell.trim());
    return [...kinds.matchAll(/`([a-z-]+)(?:\/([a-z0-9-]+))?`/g)].map((match) => [match[1], match[2], level]);
  });
  assert.deepEqual(new Set(fromTable.map((entry) => entry.join(' '))), new Set(RISK.map((entry) => entry.join(' '))), 'the code keeps wording.md\'s table');
  const source = readFileSync(join(root, 'scripts/gbp-checks.mjs'), 'utf8');
  const kinds = new Set([...source.matchAll(/\b(?:add|gap|none)\('([a-z-]+)', (?:null|'([a-z0-9-]+)')/g)].map((match) => `${match[1]}/${match[2] ?? ''}`));
  for (const kind of kinds) {
    const [id, part] = kind.split('/');
    if (SITE_ONLY.includes(id)) assert.equal(riskOf({ id, part: part || null }), null, `${kind} is never a card, so has no risk`);
    else assert.ok(riskOf({ id, part: part || null }), `${kind} has a risk level`);
  }
  const level = (id, part = null) => riskOf({ id, part });
  assert.deepEqual([level('review-count'), level('reviews-recent'), level('rating-threshold'), level('negative-reviews-answered', 'unanswered')], ['none', 'none', 'none', 'none'], 'asking for reviews and replying risk nothing');
  assert.deepEqual([level('profile-description'), level('profile-local-number'), level('details-match-everywhere', 'phone')], ['none', 'none', 'none'], 'nor the description or the phone');
  assert.deepEqual([level('profile-category', 'secondaries'), level('profile-category', 'rules'), level('profile-category', 'primary')], ['low', 'low', 'medium'], 'category edits low; a new main category could cost searches');
  assert.deepEqual([level('profile-hours', '24-hours'), level('profile-hours', 'closed')], ['medium', 'none'], 'fewer hours shown could lower visibility');
  const description = fixes[0];
  const refused = (risk) => problems(rows, [{ ...description, risk }, ...fixes.slice(1)], steps);
  assert.deepEqual(refused(description.risk), []);
  assert.ok(refused(undefined).some((line) => /has no risk/.test(line)), 'missing');
  assert.ok(refused({ level: 'high', text: 'x' }).some((line) => /has no risk/.test(line)), 'no high');
  assert.ok(problems(rows, [fixes[0], { ...fixes[1], risk: { level: 'low', text: 'x' } }, ...fixes.slice(2)], steps).some((line) => /below medium/.test(line)), 'never below its kind');
  assert.ok(refused({ level: 'low' }).some((line) => /with no text/.test(line)), 'a sentence');
  assert.deepEqual(refused({ level: 'medium', text: 'A new name in it may need verifying again.' }), [], 'higher, saying why');
  const claim = fixes[3];
  assert.ok(problems(rows, [...fixes.slice(0, 3), { ...claim, risk: { level: 'none', text: 'x' } }], steps).some((line) => /says "None" and nothing more/.test(line)));
  const html = reportHtml({ business: 'Harbourline Plumbing', date: '18 December 2026', rows, fixes, steps });
  assert.match(html, /<strong class="card__label">Risk:<\/strong> Medium\. If the wrong listing goes, its reviews go with it\.<\/p>/);
  assert.match(html, /<strong class="card__label">Risk:<\/strong> None<\/p>/);
  assert.match(show('fixes', { rows, fixes, steps }), /\n   Risk: Medium\. If the wrong listing goes, its reviews go with it\.\n/);
});

test('a new run keeps the earlier reports under their dates and clears the rest of the earlier run', async () => {
  const dir = join(work, 'again');
  for (const sub of ['data/pages', 'shots', '.handoff']) mkdirSync(join(dir, sub), { recursive: true });
  for (const file of ['data/checks.json', 'data/profile.json', 'shots/hours.png', '.handoff/problems.md', 'report.html', 'setup.html', 'report-2026-12-19.html']) writeFileSync(join(dir, file), 'old');
  const day = new Date(2026, 11, 19, 15);
  for (const file of ['report.html', 'setup.html']) utimesSync(join(dir, file), day, day);
  assert.equal(newRun(dir), "gbp-report: the earlier run's report-2026-12-19-2.html and setup-2026-12-19.html kept; its other files cleared");
  assert.deepEqual(readdirSync(dir).sort(), ['report-2026-12-19-2.html', 'report-2026-12-19.html', 'setup-2026-12-19.html']);
  assert.equal(newRun(dir), 'gbp-report: no earlier report', 'a folder with no report: nothing kept, nothing more to clear');
  const { stdout } = await promisify(execFile)('node', [join(root, 'scripts/gbp-report.mjs'), '--dir', join(work, 'none'), '--new-run']);
  assert.equal(stdout, 'gbp-report: no earlier report\n', 'run on a folder not made yet');
});
