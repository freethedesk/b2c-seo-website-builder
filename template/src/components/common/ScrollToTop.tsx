'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/** `scroll-behavior` is forced to `auto` so a global `smooth` doesn't animate it. A full page load is the browser's. */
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
