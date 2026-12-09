'use client';

import { useEffect } from 'react';

import { useDetailsDismiss } from '@/hooks/useDisclosure';

/**
 * Closes a `<details>` drop-down (CallMenu) on an outside tap, a chosen link and Escape, as the menus do. Escape from
 * inside it hands focus back to its summary, and tabbing out of it closes it. The only client code in the drop-down:
 * the list itself is server markup, and opens without JavaScript.
 */
export function DropdownDismiss() {
  const anchor = useDetailsDismiss();

  useEffect(() => {
    const panel = anchor.current?.closest('details');
    if (!panel) return;
    const summary = panel.querySelector('summary');
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !panel.open) return;
      panel.open = false;
      summary?.focus();
    };
    // Only a move to somewhere else on the page: a tap on a phone moves focus nowhere (`relatedTarget` is null), and
    // closing then would take the number away before its tap lands.
    const onFocusOut = (event: FocusEvent) => {
      const to = event.relatedTarget as Node | null;
      if (panel.open && to && !panel.contains(to)) panel.open = false;
    };
    panel.addEventListener('keydown', onKey);
    panel.addEventListener('focusout', onFocusOut);
    return () => {
      panel.removeEventListener('keydown', onKey);
      panel.removeEventListener('focusout', onFocusOut);
    };
  }, [anchor]);

  return <span ref={anchor} hidden />;
}
