'use client';

import { useCallback, useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react';

import { StatusBanner } from '@/components/common/status-banner';
import { summaryItems, type FieldErrors, type SummaryItem } from '@/lib/formErrors';
import { cn } from '@/lib/utils';

/**
 * Every problem with a submit, in one box at the top of the form. The fields keep their own messages; this is the
 * index to them, each line a link that moves to its field, so nobody hunts down a long form for the one that stopped
 * them. Focus moves to the box each time a new list arrives (a screen reader reads it, and the page scrolls to it,
 * clear of the sticky header). Set `errors` once per submit, never as the visitor types.
 */
export function FormErrorSummary({
  errors,
  heading = 'Please fix the following before sending',
  action,
  className,
}: {
  errors: SummaryItem[];
  heading?: string;
  /** A way round the problem, under the list, such as the phone number. */
  action?: ReactNode;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const title = useId();

  useEffect(() => {
    if (errors.length) box.current?.focus();
  }, [errors]);

  if (!errors.length) return null;
  return (
    <StatusBanner ref={box} tone="danger" role="alert" tabIndex={-1} aria-labelledby={title} className={cn('outline-none', className)}>
      <p id={title} className="m-0 font-strong">
        {heading}
      </p>
      <ul className="mt-2xs mb-0 list-disc space-y-3xs pl-l">
        {errors.map(({ message, target }) => (
          <li key={`${target ?? ''}${message}`}>
            {target ? (
              <a href={`#${target}`} onClick={(event) => moveTo(event, target)} className="font-strong text-text-danger underline underline-offset-2">
                {message}
              </a>
            ) : (
              message
            )}
          </li>
        ))}
      </ul>
      {action && <div className="mt-2xs">{action}</div>}
    </StatusBanner>
  );
}

/** To the field, with its label in view: the browser's own jump would put the box under the sticky header. */
function moveTo(event: MouseEvent<HTMLAnchorElement>, target: string) {
  const control = document.getElementById(target);
  if (!control) return;
  event.preventDefault();
  (control.closest('[data-field]') ?? control).scrollIntoView({ block: 'center' });
  control.focus({ preventScroll: true });
}

/**
 * A form's problems, for `FormErrorSummary` and each field's own message. `report` once per submit; `clearField` as a
 * field is changed takes its own message away, while the summary keeps the last attempt's list.
 */
export function useErrorSummary(order: { name: string; target: string }[]) {
  const [fields, setFields] = useState<FieldErrors>({});
  const [items, setItems] = useState<SummaryItem[]>([]);

  const report = useCallback(
    (errors: FieldErrors, form?: string) => {
      setFields(errors);
      setItems([...(form ? [{ message: form }] : []), ...summaryItems(errors, order)]);
    },
    [order],
  );
  const clear = useCallback(() => (setFields({}), setItems([])), []);
  const clearField = useCallback((name: string) => setFields((now) => (now[name] ? Object.fromEntries(Object.entries(now).filter(([key]) => key !== name)) : now)), []);

  return { fields, items, report, clear, clearField };
}
