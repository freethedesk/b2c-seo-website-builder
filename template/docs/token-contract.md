# The token contract

Every colour, size, space, radius and shadow a component uses has a name in `src/styles/tokens.css`. Components use
the names. A site sets the values, in `src/app/theme.css`. That split is what lets one library wear any brand.

## Rules

1. **Components use semantic names.** `bg-surface-muted`, `text-text-primary`, `border-border-default`. The palette
   ramps (`--slate-*`, `--blue-*`) stay inside the token file. No hex values, no Tailwind greys, no solid black or
   white in a component.
2. **Names say which property they are for:** `--surface-*`, `--text-*`, `--border-*`, `--fill-*`. No site invents a
   second name for a role that has one.
3. **One interactive colour.** `--action-primary` is what you click. `--accent` is decoration and never a second
   action colour. Feedback uses `danger`, `warning`, `success` and `info`.
4. **Focus is two tokens:** `--focus-ring` (an outline, for a button or a link drawn as a box) and `--ring-field` (a
   box-shadow, for a form field). Neither is written by hand.
5. **Nine type sizes are the whole vocabulary.** Tailwind's own sizes (`text-sm`, `text-xl`) are not used.
6. **Pick an existing step before adding one.** No arbitrary values (`p-[23px]`, `rounded-[7px]`,
   `text-[0.9rem]`) for spacing, type size, weight, radius or shadow.
7. **A theme changes values, never names.**

`npm run lint` enforces 1, 5 and 6, and catches the common breaks of 3. A value that is truly one of a kind (an
iframe's ratio, a logo's size) may suppress the rule on its line, with the reason in the comment. Suppress it only
where lint reports it: a width or a height written as an arbitrary value (`h-[700px]`) is not reported.

## The nine type sizes

Each name is a role. Pick by what the text is for, not by how big it looks. The sizes below body copy are fixed;
body copy and above grow with the screen, between a 320px and a 1240px viewport.

| class | the text is | size |
|---|---|---|
| `text-caption` | dense metadata, fine print | 0.66rem |
| `text-label` | a badge, pill, table header or kicker: anything uppercase, spaced or heavy | 0.72rem |
| `text-body-sm` | small running text: helper lines, captions | 0.78rem |
| `text-body` | body copy, form labels and inputs, links | 0.875rem to 1rem |
| `text-lead` | an intro paragraph: the one size above body copy | 1.0625rem to 1.25rem |
| `text-title-sm` | a card heading or sub-heading | 1.375rem to 1.875rem |
| `text-title` | a section heading | 1.75rem to 2.5rem |
| `text-display` | a page heading | 2.25rem to 3.75rem |
| `text-hero` | the one oversized statement a site is allowed | 2.625rem to 4.5rem |

Replacing a Tailwind size: `text-xs` is `label`, `body-sm` or `caption` by role; `text-sm` and `text-base` are
`body`; `text-lg` and `text-xl` are `lead`; `text-2xl` is `title-sm`; `text-3xl` is `title-sm` or `title` by role;
`text-4xl` is `display`; `text-5xl` and up are `hero`.

The size names are generated into `src/lib/text-sizes.generated.ts` so `cn()` can tell a size from a colour. After
changing the sizes in `tokens.css`, run `npm run tokens:text-scale`.

## The other scales

| Family | Classes | Steps |
|---|---|---|
| Space | `p-*`, `m-*`, `gap-*` | `4xs` 2px, `3xs` 4px, `2xs` 6px, `xs` 8px, `s` 12px, `m` 16px, `ml` 20px, `l` 24px, then `xl`, `2xl`, `3xl`, which grow with the screen |
| Section rhythm | `py-section` | every band's padding, top and bottom, the hero's included: one standard amount |
| Radius | `rounded-*` | `2xs`, `xs`, `sm`, `md`, `lg`, `pill`, `circle` |
| Shadow | `shadow-*` | `xs`, `s`, `m`, `l`, `xl` |
| Weight | `font-*` | `normal` 400, `medium` 500, `semibold` 600, `control` and `strong` 700, `heavy` 800, `black` 900 |
| Page rail | `site-shell` | the gutter and the content width, in one class |

Other fixed values: `--tap-min` (44px, the smallest touch target), `--header-height` and `--header-height-lg`.

## Colour roles

| Family | Roles | Where they show |
|---|---|---|
| Surfaces | `surface-page`, `surface-muted`, `surface-tint`, `surface-tint-strong`, `surface-dark`, `surface-dark-soft`, `surface-dark-hover`, `surface-inverse` | `page`: the page, the header, the footer, cards and fields. `muted`: every other band, and the heroes under `--site-hero-bg`. `tint`: a hovered menu row, a table's head in prose. `tint-strong`: the `tint` band, a photo tile before it loads, a key fact's disc. `dark`: the info bar, the enquiry band, the call panel, the `dark` band, a closing tile. `dark-soft`, `dark-hover`: a card on a dark band. `inverse`: no library part; a custom one may use it |
| Text | `text-primary`, `text-secondary`, `text-control`, `text-muted`, `text-subtle`, `text-action`, `text-on-dark`, `text-on-dark-muted`, `text-on-dark-subtle`, `text-on-brand` | `primary`: headings and body copy. `muted`: leads, labels, the footer. `subtle`: a person's note. `action`: phone numbers, the trail, a kicker. `on-dark-muted`: text on a dark band. `on-dark-subtle`: the info bar's separators. `on-brand`: text on the action colour |
| Links in prose | `--link`, `--link-hover` | links in a page's words |
| Borders | `border-default`, `border-strong`, `border-focus`, `border-on-dark`, `border-on-dark-strong` | `strong`: form fields |
| Action and accent | `action-primary`, `accent`, `accent-on-dark`, `--eyebrow-accent` | `action-primary`: buttons, the menu's arrows. `accent`: the kicker's marker, the home hero's rule and the corner behind its photo, an inner hero's bottom edge, the questions' +, a rating's star, a key fact's icon. `accent-on-dark`: icons on a dark band. `--eyebrow-accent`: a kicker's words (default `text-action`) |
| Feedback | `surface-`, `border-`, `fill-` and `text-` with `success`, `warning`, `danger` or `info` | |
| Focus | `--focus-ring`, `--ring-field` | |

As a class, the family comes after the property: `bg-surface-page`, `text-text-primary`, `border-border-default`.
The doubled word is deliberate.

Two roles with the same value are still two roles. Text on the action button and text on a dark band may both be
white today and differ tomorrow.

## The theme

`src/app/theme.css` sets the brand under `[data-site]`, with `font-family: var(--font-body)` there too, or body text
stays Arial. `--header-height` and `--header-height-lg` go on `:root` instead: the page's scroll padding reads them
outside `[data-site]`. A role defined from another follows the theme: `--font-heading` (from `--font-body`),
`--text-on-brand` (`--text-on-dark`), `--border-focus`, `--ring-field` and `--ring-halo` (`--action-primary`),
`--site-cta-on-dark` (`--surface-page`) and `--site-text-on-cta-on-dark` (`--text-action`) are declared again on
`[data-site]`, so they take the theme's values. A theme sets any of them outright where the brand wants another.

Beyond colours, a theme sets:

| Setting | What it does | Default |
|---|---|---|
| `--font-body`, `--font-heading` | the two typefaces, loaded with next/font in `layout.tsx`: each with the weights the site uses that the face has (`npm run foundation` lists them). A variable face may leave `weight` out and loads its whole range | Arial |
| `--weight-heavy`, `--weight-black` | heading weight | 800, 900 |
| `--action-primary`, `--text-on-brand` | the filled button and its text | blue, white |
| `--site-hero-size`, `--site-title-size` | the home h1 and every other page's h1 | the hero and display sizes |
| `--site-heading-tracking` | headings' letter spacing | -0.025em |
| `--site-hero-bg` | the heroes' ground, over their muted surface: a plain colour, a gradient (ending in that surface's colour) or a `url()` | none |
| `--site-marker-size`, `--site-marker-radius` | the marker before a section's kicker | a 7px dot |
| `--site-cta-on-dark`, `--site-text-on-cta-on-dark` | the filled button on a dark band (the call panel, the enquiry band) | white, the library's blue |
| `--site-cta-image` | a photo set into `CtaBand`, a part for a custom component; the pages' enquiry band has none | none |
| `--header-height`, `--header-height-lg` | the sticky header's height, on `:root`; a `header.logoSize: 'tall'` logo (56px, 64px from lg) fits the default, so leave both | 68px, 78px |
| `--radius-s`, `--radius-m`, `--radius-l`, `--radius-pill` | corners, and the button's shape | 6px, 8px, 10px, a pill |

A theme may also set tokens for one part of the page, by naming the part:

```css
/* A dark header, for a logo made for a dark ground. */
[data-site] header {
  --surface-page: #1a1a1a;
  --text-primary: #ffffff;
  --text-action: #fdd803;
}
```

Every pair of text and background a theme makes has to meet 4.5:1 contrast. `npm run check:look` reports the pairs
that fail.

## What breaks without an error

- A class for a size that does not exist (`text-body-lg`) makes no CSS, so the text takes whatever size it inherits.
- A class built from pieces (`` `bg-${tone}-500` ``) makes no CSS either: Tailwind only finds class names written
  out whole. Use a map of whole class names.
- A `var()` naming a token that does not exist makes the whole declaration invalid.
- `max-w-` takes a space step's name before a width's: `max-w-s` is 12px, not a small width. The widths are
  `max-w-3xs` to `max-w-xs` (16 to 20rem), `max-w-sm` to `max-w-lg`, `max-w-xl` to `max-w-3xl` (36 to 48rem),
  `max-w-copy`, `max-w-measure-tight`/`-wide` and `max-w-caption` (11ch: a caption beside a badge).

Lint catches the first two and the last.
