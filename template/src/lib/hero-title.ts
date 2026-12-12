/**
 * The home hero's h1 is set smaller as its title gets longer: at the full hero size a long title fills five or six
 * lines beside the photo. Each band is a share of `--site-hero-size` (72px on a desktop), so a site's own hero size and
 * the phone's size shrink by the same ratios. Longest band first; a title under all of them keeps the full size.
 */
export const HERO_TITLE_BANDS = [
  { from: 50, size: 'calc(var(--site-hero-size) * 52 / 72)' },
  { from: 41, size: 'calc(var(--site-hero-size) * 60 / 72)' },
] as const;

/** The CSS font size for a home hero title of this text, or undefined for the full hero size. */
export function heroTitleSize(title: string): string | undefined {
  const length = Array.from(title.trim()).length;
  return HERO_TITLE_BANDS.find((band) => length >= band.from)?.size;
}
