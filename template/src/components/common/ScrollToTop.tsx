'use client';

/* Component library, shared base. Not edited per site (docs/components.md). */
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/** Resets scroll on client-side navigation, unless the URL has a hash. `scroll-behavior` is forced to `auto` so a global `smooth` does not animate it. A page's own load is left to the browser (links are plain `<a>`, common/Link.tsx): it opens at the top or the hash, and Back or a reload returns to where the visitor was. */
export function ScrollToTop() {
  const pathname = usePathname();
  const shown = useRef(pathname);

  useEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    if (window.location.hash) return;
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    document.documentElement.style.scrollBehavior = '';
  }, [pathname]);

  return null;
}

export default ScrollToTop;
