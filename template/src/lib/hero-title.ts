/**
 * The hero h1's size, chosen to fill its lines: two for a title of up to TWO_LINES characters, three for a longer one,
 * never so large that the longest word overflows the column. The size is a share of the text column's width (`cqi`:
 * the column is a container), capped at `--site-hero-size` on the home page and a step smaller on a service page. The
 * h1 is balanced (`text-wrap: balance`), so its lines come out even.
 */

/** A title of this many characters or fewer aims for two lines; a longer one, three. */
export const TWO_LINES = 32;
/** A heading glyph's average width across a line of words, in em: heavy display faces measure 0.44 to 0.47. */
export const GLYPH = 0.52;
/** The same for one long word on its own (its capitals and wide letters), wider still, so it never overflows. */
export const WORD_GLYPH = 0.58;
/** A service page's cap, as a share of the home page's. */
export const SERVICE_STEP = 0.85;

/** Lines the title takes when each holds at most `width` characters, broken only between words. */
function linesAt(words: number[], width: number): number {
  let lines = 1;
  let used = -1;
  for (const word of words) {
    if (used + 1 + word > width && used >= 0) {
      lines++;
      used = word;
    } else used += 1 + word;
  }
  return lines;
}

/**
 * The longest line, in characters, when the title is broken between words into as few as its lines (two, or three
 * past TWO_LINES characters) with the longest line as short as it can be; and the longest word.
 */
export function lineChars(title: string): { line: number; word: number } {
  const words = title.trim().split(/\s+/).map((part) => Array.from(part).length);
  const length = words.reduce((sum, word) => sum + word, 0) + words.length - 1;
  const lines = length <= TWO_LINES ? 2 : 3;
  const word = Math.max(1, ...words);
  let line = word;
  while (linesAt(words, line) > lines) line++;
  return { line, word };
}

/** The CSS font size for a hero title: the size that fits its lines in the column, at most the cap. */
export function heroTitleSize(title: string, { service = false }: { service?: boolean } = {}): string {
  const cap = service ? `calc(var(--site-hero-size) * ${SERVICE_STEP})` : 'var(--site-hero-size)';
  const { line, word } = lineChars(title);
  const fit = Math.round(Math.min(100 / (line * GLYPH), 100 / (word * WORD_GLYPH)) * 100) / 100;
  return `min(${cap}, ${fit}cqi)`;
}
