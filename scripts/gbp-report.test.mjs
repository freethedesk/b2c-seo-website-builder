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
import { asksOf, checkedHtml, escape, MANAGER_NOTE, markdown, offers, ordered, parseSteps, problems, reportHtml, show, summary, viewerOf } from './gbp-report.mjs';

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
    { id: 'profile-description', part: null, title: 'Add a description', saw: 'None.', why: 'Most top profiles have one.', how: 'Write one under 750 characters.', source: { title: 'Google: profile guidelines', url: 'https://support.google.com/business/answer/3038177', strength: 'Google policy' } },
    { id: 'profile-real', part: 'duplicates', title: 'Ask Google to merge your second listing', saw: 'A second listing with 3 reviews.', why: 'Google hides duplicates.', how: 'Ask for a merge.', source: { title: 'Duplicate profiles', url: 'https://support.google.com/business/answer/12756178', strength: 'Google policy' }, steps: ['merge', 'ownership'] },
    { id: 'negative-reviews-answered', part: 'unanswered', title: 'Reply to the complaint from a month ago', saw: '1 star: "Leak came back <again>."', why: 'Readers trust a business that answers.', how: 'Reply calmly:\n1. Thank them.\n2. Take it offline.\nAsk me to draft it.', source: { title: 'Google: tips for replying', url: 'https://support.google.com/business/answer/3474122', strength: 'Google advice' } },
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

test('the report is the issues only, self-contained, escaped, links only http(s) sources, and prints', () => {
  const { input, rows, fixes } = judged();
  const html = reportHtml({ business: 'Harbourline <Plumbing>', site: input.site.servedAt, profileUrl: input.profile.url, date: '15 December 2026', rows, fixes, steps, drafts: { 'review-replies.md': '# Replies\n\n## K. Example, 1 star\n\nHi, **sorry** the leak came back.\n\n- one\n- two' } });
  assert.match(html, /^<!doctype html>/);
  assert.ok(!/<script|<link|@import|src=/i.test(html), 'no script, stylesheet or image fetched');
  assert.match(html, /Harbourline &lt;Plumbing&gt;/);
  assert.match(html, /Leak came back &lt;again&gt;/);
  assert.ok(!html.includes('javascript:'), 'a source that is not http(s) is shown as text, never linked');
  const tally = html.slice(html.indexOf('class="tally"'), html.indexOf('</p>', html.indexOf('class="tally"')));
  assert.match(tally, /4 issues: .*3 to fix first.*1 worth fixing<\/span>\.$/, 'one line: the issues by urgency');
  assert.ok(!/suggestion/i.test(tally), 'a state with no issues is not named');
  assert.match(html, /<b>Fix:<\/b> Reply calmly:<\/p><ol><li>Thank them\.<\/li><li>Take it offline\.<\/li><\/ol><p>Ask me to draft it\.<\/p>/, 'numbered steps become a list');
  assert.match(html, /Google's steps: <a href="https:\/\/support\.google\.com\/business\/answer\/12756178">Ask Google to merge two listings/, "Google's steps are linked");
  assert.ok(!html.includes('First make the two listings'), "Google's steps are not copied in");
  assert.ok(!/dot pass|What was checked|Left out on purpose/.test(html), 'no passed checks in the report');
  assert.match(html, /\d+ checks passed.*<a href="checked\.html">see them<\/a>/);
  assert.match(html, /No one can promise a place in Google's results/);
  assert.match(html, /@media print/);
  assert.match(html, /<strong>sorry<\/strong>/);
  assert.ok(html.indexOf('Claim your profile') < html.indexOf('Ask Google to merge'));
});

test('checked.html has what passed, what could not be checked and what is left out, and no issues', () => {
  const { input, rows } = judged();
  const all = [...rows.filter((row) => row.id !== 'profile-opening-date'), { id: 'profile-opening-date', part: null, state: 'unchecked', saw: '', why: 'the public profile shows no opening date' }];
  const html = checkedHtml({ business: 'Harbourline Plumbing', site: input.site.servedAt, date: '15 December 2026', rows: all, catalogue });
  assert.ok(!/<script|<link|@import|src=/i.test(html));
  assert.match(html, new RegExp(`Passed \\(${all.filter((row) => row.state === 'pass').length}\\)`));
  assert.match(html, /Couldn't be checked \(\d+\)/);
  assert.match(html, /the public profile shows no opening date/);
  assert.match(html, /Left out on purpose/);
  assert.match(html, /<a href="report\.html">the report<\/a>/);
  assert.ok(!html.includes('Claim your profile'), 'no issues on the passed page');
});

test('the summary lists the issues, and the menu offers drafts, then what passed', () => {
  const { rows, fixes } = judged();
  assert.deepEqual(offers(rows).map((offer) => offer.key), ['review-replies', 'description', 'merges']);
  assert.ok(offers(rows, ['description.md']).find((offer) => offer.key === 'description').drafted);
  const text = summary({ business: 'Harbourline Plumbing', rows, fixes, drafts: ['description.md'] });
  assert.match(text, /^Harbourline Plumbing's Google profile: 4 issues \(3 to fix first, 1 worth fixing\)\. Nothing was changed on Google\.\n- Claim your profile \[Fix first\]\n/);
  assert.match(text, /\nWhat next\?\n1\. Draft a reply to each unanswered bad review \(1\)\n2\. Write a description for the profile \(drafted\)\n3\. Draft the merge and ownership requests\n4\. Show Google's steps for your merges and moves\n5\. See everything that passed \(\d+ checks\)/);
  assert.match(show('fixes', { rows, fixes, steps }), /^1\. Claim your profile \[Fix first\]/);
  assert.match(show('steps', { rows, fixes, steps }), /Ask Google to merge two listings/);
  assert.match(show('checked', { rows, fixes, steps }), /^Passed \(\d+\):\n- /);
  assert.ok(!show('checked', { rows, fixes, steps }).includes('Claim your profile'));
  assert.throws(() => show('everything', { rows, fixes, steps }), /--show takes/);
});

test('a little Markdown, and nothing else, for the drafts', () => {
  assert.equal(markdown('# Title\n\ntext <b>\n1. one\n2. two'), '<h4>Title</h4>\n<p>text &lt;b&gt;</p>\n<ol>\n<li>one</li>\n<li>two</li>\n</ol>');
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
  assert.ok(offers([...rows, address], [], [...fixes, fix]).some((offer) => offer.key === 'service-area'), 'an address issue offers the service area');
  assert.ok(offers(rows, [], [...fixes, { ...fix, id: 'profile-hours', part: 'closed' }]).some((offer) => offer.key === 'service-area'), 'any fix asking for it does');
  assert.deepEqual(problems([...rows, address], [...fixes, fix], steps), []);
  const odd = { ...fix, how: 'Ask me to draft a press release.' };
  assert.ok(problems([...rows, address], [...fixes, odd], steps).some((line) => /a press release", which no draft on the menu is/.test(line)));
  assert.deepEqual(problems(rows, fixes, steps), [], '"Ask me to draft it" under a complaint is the replies draft');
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
