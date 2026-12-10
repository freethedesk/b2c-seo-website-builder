import { site } from '@/content/data';
import { llmsFor } from '@/lib/live';

export const dynamic = 'force-static';

export function GET() {
  return new Response(llmsFor(site), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
