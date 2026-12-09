import { CalendarDays, Check, ClipboardList, Clock, Mail, MapPin, MessageCircle, MessageSquareText, Phone, type LucideIcon } from 'lucide-react';
import type { SVGProps } from 'react';

/** The handful of icons the library's components share, so every page draws the same phone and pin. */
export const Icon = {
  phone: Phone,
  calendar: CalendarDays,
  /** An enquiry or quote form, for a business whose booking link is "Get a Free Quote". */
  quote: ClipboardList,
  pin: MapPin,
  mail: Mail,
  clock: Clock,
  check: Check,
  /** A text-only line (`sms:`), beside the phone. */
  text: MessageSquareText,
  /** A chat with the business (`ChatButton`). */
  chat: MessageCircle,
};

const mark = (d: string) =>
  function Mark(props: SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
        <path d={d} />
      </svg>
    );
  };

/** The networks' shapes, which SocialIcon draws and the sprite holds. The shapes follow Simple Icons (CC0). */
const SOCIAL_PATHS = {
  facebook: 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z',
  instagram: 'M7.03.084c-1.277.06-2.149.264-2.911.563-.789.308-1.458.72-2.123 1.388S.925 3.368.62 4.158C.324 4.922.124 5.795.068 7.072.012 8.35-.001 8.761.005 12.02c.006 3.259.02 3.667.082 4.947.061 1.277.264 2.148.563 2.911.308.789.72 1.457 1.388 2.123.668.665 1.337 1.074 2.129 1.38.763.295 1.636.496 2.913.552 1.278.056 1.689.069 4.947.063 3.258-.006 3.668-.021 4.948-.082 1.28-.06 2.147-.265 2.91-.563.789-.309 1.458-.72 2.123-1.388.665-.668 1.074-1.338 1.379-2.128.296-.763.497-1.636.552-2.912.056-1.281.069-1.69.063-4.948-.006-3.258-.021-3.667-.082-4.946-.06-1.28-.264-2.149-.563-2.912-.308-.789-.72-1.457-1.388-2.123C21.3 1.33 20.63.921 19.84.616c-.764-.295-1.636-.497-2.913-.552C15.649.008 15.238-.006 11.979 0 8.72.007 8.311.021 7.031.084m.14 21.693c-1.17-.05-1.805-.245-2.229-.408-.56-.216-.96-.477-1.382-.895-.422-.418-.681-.819-.9-1.378-.165-.424-.363-1.058-.417-2.228-.06-1.264-.072-1.644-.079-4.848-.007-3.204.005-3.583.061-4.848.05-1.169.246-1.805.408-2.228.216-.561.476-.96.895-1.382.419-.422.819-.681 1.378-.9.423-.165 1.058-.361 2.227-.417 1.265-.06 1.645-.072 4.848-.079 3.203-.007 3.583.005 4.85.061 1.168.05 1.804.244 2.227.408.56.216.96.475 1.382.895.422.42.681.817.9 1.378.165.422.362 1.056.417 2.227.06 1.265.074 1.645.08 4.848.005 3.203-.006 3.583-.061 4.848-.051 1.17-.245 1.805-.408 2.229-.216.56-.477.96-.896 1.381-.419.421-.818.681-1.378.9-.422.165-1.058.362-2.226.418-1.265.059-1.645.072-4.849.079-3.204.007-3.582-.006-4.848-.061M16.953 5.586A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.442M5.839 12.012a6.161 6.161 0 1 0 12.322-.024 6.162 6.162 0 0 0-12.322.024M8 12.008A4 4 0 1 1 12.008 16 4 4 0 0 1 8 12.008',
  youtube: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
  x: 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z',
  tiktok: 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z',
  linkedin: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
};

/**
 * The social networks' marks, for a link to the business's own page on each: one colour, the text's, so a mark sits
 * on any footer. Keyed as `business.social` is. Each mark is its owner's.
 */
export const SocialIcon = {
  facebook: mark(SOCIAL_PATHS.facebook),
  instagram: mark(SOCIAL_PATHS.instagram),
  youtube: mark(SOCIAL_PATHS.youtube),
  x: mark(SOCIAL_PATHS.x),
  tiktok: mark(SOCIAL_PATHS.tiktok),
  linkedin: mark(SOCIAL_PATHS.linkedin),
};

/** A mark of the sprite (/icons.svg), by its id there: Glyph draws it. */
export type GlyphName = keyof typeof Icon | keyof typeof SocialIcon;

const attr = (v: unknown) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** A lucide icon's shapes, as lucide-react hands them to its own <svg>. */
function shapes(icon: LucideIcon): [string, Record<string, unknown>][] {
  const drawn = (icon as unknown as { render?: (props: object, ref: null) => { props?: { icon?: { node?: [string, Record<string, unknown>][] } } } }).render?.({}, null);
  const node = drawn?.props?.icon?.node;
  if (!node) throw new Error(`icons.svg: no shapes for ${icon.displayName}: lucide-react no longer holds them where this reads them`);
  return node;
}

/**
 * Every mark Glyph draws, as one SVG of <symbol>s (served as /icons.svg, app/icons.svg/route.ts): each lucide icon
 * stroked as lucide-react strokes it (its width from the <svg> that uses it), each network's mark filled.
 */
export function iconSprite(): string {
  const lucide: Record<string, LucideIcon> = Icon;
  const symbols = Object.entries(lucide).map(([id, icon]) => {
    const body = shapes(icon)
      .map(([tag, attrs]) => `<${tag}${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => ` ${k}="${attr(v)}"`).join('')}/>`)
      .join('');
    return `<symbol id="${id}" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${body}</g></symbol>`;
  });
  for (const [id, d] of Object.entries(SOCIAL_PATHS)) symbols.push(`<symbol id="${id}" viewBox="0 0 24 24"><path fill="currentColor" d="${d}"/></symbol>`);
  return `<svg xmlns="http://www.w3.org/2000/svg">${symbols.join('')}</svg>\n`;
}
