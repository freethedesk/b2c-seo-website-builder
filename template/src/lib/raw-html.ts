/**
 * Raw HTML in a page's text. Markdown passes it through to the page as it is, so text captured from a hacked site could
 * carry a script or hidden links into the build. The build refuses it (`loadCollection`), naming the file and line.
 */
import { marked, type Token } from 'marked';

/** A body section's heading with its id, the one tag a page's Markdown keeps: `<h2 id="costs">What it costs</h2>`. */
const SECTION_HEADING = /^<(h[23]) id="[A-Za-z0-9_-]+">[^<>]*<\/\1>$/;

/** An opening, closing or self-closing tag, or a comment, in frontmatter text. */
const TAG = /<\/?[a-z][a-z0-9-]*(?:\s[^<>]*)?\/?>|<!--/i;

export interface RawHtml {
  /** 1-based, in the whole file. */
  line: number;
  /** The tag as written, cut short. */
  html: string;
}

const short = (html: string) => {
  const one = html.replace(/\s+/g, ' ').trim();
  return one.length > 60 ? `${one.slice(0, 57)}...` : one;
};

const lineAt = (text: string, at: number) => text.slice(0, at).split('\n').length;

/**
 * Each raw HTML tag or comment in a Markdown body. Code spans and blocks are text, so a tag in one is fine. `offset`:
 * the lines above the body (the frontmatter), so a line number is the file's.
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
    if ((token as { block?: boolean }).block && SECTION_HEADING.test(raw)) return;
    found.push({ line: offset + lineAt(markdown, Math.max(at, 0)), html: short(raw) });
  });
  return found;
}

/** Each frontmatter string holding a tag, with its line in the file (`source`, the whole file). */
export function rawHtmlInData(data: unknown, source: string): RawHtml[] {
  const found: RawHtml[] = [];
  const visit = (value: unknown) => {
    if (typeof value === 'string') {
      const tag = value.match(TAG);
      if (!tag) return;
      const at = source.indexOf(tag[0]);
      found.push({ line: at >= 0 ? lineAt(source, at) : 1, html: short(tag[0]) });
    } else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') Object.values(value).forEach(visit);
  };
  visit(data);
  return found;
}

/** The build's refusal, one line a tag. */
export function rawHtmlProblem(found: { file: string; line: number; html: string }[]): string {
  return [
    `Raw HTML in page text (${found.length}). Markdown would put it on the page as it is, so text from a hacked site could carry a script or hidden links. Write it as Markdown, or as a block; only a section heading's <h2 id="..."> or <h3 id="..."> line is kept:`,
    ...found.map((f) => `- ${f.file}:${f.line}: ${f.html}`),
  ].join('\n');
}
