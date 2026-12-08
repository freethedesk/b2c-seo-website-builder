/**
 * Finds the images on a page that could be the business's logo and ranks them. The result is a guess for an agent
 * to confirm by eye: the logo is the one part of the brand the new site keeps unchanged.
 */
import { absolute, imageSource, squash } from './read.mjs';
import { bare } from './urls.mjs';

const NOT_THE_LOGO = /partner|client|sponsor|payment|badge|award|associat|member|accredit|supplier|carousel|slider|testimonial|review|social/i;
const HEADER = /(^|[\s_-])(header|masthead|navbar|site-branding|topbar)([\s_-]|$)/i;
const said = (el) => [el.attribs.class, el.attribs.id, el.attribs.alt, el.attribs.title, el.attribs['aria-label']].filter(Boolean).join(' ');

export function logoCandidates($, pageUrl, siteOrigin) {
  const host = bare(new URL(siteOrigin).hostname);
  const linksHome = (href) => {
    const full = absolute(href, pageUrl);
    if (!full) return false;
    const url = new URL(full);
    return bare(url.hostname) === host && /^\/(index\.(html?|php)|home\/?)?$/i.test(url.pathname);
  };
  const inHeader = (chain) => chain.some((el) => el.name === 'header' || el.attribs?.role === 'banner' || HEADER.test(`${el.attribs?.class ?? ''} ${el.attribs?.id ?? ''}`));
  const found = [];

  $('img').each((order, el) => {
    const src = imageSource(el.attribs);
    const full = src && absolute(src, pageUrl);
    if (!full) return;
    const chain = $(el).parents().toArray();
    const own = `${said(el)} ${full.split('/').pop()}`;
    const why = [];
    let score = 0;
    const mark = (points, reason) => {
      score += points;
      why.push(reason);
    };
    if (/logo/i.test(own)) mark(4, 'named "logo"');
    if (inHeader(chain)) mark(3, 'in the header');
    const link = chain.find((parent) => parent.name === 'a' && parent.attribs.href);
    if (link && linksHome(link.attribs.href)) mark(3, 'links to the home page');
    if (NOT_THE_LOGO.test(`${chain.slice(0, 4).map(said).join(' ')} ${own}`)) mark(-4, 'looks like a partner or badge image');
    if (chain.some((parent) => parent.name === 'footer')) score -= 1;
    const [width, height] = [Number(el.attribs.width), Number(el.attribs.height)];
    if ((width && width < 40) || (height && height < 20)) score -= 2;
    if (score > 0) found.push({ kind: 'image', src: full, alt: squash(el.attribs.alt ?? ''), score, why, order });
  });

  // A logo drawn straight into the page as SVG, inside the header's link to the home page.
  $('a[href]').each((_, a) => {
    if (!linksHome(a.attribs.href) || $(a).find('img').length) return;
    const svg = $(a).find('svg').first();
    if (svg.length && inHeader($(a).parents().toArray())) {
      found.push({ kind: 'inline-svg', markup: $.html(svg), score: 6, why: ['drawn in the header, links to the home page'], order: 0 });
    }
  });

  $('script[type="application/ld+json"]').each((_, el) => {
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(visit);
      const logo = typeof node.logo === 'string' ? node.logo : node.logo?.url;
      const full = typeof logo === 'string' && absolute(logo, pageUrl);
      if (full) found.push({ kind: 'image', src: full, alt: '', score: 5, why: ['named as the logo in the page\'s structured data'], order: 0 });
      Object.values(node).forEach(visit);
    };
    try {
      visit(JSON.parse($(el).html() ?? ''));
    } catch {
      /* Not valid JSON: nothing to read. */
    }
  });

  $('link[rel~="icon"], link[rel="apple-touch-icon"]').each((_, el) => {
    const full = el.attribs.href && absolute(el.attribs.href, pageUrl);
    if (full) found.push({ kind: 'icon', src: full, alt: '', score: 1, why: ['the site icon'], order: 999 });
  });

  // The same file found two ways is one candidate with both reasons.
  const merged = [];
  for (const candidate of found) {
    const same = candidate.src && merged.find((other) => other.src === candidate.src);
    if (same) {
      same.score += candidate.score;
      same.why.push(...candidate.why.filter((reason) => !same.why.includes(reason)));
    } else merged.push(candidate);
  }
  return merged.sort((a, b) => b.score - a.score || a.order - b.order).map(({ order, ...candidate }) => candidate);
}
