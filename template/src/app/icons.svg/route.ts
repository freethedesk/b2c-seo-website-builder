import { iconSprite } from '@/components/site/icons';

/** Every mark Glyph draws (components/site/Glyph.tsx), written once at build time as /icons.svg. */
export const dynamic = 'force-static';

export function GET() {
  return new Response(iconSprite(), { headers: { 'Content-Type': 'image/svg+xml' } });
}
