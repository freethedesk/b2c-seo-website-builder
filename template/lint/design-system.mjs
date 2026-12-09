/**
 * The design-system ESLint rules: what keeps a component on the token contract (docs/token-contract.md). They run on
 * every file under src/, the library's and a site's own one-off components alike, through eslint.config.mjs.
 */

/**
 * Raw palette rungs and Tailwind neutrals (incl. solid black/white) drift
 * from the brand the moment a token changes. `/opacity` forms are exempt --
 * `bg-black/60` over a photo is a scrim, not a themeable colour.
 *
 * Guard is `(\s|$)`, not a `/`-based lookahead: esquery truncates a selector
 * regex at the first unescaped `/`, so a lookahead containing one silently
 * stops the rule matching anything.
 */
export const RAW_COLOUR = String.raw`(^|\s|\[|:)(bg|text|border|ring|from|via|to|fill|stroke|divide|outline|shadow|accent|caret|decoration|placeholder)-((gray|grey|slate|zinc|neutral|stone)-\d{2,3}|(black|white)(\s|$))|var\(--brand-\d{1,3}\)|#[0-9a-fA-F]{3,8}\b`;

export const RAW_COLOUR_MESSAGE =
  'Use a semantic token from tokens.css (surface-*, text-*, action-*, border-*, link) instead of a raw brand rung, hex value, Tailwind neutral or solid black/white.';

/**
 * Black text on `--action-primary` fails contrast, and `bg-action-primary/80`
 * composites toward the page instead of `--action-primary-hover`, so it
 * lightens on hover instead of darkening.
 *
 * The contrast half requires BOTH classes unprefixed, because a long class
 * string holds many states and only same-state classes paint together. Without
 * that it read `file:text-text-primary ... selection:bg-action-primary-hover`
 * as black-on-green when the two never appear at once, and a rule with false
 * positives is how a directory-wide exemption gets written.
 * The opacity half keeps no such guard: `hover:bg-action-primary/90` is wrong
 * under any prefix.
 *
 * `\x2f` not `/`: a literal `/` inside the selector regex would truncate it.
 */
export const GREEN_BUTTON = String.raw`(^|\s)bg-action-primary(-hover)?\s(.*\s)?text-text-primary(\s|$)|(^|\s)text-text-primary\s(.*\s)?bg-action-primary(-hover)?(\s|$)|hover:bg-action-primary(-hover)?\x2f\d`;

export const GREEN_BUTTON_MESSAGE =
  'On --action-primary use text-text-on-brand, and hover:bg-action-primary-hover rather than an opacity suffix. Prefer a shared primary-button component over hand-rolling the button.';

/**
 * Four feedback meanings must not fragment into eleven raw hues. Unlike
 * RAW_COLOUR this catches `/opacity` forms too -- a tinted red is still the
 * error colour. Genuinely categorical sets (no good/bad axis) MAY suppress
 * this on the line with a comment naming the categories.
 */
export const STATUS_COLOUR = String.raw`(^|\s|\[|:)(bg|text|border|ring|from|via|to|fill|stroke|divide|outline|shadow|accent|caret|decoration|placeholder)-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}`;

export const STATUS_COLOUR_MESSAGE =
  'Use a status token -- surface-/border-/text- plus danger, warning, success or info, or fill-danger/fill-warning/fill-info for a solid badge -- instead of a raw Tailwind hue. If the colour is genuinely categorical, disable this rule on the line and say what the categories are.';

/** One shared rail (`.site-shell`) so gutter/content-width live in one place. */
export const RAIL = String.raw`container\s+mx-auto|mx-auto\s+container`;

export const RAIL_MESSAGE =
  'Use the shared rail class `site-shell` (or `site-shell-narrow`) instead of `container mx-auto`.';

/**
 * Tailwind's own type scale is not this design system's type scale. Its sizes
 * are magnitudes with no role in the name, so they say nothing about what the
 * text is for, and the fixed ones do not move with the fluid ladder.
 *
 * The whole family is covered. docs/token-contract.md carries the replacement
 * table. Only two rows need judgement: text-xs is label / body-sm / caption by
 * role, and text-3xl is title-sm or title by role.
 *
 * The boundary allows a variant prefix (`sm:text-lg`) and cannot match inside a
 * role name, because every token puts the role immediately after `text-`:
 * `text-body-sm` and `text-title-sm` contain no `text-sm`.
 */
export const RAW_TYPE_SIZE = String.raw`(^|\s|:)text-(xs|sm|base|lg|xl|[2-9]xl)(\s|$)`;

export const RAW_TYPE_SIZE_MESSAGE =
  'Use a role token from this repo tokens.css instead of a fixed Tailwind size. Pick by what the text is for, not by how big it is: a badge, pill or table header is text-label; small running text is text-body-sm; body copy is text-body; a standfirst is text-lead; headings are text-title-sm, text-title, text-display and text-hero. docs/token-contract.md has the full table.';

/**
 * Rungs an older, longer scale had. Their tokens are gone, so the class
 * quietly resolves to no utility at all: the text silently renders at whatever
 * it inherits, and nothing fails.
 */
export const RETIRED_TYPE_RUNG = String.raw`(^|\s|:)text-(caption-xs|caption-sm|body-lg|body-xl|display-sm|display-md|display-lg|hero-lg|supporting|glyph|wordmark|price)(\s|$)`;

export const RETIRED_TYPE_RUNG_MESSAGE =
  'This type rung was retired and its token no longer exists, so the class does nothing. Replace by role: caption-* -> text-caption; body-lg and body-xl -> text-lead; display-sm and -md -> text-display; display-lg and hero-lg -> text-hero; supporting -> text-body. docs/token-contract.md has the table.';

/**
 * Large type should interpolate through the fluid scale, not jump at a
 * breakpoint. Narrower than RAW_TYPE_SIZE above, which now catches the same
 * classes on their own; this one survives because its message names the real
 * problem -- the pair, not the rung -- when someone writes both halves.
 */
export const RESPONSIVE_DISPLAY_TYPE = String.raw`(^|\s)(sm|md|lg|xl|2xl):text-(2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl)(\s|$)`;

export const RESPONSIVE_DISPLAY_TYPE_MESSAGE =
  'Use a named fluid type utility instead of changing large type at a breakpoint.';

/** Section rhythm comes from a named fluid step (py-section*), not a fixed py-* value. */
export const FIXED_SECTION_SPACE = String.raw`(^|\s)(sm:|md:|lg:|xl:|2xl:)?py-(10|12|14|16|20|24|28|32)(\s|$)`;

export const FIXED_SECTION_SPACE_MESSAGE =
  'Use `py-section`, `py-section-compact` or `py-section-tight` for page-level vertical rhythm.';

/**
 * Tailwind scans source as plain text for complete literal class strings; it
 * never evaluates JavaScript. `` `bg-${status}-500` `` never appears as one
 * complete string, so no CSS is generated -- the element silently renders
 * with no matching rule. Fix: a complete-string map indexed by the variable.
 *
 * Scoped to `className` and `cn()`/`clsx()` args, not every template literal,
 * since interpolation-after-hyphen also matches unrelated strings like
 * `` key={`image-${i}`} ``.
 */
export const DYNAMIC_CLASS_FRAGMENT_MESSAGE =
  'Tailwind cannot see a class name assembled with a template literal (`bg-${status}-500`) -- it only generates CSS for complete literal strings it can find as text. Use an explicit map of complete class strings instead, e.g. `{ danger: "bg-surface-danger" }[status]`.';

/**
 * Arbitrary-value brackets (`p-[23px]`, `text-[0.73rem]`, `rounded-[7px]`,
 * `font-[350]`, `shadow-[0_0_0_2px_var(--x)]`) bypass the scale the same way a
 * raw CSS literal does. The `text-[` branch requires a leading nonzero
 * digit/dot, or `clamp(`, so it doesn't also catch `text-[#hex]` (RAW_COLOUR's
 * job) or `text-[0px]` (a layout identity, same carve-out as CSS's `0` -- used
 * to visually hide text while keeping it in the DOM for accessibility).
 *
 * `clamp(` is named explicitly because a hand-written fluid size is the exact
 * thing the display scale exists to stop: `text-[clamp(2rem,4.8vw,4.8rem)]`
 * reads as deliberate engineering and is a display step nobody looked up.
 *
 * `shadow-[` is here rather than in RAW_COLOUR because the shadow that gets
 * written by hand usually has no ramp name and no hex in it at all -- it is an
 * offset/blur/spread triple over a token, which both other checks let through.
 * There is one elevation vocabulary and one ring vocabulary; a fourth shape is
 * a third scale nobody agreed to.
 *
 * The boundary is `(^|\s|:)` rather than `(^|\s)` so a variant prefix does not
 * hide the value: `hover:p-[3px]` and `focus:shadow-[...]` were both invisible
 * to this check while the bare forms were caught.
 */
const SPACING_PREFIXES =
  'p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|space-x|space-y|inset|inset-x|inset-y';
export const ARBITRARY_SCALE_VALUE = String.raw`(^|\s|:)((${SPACING_PREFIXES})-\[|text-\[(?!0(px|r?em)?\])(?=[\d.]|clamp\()|font-\[\d|rounded(-\w+)?-\[|shadow-\[)`;

export const ARBITRARY_SCALE_VALUE_MESSAGE =
  'Use a named step from tokens.css instead of an arbitrary bracket value for spacing, type size, weight, radius or shadow. Pick the nearest rung; if none fits a repeated value, extend the scale in tokens.css rather than adding a one-off here. A genuinely intrinsic or externally imposed value MAY suppress this on the line with a reason.';

/**
 * A max-width named for a space step. Tailwind reads `max-w-<name>` from the space scale before its container
 * widths, so `max-w-s` is 12px and `max-w-m` 16px: a column squeezed to a word a line, with no error. Tailwind's own
 * names that collide (`max-w-xs`, `max-w-xl`, `max-w-2xl`) are restored to its widths in tokens.css; these have no
 * width to restore.
 */
export const SPACE_MAX_WIDTH = String.raw`(^|\s|:)max-w-(4xs|s|m|ml|l|xl-half)(\s|$)`;

export const SPACE_MAX_WIDTH_MESSAGE =
  'max-w-s, max-w-m and max-w-l are the space scale here (12px, 16px, 24px), not widths. Use a measure (max-w-copy, max-w-measure-tight, max-w-measure-wide) or a Tailwind width (max-w-xs 20rem, max-w-sm 24rem, max-w-md 28rem, max-w-lg 32rem, max-w-xl 36rem).';

/**
 * All the checks in one array on one rule key: ESLint flat config REPLACES
 * a rule's options rather than merging them across matching config objects,
 * so splitting these apart silently drops all but the last block.
 */
export const designSystemSelectors = [
  { selector: `Literal[value=/${RAW_COLOUR}/]`, message: RAW_COLOUR_MESSAGE },
  { selector: `TemplateElement[value.raw=/${RAW_COLOUR}/]`, message: RAW_COLOUR_MESSAGE },
  { selector: `Literal[value=/${STATUS_COLOUR}/]`, message: STATUS_COLOUR_MESSAGE },
  { selector: `TemplateElement[value.raw=/${STATUS_COLOUR}/]`, message: STATUS_COLOUR_MESSAGE },
  { selector: `Literal[value=/${GREEN_BUTTON}/]`, message: GREEN_BUTTON_MESSAGE },
  { selector: `TemplateElement[value.raw=/${GREEN_BUTTON}/]`, message: GREEN_BUTTON_MESSAGE },
  { selector: `Literal[value=/${RAIL}/]`, message: RAIL_MESSAGE },
  { selector: `TemplateElement[value.raw=/${RAIL}/]`, message: RAIL_MESSAGE },
  {
    selector: `Literal[value=/${RESPONSIVE_DISPLAY_TYPE}/]`,
    message: RESPONSIVE_DISPLAY_TYPE_MESSAGE,
  },
  {
    selector: `TemplateElement[value.raw=/${RESPONSIVE_DISPLAY_TYPE}/]`,
    message: RESPONSIVE_DISPLAY_TYPE_MESSAGE,
  },
  {
    selector: `JSXOpeningElement[name.name='section'] JSXAttribute[name.name='className'] Literal[value=/${FIXED_SECTION_SPACE}/]`,
    message: FIXED_SECTION_SPACE_MESSAGE,
  },
  {
    selector: `JSXOpeningElement[name.name='section'] JSXAttribute[name.name='className'] TemplateElement[value.raw=/${FIXED_SECTION_SPACE}/]`,
    message: FIXED_SECTION_SPACE_MESSAGE,
  },
  {
    selector: `JSXAttribute[name.name='className'] TemplateElement[tail=false][value.raw=/-$/]`,
    message: DYNAMIC_CLASS_FRAGMENT_MESSAGE,
  },
  {
    selector: `CallExpression[callee.name=/^(cn|clsx)$/] TemplateElement[tail=false][value.raw=/-$/]`,
    message: DYNAMIC_CLASS_FRAGMENT_MESSAGE,
  },
  { selector: `Literal[value=/${RAW_TYPE_SIZE}/]`, message: RAW_TYPE_SIZE_MESSAGE },
  { selector: `TemplateElement[value.raw=/${RAW_TYPE_SIZE}/]`, message: RAW_TYPE_SIZE_MESSAGE },
  { selector: `Literal[value=/${RETIRED_TYPE_RUNG}/]`, message: RETIRED_TYPE_RUNG_MESSAGE },
  {
    selector: `TemplateElement[value.raw=/${RETIRED_TYPE_RUNG}/]`,
    message: RETIRED_TYPE_RUNG_MESSAGE,
  },
  { selector: `Literal[value=/${ARBITRARY_SCALE_VALUE}/]`, message: ARBITRARY_SCALE_VALUE_MESSAGE },
  {
    selector: `TemplateElement[value.raw=/${ARBITRARY_SCALE_VALUE}/]`,
    message: ARBITRARY_SCALE_VALUE_MESSAGE,
  },
  { selector: `Literal[value=/${SPACE_MAX_WIDTH}/]`, message: SPACE_MAX_WIDTH_MESSAGE },
  { selector: `TemplateElement[value.raw=/${SPACE_MAX_WIDTH}/]`, message: SPACE_MAX_WIDTH_MESSAGE },
];

/** Builds the full `no-restricted-syntax` entry; caller supplies files/ignores. */
export function designSystemNoRestrictedSyntax() {
  return ['error', ...designSystemSelectors];
}

/**
 * CSS Modules are an explicit exception (animation, complex pseudo-element
 * artwork, canvas/SVG/WebGL, uncontrolled rich content, a genuinely complex
 * selector), not a default. This blocks every `*.module.css` import; a site permits a
 * specific approved file by adding its path to the config block's own
 * `ignores`, with a comment naming which exception it is -- so a new one
 * requires a visible, reviewable decision instead of just appearing.
 */
export const CSS_MODULE_BOUNDARY_MESSAGE =
  "CSS Modules are an exception, not a default. If this file is one of the named exceptions (animation, complex artwork, canvas or SVG, uncontrolled rich content, a genuinely complex selector), add its path to this config block's `ignores` with a comment saying which.";

/** The site's links are plain `<a>`: the build deletes the data `next/link` would fetch (scripts/drop-route-data.mjs). */
export const NEXT_LINK_MESSAGE =
  "Link a page of the site with `Link` from '@/components/common/Link', a plain <a>: the build keeps none of the data next/link fetches.";

export function cssModuleBoundaryImports() {
  return [
    'error',
    {
      paths: [{ name: 'next/link', message: NEXT_LINK_MESSAGE }],
      patterns: [{ group: ['*.module.css'], message: CSS_MODULE_BOUNDARY_MESSAGE }],
    },
  ];
}
