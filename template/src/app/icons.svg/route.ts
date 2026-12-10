import { iconSprite } from '@/components/site/icons';

export const dynamic = 'force-static';

export function GET() {
  return new Response(iconSprite(), { headers: { 'Content-Type': 'image/svg+xml' } });
}
