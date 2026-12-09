import type { GlyphName } from '@/components/site/icons';
import { siteHref } from '@/lib/paths';

/** The sprite's address. A route, not a public file, so a build served in a folder moves it with the pages. */
const SPRITE = siteHref('', '/icons.svg');

/**
 * A mark of the sprite (app/icons.svg/route.ts): a short `<use>` in place of the whole drawing, which every page would
 * otherwise carry twice (its HTML and its data). Decorative, as lucide's are; `className` sets its size and colour.
 */
export function Glyph({ name, className, strokeWidth = 2 }: { name: GlyphName; className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" strokeWidth={strokeWidth} aria-hidden="true" className={className}>
      <use href={`${SPRITE}#${name}`} />
    </svg>
  );
}
