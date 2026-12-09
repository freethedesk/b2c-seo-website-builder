import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { checkLegal } from './check-legal.mjs';

const run = promisify(execFile);
const script = join(dirname(fileURLToPath(import.meta.url)), 'check-legal.mjs');
const work = mkdtempSync(join(tmpdir(), 'check-legal-'));
after(() => rmSync(work, { recursive: true, force: true }));

const DAY = '2026-12-09';
/** A made-up pest controller's site, a saved act and a saved guidance page, and a report with two issues. */
function project(change) {
  const root = mkdtempSync(join(work, 'p-'));
  const put = (file, body) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), typeof body === 'string' ? body : JSON.stringify(body, null, 1));
  };
  put('plan.json', { pages: [{ path: '/', kind: 'home' }, { path: '/termites/', kind: 'service' }, { path: '/later/', kind: 'page', stub: true }] });
  put('legal/sources/trading-act.txt', `address: https://register.example/trading-act\nread: ${DAY}\ntitle: Example Trading Act 2020\nvia: fetched\n\n12 Misleading statements\n(1) A person must not, in trade, make a\nstatement that is false or misleading.\n`);
  put('legal/sources/regulator-green.txt', `address: https://regulator.example/green-claims\nread: ${DAY}\ntitle: Green claims\nvia: fetched\n\nClaims that a product is “safe” or “non‑toxic” are likely to mislead unless they can be backed up.\n`);
  const report = {
    checked: DAY,
    country: 'Exampleland (North Province)',
    scope: [
      { law: 'Example Trading Act 2020', decision: 'read', why: 'it sells a service to consumers' },
      { law: 'Example Spam Act', decision: 'set aside', why: 'the site sends no marketing' },
    ],
    issues: [
      {
        n: 1, issue: 'The termite page says the treatment is "safe for pets".', pages: ['/termites/'],
        why: "The regulator's guidance says a \"safe\" claim is likely to mislead unless it can be backed up.",
        rules: [
          { source: 'regulator-green', cite: 'Regulator, Green claims guidance', kind: 'guidance', quote: 'Claims that a product is "safe" or "non-toxic" are likely to mislead unless they can be backed up.' },
          { source: 'trading-act.txt', cite: 'Example Trading Act 2020, s 12(1)', kind: 'law', quote: 'A person must not, in trade, make a statement that is false or misleading.' },
        ],
        recommendation: 'Remove "safe for pets", or keep it only with the evidence behind it.', wording: 'Our technician will explain how to keep pets away during the treatment.',
      },
      {
        n: 2, issue: 'The footer names a licence without its number.', pages: ['every page'], why: 'The Act asks that statements about a licence are not misleading.',
        rules: [{ source: 'trading-act', cite: 'Example Trading Act 2020, s 12(1)(b)', kind: 'law', quote: 'make a statement that is false or misleading' }],
        recommendation: 'Ask the business for its licence number and show it beside the word "licensed".',
      },
    ],
    notVerified: [{ concern: 'Whether the province asks for the licence number in every advertisement', why: "the province's register would not load for a script or a browser" }],
  };
  const md = [
    'Not legal advice: this pass raises concerns to look into, from the law as published on the date read.',
    '',
    '# Legal pass: Example Pest Co, Exampleland',
    '',
    '## 1. "Safe for pets" on the termite page',
    '**Why:** The regulator\'s guidance says "safe" claims are likely to mislead. Its words: "Claims that a product is “safe” ... are likely to mislead".',
    '**Sources:** Regulator, Green claims guidance, https://regulator.example/green-claims (read 9 December 2026)',
    '',
    '## 2. The licence without its number',
    '',
    '## Not verified',
    '- Whether the province asks for the licence number in every advertisement.',
  ];
  change?.({ report, md, put, root });
  put('legal/report.json', report);
  put('legal/report.md', md.join('\n'));
  return root;
}
const problems = (change) => checkLegal(project(change)).problems;
const fails = (change, pattern) => assert.match(problems(change).join('\n'), pattern);

test('a report whose every quote is in its saved source passes, with the counts the person is told', async () => {
  const root = project();
  assert.deepEqual(checkLegal(root), { problems: [], issues: 2, sources: 2, notVerified: 1, pages: 1 });
  assert.match((await run('node', [script, '--project', root])).stdout, /check-legal: ok\. 2 issues on 1 page, 2 sources quoted, 1 not verified\./);
});

test('a quote not in its source, or a source not saved for this pass, fails', async () => {
  fails(({ report }) => (report.issues[0].rules[1].quote = 'A person must not make a statement that is misleading in any way.'), /issue 1, rule 2: quote not found in trading-act\.txt/);
  fails(({ report }) => (report.issues[1].rules[0].source = 'consumer-act'), /no legal\/sources\/consumer-act\.txt \(save it with npm run legal:source\)/);
  fails(({ put }) => put('legal/sources/trading-act.txt', 'A person must not, in trade, make a statement that is false or misleading.'), /has no address and date/);
  fails(({ put }) => put('legal/sources/regulator-green.txt', `address: https://regulator.example/green-claims\nread: 2026-10-01\n\nClaims that a product is "safe" or "non-toxic" are likely to mislead unless they can be backed up.`), /regulator-green was read 2026-10-01, not for this pass \(2026-12-09\): fetch it again/);
  fails(({ report }) => (report.issues[1].rules[0].quote = 'false'), /too short to carry a rule/);
  // The run's command, on the same kind of mistake.
  const root = project(({ report }) => (report.issues[0].rules[0].quote = 'Every product is safe.'));
  await assert.rejects(run('node', [script, '--project', root]), (error) => /check-legal: 1 problem\n {2}- issue 1, rule 1: quote not found in regulator-green: "Every product is safe\."/.test(error.stderr));
});

test('the report has the shape the person replies to', () => {
  fails(({ report }) => (report.issues[1].n = 3), /issue 3: "n" counts from 1 in order: this is number 2/);
  fails(({ report }) => delete report.issues[0].recommendation, /issue 1: "recommendation" is missing/);
  fails(({ report }) => (report.issues[0].pages = ['/later/']), /\/later\/ is not a built page of the plan/);
  fails(({ report }) => (report.issues[0].pages = []), /"pages" lists the page or pages/);
  fails(({ report }) => (report.issues[0].rules[0].kind = 'article'), /"kind" is "law" or "guidance"/);
  fails(({ report }) => (report.scope = []), /"scope" lists each law considered/);
  fails(({ report }) => delete report.checked, /"checked" is the date of the pass/);
  fails(({ md }) => md.splice(0, 2), /its first line says plainly that it is not legal advice/);
  fails(({ md }) => md.splice(8, 1), /no heading for issue 2/);
  fails(({ md }) => md.splice(10, 2), /under a "## Not verified" heading/);
  fails(({ md }) => md.push('', '## 3. One more'), /more numbered issues than report\.json/);
});

test('the report never says the site complies or breaks the law, outside a quote', () => {
  fails(({ md }) => md.push('Once these are fixed the site complies with the Act.'), /line 13: "complies with": the report raises concerns/);
  fails(({ md }) => md.push('The termite page is in breach of s 12.'), /"in breach"/);
  // A quote may say it, and so may a source's title beside its address.
  assert.deepEqual(problems(({ md }) => md.push('The guidance: "a business that complies with the code".', '- Regulator, "Is your claim compliant?", https://regulator.example/q (read 9 December 2026)')), []);
});
