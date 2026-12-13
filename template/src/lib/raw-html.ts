/**
 * Dangerous HTML in a page's text. Markdown passes raw HTML through to the page as it is, so text captured from a
 * hacked site could carry a script or hidden links into the build. Ordinary formatting (bold, a line break, a heading,
 * a table, a plain link or image) is kept; the build refuses what can run, load another site, hide content or change
 * the page's head (`loadCollection`), naming the file and line.
 *
 * Comments are kept: a browser runs nothing in one, and nothing in one is shown or followed as a link. Their contents
 * are not read, except an old Internet Explorer conditional comment (`<!--[if IE]>`), refused: it is a way to hide a
 * script.
 */
import { marked, type Token } from 'marked';

export interface RawHtml {
  /** 1-based, in the whole file. */
  line: number;
  /** The tag as written, cut short. */
  html: string;
  /** What is wrong with it, in plain words: "a script", "hidden content". */
  why: string;
}

/** Tags that run, load or show another site, change the page's head, or take input. */
const REFUSED: Record<string, string> = {
  script: 'a script',
  noscript: 'hidden content',
  style: 'a style sheet',
  iframe: 'a frame showing another site',
  frame: 'a frame showing another site',
  frameset: 'a frame showing another site',
  object: 'an embedded object',
  embed: 'an embedded object',
  applet: 'an embedded object',
  portal: 'a frame showing another site',
  svg: 'an inline SVG, which can hold a script',
  math: 'inline MathML, which can hold a script',
  template: 'a template, which can hold a script',
  meta: 'a meta tag',
  link: 'a link tag, which loads another file',
  base: 'a base tag, which redirects every link',
  form: 'a form',
  input: 'a form field',
  button: 'a form button',
  textarea: 'a form field',
  select: 'a form field',
};

/** Attributes holding an address. */
const URL_ATTRIBUTES = new Set(['href', 'src', 'srcset', 'action', 'formaction', 'poster', 'background', 'cite', 'data', 'xlink:href', 'ping', 'longdesc', 'lowsrc', 'dynsrc']);
/** Where a link may go: a web page, a phone, a text message, an email, or this site. */
const LINK_SCHEMES = new Set(['http', 'https', 'tel', 'mailto', 'sms']);
/** Where an image or other file may come from. */
const FILE_SCHEMES = new Set(['http', 'https']);

/** A class that hides what it is on, in the site's own CSS (Tailwind) or a common one. */
const HIDING_CLASS = /^(?:hidden|invisible|sr-only|visually-hidden|screen-reader-text|opacity-0|h-0|w-0|text-\[0(?:px)?\]|d-none|hide)$/i;

/** Inline styles that hide what they are on, or run something: the usual ways spam links are hidden. */
const HIDING_STYLE: RegExp[] = [
  /display\s*:\s*none/,
  /visibility\s*:\s*(?:hidden|collapse)/,
  /font-size\s*:\s*0(?![.\d])/,
  /opacity\s*:\s*(?:0*\.)?0+(?![.\d])/,
  /(?:^|[;\s])(?:max-)?(?:height|width)\s*:\s*0(?![.\d])/,
  /(?:^|[;\s])(?:left|top|right|bottom|text-indent|margin-left|margin-top)\s*:\s*-\s*\d{3,}/,
  /clip\s*:\s*rect\(\s*0/,
  /clip-path\s*:\s*inset\(\s*(?:50|100)%/,
  /transform\s*:\s*scale\(\s*0(?![.\d])/,
];
const RUNNING_STYLE = /expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|@import/;

const short = (html: string) => {
  const one = html.replace(/\s+/g, ' ').trim();
  return one.length > 60 ? `${one.slice(0, 57)}...` : one;
};

const lineAt = (text: string, at: number) => text.slice(0, at).split('\n').length;

/** An attribute's value as a browser reads it: character references decoded. */
function decode(value: string): string {
  const named: Record<string, string> = { colon: ':', tab: '\t', newline: '\n', lpar: '(', rpar: ')', sol: '/', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
  return value.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));?/gi, (whole, hex: string, dec: string, name: string) => {
    if (hex) return String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff));
    if (dec) return String.fromCodePoint(Math.min(parseInt(dec, 10), 0x10ffff));
    return named[name.toLowerCase()] ?? whole;
  });
}

/** An address's scheme, lower case, as a browser reads it (spaces and control characters dropped); none for a relative one. */
function schemeOf(url: string): string | null {
  // eslint-disable-next-line no-control-regex
  const bare = decode(url).replace(/[\u0000- \u007f-\u009f]/g, '').toLowerCase();
  const scheme = /^([a-z][a-z0-9+.-]*):/.exec(bare);
  return scheme ? scheme[1] : null;
}

/** What is dangerous in one opening tag, or null. */
function tagProblem(name: string, attributes: string): string | null {
  if (REFUSED[name]) return REFUSED[name];
  for (const [, rawName, rawValue = ''] of attributes.matchAll(/([^\s"'>/=]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g)) {
    const attribute = rawName.toLowerCase();
    const value = decode(rawValue.replace(/^(["'])([\s\S]*)\1$/, '$2'));
    if (attribute.startsWith('on')) return 'code that runs on the page';
    if (attribute === 'srcdoc') return 'a frame showing another page';
    if (attribute === 'hidden') return 'hidden content';
    if (attribute === 'aria-hidden' && value.trim().toLowerCase() !== 'false') return 'hidden content';
    if (attribute === 'class' && value.split(/\s+/).some((token) => HIDING_CLASS.test(token))) return 'hidden content';
    if (attribute === 'style') {
      const style = value.toLowerCase().replace(/\/\*[\s\S]*?\*\//g, '');
      if (RUNNING_STYLE.test(style)) return 'a style that loads or runs something';
      if (HIDING_STYLE.some((rule) => rule.test(style))) return 'hidden content';
    }
    if (URL_ATTRIBUTES.has(attribute)) {
      const urls = attribute === 'srcset' ? value.split(',').map((part) => part.trim().split(/\s+/)[0] ?? '') : [value];
      const allowed = attribute === 'href' ? LINK_SCHEMES : FILE_SCHEMES;
      for (const url of urls) {
        const scheme = schemeOf(url);
        if (scheme && !allowed.has(scheme)) return scheme === 'javascript' || scheme === 'vbscript' ? 'code that runs on the page' : `a ${scheme}: address`;
      }
    }
  }
  return null;
}

/** Each dangerous tag in a piece of HTML, with where it starts. Comments are skipped (see the file's note). */
export function dangerousTags(html: string): { at: number; html: string; why: string }[] {
  const found: { at: number; html: string; why: string }[] = [];
  const pattern = /<!--([\s\S]*?)(?:-->|$)|<!\[if[^>]*>|<([A-Za-z][A-Za-z0-9:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  for (const match of html.matchAll(pattern)) {
    const [whole, comment, name, attributes = ''] = match;
    let why: string | null = null;
    if (comment !== undefined) why = /^\s*\[if\b/i.test(comment) ? 'a conditional comment, a way to hide a script' : null;
    else if (!name) why = 'a conditional comment, a way to hide a script';
    else why = tagProblem(name.toLowerCase(), attributes);
    if (why) found.push({ at: match.index, html: short(whole), why });
  }
  return found;
}

/**
 * Each dangerous tag in a Markdown body. Code spans and blocks are text, so a tag in one is fine. `offset`: the lines
 * above the body (the frontmatter), so a line number is the file's.
 */
export function rawHtmlIn(markdown: string, offset = 0): RawHtml[] {
  const found: RawHtml[] = [];
  let from = 0;
  marked.walkTokens(marked.lexer(markdown), (token: Token) => {
    if (token.type !== 'html') return;
    const raw = token.raw.trim();
    if (!raw) return;
    let at = markdown.indexOf(raw, from);
    if (at < 0) at = markdown.indexOf(raw);
    if (at >= 0) from = at + raw.length;
    for (const tag of dangerousTags(raw)) {
      found.push({ line: offset + lineAt(markdown, Math.max(at, 0)) + lineAt(raw, tag.at) - 1, html: tag.html, why: tag.why });
    }
  });
  return found;
}

/** Each dangerous tag in the frontmatter's text, with its line in the file (`source`, the whole file). */
export function rawHtmlInData(data: unknown, source: string): RawHtml[] {
  const found: RawHtml[] = [];
  const visit = (value: unknown) => {
    if (typeof value === 'string') {
      for (const tag of dangerousTags(value)) {
        let at = source.indexOf(value.slice(tag.at, tag.at + 20));
        if (at < 0) at = source.indexOf(/^<[^\s"'>/]+/.exec(tag.html)?.[0] ?? tag.html);
        found.push({ line: at >= 0 ? lineAt(source, at) : 1, html: tag.html, why: tag.why });
      }
    } else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') Object.values(value).forEach(visit);
  };
  visit(data);
  return found;
}

/** What to do about a refusal, for the build's error and the page check. */
export const RAW_HTML_REMEDY =
  'It is most likely text captured from a hacked original site. Remove it: never keep it or rewrite it into the page (a genuine embed, a video or a booking form, is a block or custom component, its site in data.ts `loads`). Then record it for the hand-over: append a line to .handoff/site-findings.md, "- <the original page\'s address>: <what it held, in plain words: hidden links to another site, a script from another site>".';

/** The build's refusal, one line a tag. */
export function rawHtmlProblem(found: { file: string; line: number; html: string; why: string }[]): string {
  return [
    `Dangerous HTML in page text (${found.length}). ${RAW_HTML_REMEDY}`,
    ...found.map((f) => `- ${f.file}:${f.line}: ${f.html} (${f.why})`),
  ].join('\n');
}
