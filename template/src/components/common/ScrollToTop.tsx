'use client';

/* Component library, shared base. Not edited per site (docs/components.md). */
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

/** Resets scroll on client-side navigation, unless the URL has a hash. `scroll-behavior` is forced to `auto` so a global `smooth` does not animate it. */
export function ScrollToTop() {
  const pathname = usePathname();

  useEffect(() => {
    if (window.location.hash) return;
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    document.documentElement.style.scrollBehavior = '';
  }, [pathname]);

  return null;
}

export default ScrollToTop;
