'use client';

import { useEffect } from 'react';

import { useDetailsDismiss } from '@/hooks/useDisclosure';

/** Also holds the page still while the menu covers it. The panel's only client code, so the nav stays server markup. */
export function NavPanelDismiss() {
  const anchor = useDetailsDismiss();

  useEffect(() => {
    const panel = anchor.current?.closest('details');
    if (!panel) return;

    const root = document.documentElement;
    const lockScroll = () => {
      root.style.overflow = panel.open ? 'hidden' : '';
    };

    panel.addEventListener('toggle', lockScroll);
    return () => {
      panel.removeEventListener('toggle', lockScroll);
      root.style.overflow = '';
    };
  }, [anchor]);

  return <span ref={anchor} hidden />;
}
