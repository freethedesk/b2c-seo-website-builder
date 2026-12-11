# Style

The library decides layout and structure. Style is the theme: `src/app/theme.css` and the fonts in
`src/app/layout.tsx`. The aim is a professional, modern site that suits the business's logo. The original site is
inspiration, not a specification.

## The brand

- The logo is the one fixed thing. It is used unchanged.
- No logo image, but the name set as styled text in the header: that text is the logo. Match its font and its
  styling (capitals, weight, letter spacing, colour) as closely as possible.
- No logo at all (a new business): the colours and faces are free, to suit the trade, and the name is drawn as a
  wordmark in the heading face (`npm run wordmark`).
- Build the palette from the logo's colours, so the site looks right with the logo on it.
- The original site's colours are inspiration. Keep the ones that suit the logo; change the rest.
- A logo with too little colour to build from (black, white or one grey) takes its palette from the original site.
- The filled button (`--action-primary`) is the logo's strongest colour that passes contrast as a button. If none
  does, use a darker shade of it and say so in the theme's opening comment.
- The accent (`--accent`) is decoration: markers and rules. It is never a second button colour.
- A logo made for a dark background gets a dark header and footer.
- A logo that suits `neither` ground in `logo.json` has a near-white part and a near-black part. Put it on a mid-tone
  header and footer that both parts read on, and say so in `risks`: the person may have a version for one ground.
- Keep what is distinctive about the original where it still looks good (a shape, a photo style). Drop what dates it.

## Fonts

- Choose typefaces that suit the logo and the business. They need not be the original site's.
- Two families at most: one for headings, one for text.
- Set heading weight (`--weight-heavy`, `--weight-black`) to suit the face. A light serif wants 600, a heavy sans
  700 or 800.

## Contrast

- Every pair of text and background meets 4.5:1. `npm run check:look` reports the pairs that fail.
- A brand colour too light for text on white is used for fills and markers only.

## The theme file

- Values only, never new names (`docs/token-contract.md`).
- Set every role the brand changes directly.
- Start with a comment saying where each colour and font came from.

## Custom components

- Semantic tokens only. No hex values, no Tailwind sizes, no arbitrary values.
- Compose from the library's sections so the component sits in the page's rhythm.

## Look

After the build, run `npm run check:look`, then screenshot every page type on a phone and a desktop and look at each
one. Fix and re-shoot until the first phone screen of the home page shows what the business does, where, and how to
call or book.
