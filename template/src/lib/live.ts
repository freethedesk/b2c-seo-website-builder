/** Preview or live (`business.live.mode`), and what the build writes for each: sitemap, robots, llms.txt, manifest. */
import fs from 'node:fs';
import path from 'node:path';

import type { Metadata, MetadataRoute } from 'next';

import { phoneLines, type Business } from '@/lib/business';
import { pageUpdated } from '@/lib/page-meta';
import { liveUrl } from '@/lib/schema';
import type { ContentEntry, Site } from '@/lib/site-content';

export const isLive = (business: Business): boolean => business.live?.mode === 'live';

/** A cart, wish list or account page holds nothing to find: it is never indexed, whatever the rest of the site is. */
const PRIVATE_BLOCKS = new Set(['cart', 'wishlist', 'account']);
export const isPrivatePage = (e: ContentEntry): boolean => e.data.blocks.some((b) => PRIVATE_BLOCKS.has(b.type));

/** A preview's "not built yet" page (written by `npm run assemble` as pages/stub-*.md). */
export const isStub = (e: ContentEntry): boolean => e.id.startsWith('stub-');

/** The pages a search engine or an AI tool is pointed at: every page but a preview's stubs and the private ones. */
export function listedPages(site: Site): ContentEntry[] {
  const listed = site.entries().filter((e) => !isStub(e) && !isPrivatePage(e));
  return [...listed.filter((e) => e.data.path === '/'), ...listed.filter((e) => e.data.path !== '/')];
}

export function liveMetadata(business: Business): Metadata {
  if (!isLive(business)) return { robots: { index: false, follow: false } };
  const code = business.live?.searchConsole;
  return code ? { verification: { google: code } } : {};
}

export function siteFavicon(site: Site): string | undefined {
  const fallback = '/favicon.png';
  return site.settings.favicon ?? (fs.existsSync(path.join(process.cwd(), 'public', fallback)) ? fallback : undefined);
}

/** Hosts kept for examples and tests (RFC 2606, RFC 6761): never a business's real address. */
const NOT_REAL = /(^|\.)(example\.(com|net|org)|localhost)$|\.(example|invalid|test|localhost|local)$/i;

export function isRealAddress(url: string | undefined): boolean {
  if (!url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const host = parsed.hostname;
  if (!/^https?:$/.test(parsed.protocol) || !host.includes('.')) return false;
  if (/^[\d.]+$/.test(host) || host.startsWith('[')) return false;
  return !NOT_REAL.test(host);
}

/** Each as a plain sentence; none in a preview. */
export function liveProblems(site: Site): string[] {
  const { business, settings } = site;
  if (!isLive(business)) return [];
  const problems: string[] = [];
  if (!isRealAddress(business.url)) {
    problems.push(`business.ts: live mode needs the site's real address in \`url\` (now ${JSON.stringify(business.url ?? '')}).`);
  }
  if (business.enquiryForm && !business.live?.forms) {
    problems.push('business.ts: live mode needs `live.forms`, where the enquiry form sends. Without it the form would send nothing on the real site.');
  }
  if (settings.footer.signup && !settings.footer.signup.send) {
    problems.push("data.ts: live mode needs `footer.signup.send`, where the sign-up box posts (the original's own form). Without it the box would send nothing on the real site.");
  }
  const stubs = site.entries().filter(isStub);
  if (stubs.length) {
    problems.push(`live mode with ${stubs.length} page${stubs.length === 1 ? '' : 's'} not built yet (${stubs.slice(0, 5).map((e) => e.data.path).join(', ')}${stubs.length > 5 ? ', ...' : ''}): build them first.`);
  }
  return problems;
}

/** Fails the build on a half-set live site, with the same sentences `npm run build` prints before it starts. */
export function assertLive(site: Site): void {
  const problems = liveProblems(site);
  if (problems.length) throw new Error(`The site cannot go live:\n- ${problems.join('\n- ')}`);
}

/** `lastModified` is the day the page's text last changed (scripts/page-dates.mjs), never the day of the build. */
export function sitemapFor(site: Site): MetadataRoute.Sitemap {
  return listedPages(site).map((e) => {
    const updated = pageUpdated(e);
    return { url: site.helpers.canonical(e.data.path), ...(updated ? { lastModified: updated } : {}) };
  });
}

/**
 * Answer engines and AI crawlers, by name: being cited is the point, so they read the whole site but the form's
 * `/api/` (which holds nothing to read). A crawler named here follows this group, not `*`.
 */
export const AI_USER_AGENTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'anthropic-ai', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'CCBot'];

export function robotsFor(site: Site): MetadataRoute.Robots {
  if (!isLive(site.business)) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: [
      { userAgent: '*', allow: '/' },
      { userAgent: AI_USER_AGENTS, allow: '/', disallow: '/api/' },
    ],
    sitemap: liveUrl(site.business, '/sitemap.xml'),
  };
}

const ICON_TYPES: Record<string, string> = { png: 'image/png', svg: 'image/svg+xml', ico: 'image/x-icon', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg' };

export function manifestFor(site: Site, favicon?: string): MetadataRoute.Manifest {
  const home = site.at('/');
  const type = favicon ? ICON_TYPES[favicon.split('.').pop()?.toLowerCase() ?? ''] : undefined;
  return {
    name: site.business.name,
    ...(site.business.name.length <= 12 ? { short_name: site.business.name } : {}),
    ...(home ? { description: home.data.metaDescription } : {}),
    start_url: '/',
    display: 'browser',
    ...(favicon ? { icons: [{ src: favicon, sizes: 'any', ...(type ? { type } : {}) }] } : {}),
  };
}

const linkText = (text: string) => text.replace(/[[\]]/g, '');

/** llms.txt (llmstxt.org): the business, how to reach it, and every listed page with one line, services first. */
export function llmsFor(site: Site): string {
  const { business, helpers } = site;
  const pages = listedPages(site);
  const home = site.at('/');
  const { street, suburb, state, postcode } = business.address;
  const place = [street, [suburb, state, postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const reach = [
    ...phoneLines(business).map((line) => `- Phone${line.label ? ` (${line.label})` : ''}: ${line.number}`),
    ...(business.email ? [`- Email: ${business.email}`] : []),
    ...(place ? [`- Address: ${place}`] : []),
  ];
  const item = (e: ContentEntry) => {
    const line = e.kind === 'service' ? e.data.summary : (e.data.summary ?? e.data.metaDescription);
    return `- [${linkText(e.data.title)}](${helpers.canonical(e.data.path)})${line ? `: ${line}` : ''}`;
  };
  const services = pages.filter((e) => e.kind === 'service');
  const others = pages.filter((e) => e.kind !== 'service');
  const sections = [
    `# ${business.name}`,
    ...(home ? [`> ${home.data.metaDescription}`] : []),
    ...(reach.length ? [reach.join('\n')] : []),
    ...(services.length ? [`## Services\n\n${services.map(item).join('\n')}`] : []),
    ...(others.length ? [`## Pages\n\n${others.map(item).join('\n')}`] : []),
  ];
  return `${sections.join('\n\n')}\n`;
}
