import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { checks } from './gbp-checks.mjs';
import { fixture } from './gbp-fixture.mjs';
import { escape, markdown, offers, ordered, parseSteps, problems, reportHtml, show, summary } from './gbp-report.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalogue = JSON.parse(readFileSync(join(root, 'references/catalogue.json'), 'utf8'));
const steps = parseSteps(readFileSync(join(root, 'references/gbp/google-steps.md'), 'utf8'));
const work = mkdtempSync(join(tmpdir(), 'gbp-report-'));
after(() => rmSync(work, { recursive: true, force: true }));

/** A judged run: an unclaimed profile with a duplicate, an unanswered complaint and a missing description. */
function judged() {
  const input = fixture();
  input.profile.place.flags.claim_link = true;
  input.profile.place.description = null;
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
    { id: 'negative-reviews-answered', part: 'unanswered', title: 'Reply to the complaint from a month ago', saw: '1 star: "Leak came back <again>."', why: 'Readers trust a business that answers.', how: 'Reply calmly; take it offline.', source: { title: 'Google: tips for replying', url: 'https://support.google.com/business/answer/3474122', strength: 'Google advice' } },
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

test('the page is self-contained, escapes what it quotes, links only http(s) sources, and prints', () => {
  const { input, rows, fixes } = judged();
  const html = reportHtml({ business: 'Harbourline <Plumbing>', site: input.site.servedAt, profileUrl: input.profile.url, date: '15 December 2026', rows, fixes, steps, listings: input.listings, place: input.profile.place, catalogue, drafts: { 'review-replies.md': '# Replies\n\n## K. Example, 1 star\n\nHi, **sorry** the leak came back.\n\n- one\n- two' } });
  assert.match(html, /^<!doctype html>/);
  assert.ok(!/<script|<link|@import|src=/i.test(html), 'no script, stylesheet or image fetched');
  assert.match(html, /Harbourline &lt;Plumbing&gt;/);
  assert.match(html, /Leak came back &lt;again&gt;/);
  assert.ok(!html.includes('javascript:'), 'a source that is not http(s) is shown as text, never linked');
  assert.match(html, /id="step-merge"/);
  assert.match(html, /id="step-ownership"/);
  assert.ok(!html.includes('id="step-moved"'), 'only the steps the fixes name');
  assert.match(html, /@media print/);
  assert.match(html, /What this audit doesn't check/);
  assert.match(html, /<strong>sorry<\/strong>/);
  assert.match(html, /Draft a reply to each unanswered bad review \(1\)/);
  assert.ok(html.indexOf('Claim your profile') < html.indexOf('Ask Google to merge'));
});

test('the menu offers only what failed or warned, and says what is drafted', () => {
  const { rows, input, fixes } = judged();
  assert.deepEqual(offers(rows).map((offer) => offer.key), ['review-replies', 'description', 'merges']);
  assert.ok(offers(rows, ['description.md']).find((offer) => offer.key === 'description').drafted);
  const text = summary({ business: 'Harbourline Plumbing', rows, fixes, listings: input.listings, place: input.profile.place });
  assert.match(text, /^Harbourline Plumbing's Google profile: 2 listings found; the main one has 60 reviews\./);
  assert.match(text, /4 fixes: 3 to do first, 1 worth doing, 0 suggestions\. Nothing was changed on Google\./);
  assert.match(text, /\n1\. Fixes \(4\)\n2\. Google's steps for your merges and moves\n3\. What was checked \(\d+\), and what couldn't be seen\n4\. Draft a reply to each unanswered bad review \(1\): ask for it/);
  assert.match(show('fixes', { rows, fixes, steps }), /^1\. Claim your profile \[Fix first\]/);
  assert.match(show('steps', { rows, fixes, steps }), /Ask Google to merge two listings/);
  assert.throws(() => show('everything', { rows, fixes, steps }), /--show takes/);
});

test('a little Markdown, and nothing else, for the drafts', () => {
  assert.equal(markdown('# Title\n\ntext <b>\n1. one\n2. two'), '<h4>Title</h4>\n<p>text &lt;b&gt;</p>\n<ol>\n<li>one</li>\n<li>two</li>\n</ol>');
  assert.equal(escape(`"a" & 'b'`), '&quot;a&quot; &amp; &#39;b&#39;');
});

test('run on a folder: it writes report.html and prints the menu, and refuses rows still to judge', async () => {
  const { input, rows, fixes } = judged();
  const dir = join(work, 'harbourline');
  mkdirSync(join(dir, 'data'), { recursive: true });
  writeFileSync(join(dir, 'data/checks.json'), JSON.stringify({ checked_at: '2026-12-15T02:00:00Z', business: 'Harbourline Plumbing', rows }));
  writeFileSync(join(dir, 'data/fixes.json'), JSON.stringify({ fixes }));
  writeFileSync(join(dir, 'data/profile.json'), JSON.stringify(input.profile));
  writeFileSync(join(dir, 'data/listings.json'), JSON.stringify(input.listings));
  const run = (...args) => promisify(execFile)('node', [join(root, 'scripts/gbp-report.mjs'), '--dir', dir, ...args]);
  const { stdout } = await run();
  assert.match(stdout, /1\. Fixes \(4\)/);
  assert.match(readFileSync(join(dir, 'report.html'), 'utf8'), /Harbourline Plumbing: Google Business Profile audit/);
  assert.match((await run('--show', 'checked')).stdout, /Not checked:/);
  writeFileSync(join(dir, 'data/checks.json'), JSON.stringify({ business: 'Harbourline Plumbing', rows: [...rows, { id: 'profile-hours', part: 'x', state: 'warn', saw: '', judge: 'decide' }] }));
  await assert.rejects(run(), /still has "judge"/);
});
