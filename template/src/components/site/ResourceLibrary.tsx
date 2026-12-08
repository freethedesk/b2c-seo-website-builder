'use client';

import { useMemo, useState } from 'react';

import { focusFieldClassName } from '@/lib/controlState';

export interface ResourceGroup {
  group: string;
  items: { label: string; href: string }[];
}

/** The business's own downloadable guides, grouped, with a search box that filters as you type. */
export function ResourceLibrary({ groups }: { groups: ResourceGroup[] }) {
  const [query, setQuery] = useState('');
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const term = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      groups
        .map((g) => ({ ...g, items: g.items.filter((i) => !term || `${g.group} ${i.label}`.toLowerCase().includes(term)) }))
        .filter((g) => g.items.length > 0),
    [groups, term],
  );

  return (
    <div>
      <label htmlFor="resource-search" className="sr-only">
        Search the guides
      </label>
      <input
        id="resource-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={`Search ${total} guides, e.g. "knee" or "headache"`}
        autoComplete="off"
        className={`mb-l w-full rounded-pill border border-border-strong bg-surface-page px-l py-s text-body text-text-primary ${focusFieldClassName}`}
      />
      <div className="columns-1 gap-l sm:columns-2 lg:columns-3">
        {shown.map((g) => (
          <div key={g.group} className="mb-l break-inside-avoid rounded-md border border-border-default bg-surface-page p-m">
            <h3 className="mt-0 mb-xs text-label font-heavy tracking-label uppercase text-text-action">{g.group}</h3>
            <ul className="m-0 list-none p-0">
              {g.items.map((item) => (
                <li key={item.href} className="border-b border-dashed border-border-default last:border-0">
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener"
                    className="flex min-h-[var(--tap-min)] items-center gap-xs text-body text-text-primary hover:text-text-action"
                  >
                    <span className="rounded-xs border border-border-danger px-2xs text-caption font-heavy text-text-danger">PDF</span>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {shown.length === 0 && <p className="text-body text-text-muted">No guides match that search. Try a body area, like &ldquo;shoulder&rdquo;.</p>}
    </div>
  );
}
