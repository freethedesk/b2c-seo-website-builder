import { siteHref } from '@/lib/paths';
import { cn } from '@/lib/utils';

/** Every form that asks for a visitor's details has one; `check:links` fails one without it. */
export function PrivacyLine({ href, className }: { href: string; className?: string }) {
  return (
    <p className={cn('m-0 text-body-sm text-text-muted', className)}>
      Read our{' '}
      <a href={siteHref('', href)} className="font-strong text-text-primary underline underline-offset-2">
        privacy policy
      </a>
      .
    </p>
  );
}

export function linksPage(text: string, path: string): boolean {
  const bare = path.replace(/\/+$/, '');
  return [...text.matchAll(/\]\(([^)\s]+)\)/g)].some(([, to]) => to.split('#')[0].replace(/\/+$/, '') === bare);
}
