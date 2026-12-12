import Link from '@/components/common/Link';
import type { ReactNode } from 'react';

import Eyebrow from '@/components/common/eyebrow';
import { outside } from '@/lib/outside';
import { cn } from '@/lib/utils';

export interface FooterLink {
  href: string;
  label: ReactNode;
  /** Renders an `<a>` rather than a `<Link>`. Use for mailto:, tel: and offsite. */
  external?: boolean;
}

export interface FooterColumn {
  label: string;
  links?: FooterLink[];
  children?: ReactNode;
}

interface SiteFooterProps {
  brand: ReactNode;
  /** A closed pair, not an index, so the brand can't land mid-row. */
  brandPosition?: 'start' | 'end';
  columns: FooterColumn[];
  lead?: ReactNode;
  legal: ReactNode;
  /** A row across the footer's whole width, under the columns and over the last line: the business's badges. */
  band?: ReactNode;
  /** Painted behind the content (`z-1`) inside the footer's stacking context; position it yourself. */
  backdrop?: ReactNode;
}

/** Column tracks by count, written out because Tailwind only sees literal class names. */
const COLUMN_GRID: Record<number, string> = {
  1: 'lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]',
  2: 'lg:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))]',
  3: 'lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]',
  4: 'lg:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))]',
  5: 'lg:grid-cols-[minmax(0,1.4fr)_repeat(5,minmax(0,1fr))]',
};

const COLUMN_GRID_BRAND_END: Record<number, string> = {
  1: 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]',
  2: 'lg:grid-cols-[repeat(2,minmax(0,1fr))_minmax(0,1.4fr)]',
  3: 'lg:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.4fr)]',
  4: 'lg:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.4fr)]',
  5: 'lg:grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,1.4fr)]',
};

/** Its classes are one name, `footer-row` (styles/layout.css), as every footer link repeats them. */
function FooterRow({ href, label, external }: FooterLink) {
  const className = 'footer-row';
  if (external) {
    return (
      <a className={className} href={href} {...outside(href)}>
        {label}
      </a>
    );
  }
  return (
    <Link className={className} href={href} {...outside(href)}>
      {label}
    </Link>
  );
}

export function SiteFooter({
  brand,
  brandPosition = 'start',
  columns,
  lead,
  legal,
  band,
  backdrop,
}: SiteFooterProps) {
  const grid = brandPosition === 'end' ? COLUMN_GRID_BRAND_END : COLUMN_GRID;
  const brandBlock = <div className="sm:col-span-full lg:col-auto">{brand}</div>;
  const linkBlocks = columns.map((column) => (
    <div key={column.label} className="flex flex-col gap-0 text-body-sm lg:gap-s">
      <div className="mb-xs">
        <Eyebrow size="sm" tone="muted">
          {column.label}
        </Eyebrow>
      </div>
      {column.links?.map((link) => (
        <FooterRow key={link.href} {...link} />
      ))}
      {column.children}
    </div>
  ));

  return (
    <footer className="relative overflow-hidden bg-surface-page pt-section pb-l text-text-primary">
      {backdrop}
      {lead && <div className="site-shell relative z-1 mb-2xl border-b border-border-default pb-2xl">{lead}</div>}
      <div
        className={cn(
          'site-shell relative z-1 grid grid-cols-[minmax(0,1fr)] gap-2xl sm:grid-cols-2',
          grid[columns.length] ?? grid[4],
        )}
      >
        {brandPosition === 'end' ? (
          <>
            {linkBlocks}
            {brandBlock}
          </>
        ) : (
          <>
            {brandBlock}
            {linkBlocks}
          </>
        )}
      </div>
      {band && <div className="site-shell relative z-1 mt-2xl border-t border-border-default pt-xl">{band}</div>}
      <div className={cn('site-shell relative z-1 flex flex-col items-start justify-between gap-xs border-t border-border-default pt-ml text-label text-text-muted lg:flex-row lg:items-center lg:gap-0', band ? 'mt-xl' : 'mt-3xl')}>
        {legal}
      </div>
    </footer>
  );
}
