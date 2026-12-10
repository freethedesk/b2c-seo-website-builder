import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { load } from 'cheerio';
import { ESLint } from 'eslint';
import { createJiti } from 'jiti';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const project = fileURLToPath(new URL('..', import.meta.url));
const src = join(project, 'src');
// The contract reads src/content/ under the working folder, so the site is written there.
const root = mkdtempSync(join(tmpdir(), 'site-links-'));
process.chdir(root);
after(() => rmSync(root, { recursive: true, force: true }));
const jiti = createJiti(import.meta.url, { alias: { '@': src }, jsx: { runtime: 'automatic' } });
const { isOwnPath, siteHref } = await jiti.import(`${src}/lib/paths.ts`);
// blocks.tsx first: loaded by way of SitePages or BusinessFooter first, next/image comes through as its module.
const { ServiceArea } = await jiti.import(`${src}/components/site/blocks.tsx`);
const { BusinessFooter } = await jiti.import(`${src}/components/site/BusinessFooter.tsx`);
const { defineSite } = await jiti.import(`${src}/lib/site-content.ts`);
const { contentRoutes } = await jiti.import(`${src}/components/site/SitePages.tsx`);
const { ResourceLibrary } = await jiti.import(`${src}/components/site/ResourceLibrary.tsx`);
const { default: Link } = await jiti.import(`${src}/components/common/Link.tsx`);
const example = await jiti.import(`${src}/content/business.ts`);

const MAPS = 'https://maps.app.goo.gl/abc123';
const business = {
  ...example.business,
  reviews: undefined,
  bookingUrl: undefined,
  bookingAction: undefined,
  mapLink: MAPS,
  phones: [
    { label: 'Office', number: '(08) 5550 1234', href: 'tel:+61855501234' },
    { label: 'Mobile', number: '0491 570 156', href: 'sms:0491570156', kind: 'text' },
  ],
};
const settings = { nav: [], footer: { blurb: '', columns: [] }, services: { kicker: '' }, panel: { title: 'Talk to us' }, enquiry: { title: 'Ask us', text: 'Ask anything.' } };

function site(blocks) {
  rmSync(join(root, 'src'), { recursive: true, force: true });
  mkdirSync(join(root, 'src/content/pages'), { recursive: true });
  const page = (name, front, body = '') => {
    const yaml = Object.entries({ title: name, metaTitle: name, metaDescription: `${name}.`, h1: name, lead: `${name}.`, ...front }).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n');
    writeFileSync(join(root, 'src/content/pages', `${name}.md`), `---\n${yaml}\n---\n${body}`);
  };
  page('home', { path: '/' });
  page('contact', { path: '/contact/', sections: ['what'], blocks }, '<h2 id="what">Where we are</h2>\n\nWords.\n');
  return defineSite({ business, settings, related: { topics: {} } });
}

async function render(made, path) {
  return load(renderToStaticMarkup(await contentRoutes(made).Page({ params: Promise.resolve({ path: path.split('/').filter(Boolean) }) })));
}

test("an address with a scheme (sms:, whatsapp:, geo:) is used as written, never made a path of the site", () => {
  for (const href of ['sms:0491570156', 'sms:+61491570156?body=Hi', 'whatsapp://send?phone=61491570156', 'geo:-31.95,115.86', 'tel:+61491570156', 'mailto:a@example.com', 'https://wa.me/61491570156', '#enquiry']) {
    assert.equal(isOwnPath(href), false, href);
    assert.equal(siteHref('', href), href);
  }
  assert.equal(siteHref('', 'contact/'), '/contact/');
  assert.equal(siteHref('', '/contact/#enquiry'), '/contact/#enquiry');
  assert.equal(defineSite({ business, settings, related: { topics: {} } }).helpers.href('sms:0491570156'), 'sms:0491570156');
});

test("a contact line's sms: or WhatsApp link works, and the address line links the business's map", async () => {
  const lines = [
    { label: 'Text', value: '0491 570 156', href: 'sms:0491570156' },
    { label: 'WhatsApp', value: '0491 570 156', href: 'https://wa.me/61491570156' },
    { label: 'Workshop', key: 'address' },
  ];
  const $ = await render(site([{ type: 'area', title: 'Where we work', text: 'Perth and around.', lines }]), '/contact/');
  const link = (text) => $('dd a').filter((_, el) => $(el).text().replace(/\s+/g, ' ').includes(text)).map((_, el) => [[$(el).attr('href'), $(el).attr('rel') ?? '']]).get();
  assert.deepEqual(link('0491 570 156'), [['sms:0491570156', ''], ['https://wa.me/61491570156', 'nofollow noopener']]);
  assert.deepEqual(link('12 Example Street'), [[MAPS, 'nofollow noopener']]);
  assert.equal($('dd a[href^="/sms:"], dd a[href^="/whatsapp"]').length, 0);
});

test("the footer links the address to business.mapLink, nofollow; with none it is plain words", () => {
  const footer = (made) => load(renderToStaticMarkup(h(BusinessFooter, { business: made, blurb: '', columns: [] })));
  const $ = footer(business);
  const maps = $(`footer a[href="${MAPS}"]`);
  assert.equal(maps.length, 1);
  assert.equal(maps.attr('rel'), 'nofollow noopener');
  assert.equal(maps.attr('target'), '_blank');
  assert.match(maps.text(), /12 Example Street.*Perth WA 6000/);
  assert.deepEqual($('footer a[href^="sms:"]').map((_, el) => $(el).text()).get(), ['0491 570 156']);
  const plain = footer({ ...business, mapLink: undefined });
  assert.match(plain('footer').text(), /12 Example Street/);
  assert.equal(plain('footer a[href*="maps"]').length, 0);
});

test('suburb links are a tap high on a phone and their rows touch; an unlinked list keeps its spacing', () => {
  const list = (places) => load(renderToStaticMarkup(h(ServiceArea, { places })))('ul');
  const linked = list([{ name: 'Perth', href: '/perth/' }, { name: 'Fremantle', href: '/fremantle/' }, { name: 'Ellenbrook' }]);
  const classes = (el) => (el.attr('class') ?? '').split(/\s+/);
  assert.ok(!classes(linked).includes('gap-y-xs') && classes(linked).includes('lg:gap-y-xs'), linked.attr('class'));
  linked.find('a').each((_, a) => assert.ok(classes(linked.find(a)).includes('min-h-[var(--tap-min)]'), linked.find(a).attr('class')));
  linked.find('li').each((_, li) => assert.ok(classes(linked.find(li)).includes('min-h-[var(--tap-min)]')));
  const plain = list([{ name: 'Perth' }, { name: 'Fremantle' }]);
  assert.ok(classes(plain).includes('gap-y-xs'));
  assert.equal(plain.find('[class*="tap-min"]').length, 0);
});

test('Link opens another site in a new tab, nofollow, whatever rel it is given; a page of the site stays in the tab', () => {
  const a = (props) => load(renderToStaticMarkup(h(Link, props)))('a');
  const video = a({ href: 'https://www.youtube.com/watch?v=abcdefghijk', rel: 'noopener noreferrer', children: 'Watch on YouTube' });
  assert.equal(video.attr('target'), '_blank');
  assert.equal(video.attr('rel'), 'nofollow noopener noreferrer');
  const own = a({ href: '/about/', children: 'About' });
  assert.equal(own.attr('target'), undefined);
  assert.equal(own.attr('rel'), undefined);
  const $ = load(renderToStaticMarkup(h(ResourceLibrary, { groups: [{ group: 'Forms', items: [{ label: 'Ours', href: '/resources/a.pdf' }, { label: 'The ATO', href: 'https://www.ato.gov.au/form.pdf' }] }] })));
  assert.deepEqual($('a').map((_, el) => $(el).attr('rel')).get(), ['noopener', 'nofollow noopener']);
});

test("lint fails a hand-written <a> to another site, or to a new tab, with no nofollow, as a custom component's video link was", async () => {
  const code = `import Link from '@/components/common/Link';
import { outside } from '@/lib/outside';

export function Video({ video, to }: { video: string; to: string }) {
  return (
    <p>
      <a href={\`https://www.youtube.com/watch?v=\${video}\`} target="_blank" rel="noopener noreferrer">Watch on YouTube</a>
      <a href="https://www.example.com/">Example</a>
      <a href={to} target="_blank">New tab</a>
      <a href={\`https://www.youtube.com/watch?v=\${video}\`} target="_blank" rel="nofollow noopener">Fine</a>
      <a href={to} {...outside(to)}>Fine</a>
      <a href="tel:+61491570156">Fine</a>
      <Link href={\`https://www.youtube.com/watch?v=\${video}\`}>Fine</Link>
    </p>
  );
}
`;
  // From the project, where eslint-plugin-react finds React's version.
  process.chdir(project);
  const [result] = await new ESLint({ cwd: project }).lintText(code, { filePath: join(project, 'src/app/_components/Video.tsx') }).finally(() => process.chdir(root));
  const flagged = result.messages.filter((m) => m.ruleId === 'no-restricted-syntax' && /nofollow/.test(m.message)).map((m) => m.line);
  assert.deepEqual(flagged, [7, 8, 9]);
});
