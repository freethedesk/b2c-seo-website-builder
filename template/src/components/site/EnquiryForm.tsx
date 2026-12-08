'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';

import { BUTTON } from '@/components/site/buttons';
import { Icon } from '@/components/site/icons';
import type { EnquiryField, EnquiryFormSettings } from '@/lib/business';
import { focusFieldClassName } from '@/lib/controlState';
import { sendEvent } from '@/lib/measure';
import { siteHref } from '@/lib/paths';
import { cn } from '@/lib/utils';

/**
 * The live site's enquiry form, rebuilt field for field, that sends nothing. Until it goes live the site is a preview: a submit is checked
 * by the browser's own validation, then the form gives way to a note saying nothing was sent and where it would have
 * gone, with the phone number to call instead. There is no action, no fetch, no request of any kind; the button is
 * disabled until the page is hydrated, so a submit before then cannot fall back to the browser's GET.
 */

const FIELD = `block min-h-[var(--tap-min)] w-full rounded-md border border-border-strong bg-surface-page px-m py-s text-body text-text-primary ${focusFieldClassName}`;

const noop = () => () => {};

/**
 * A label or hint with its Markdown links (`[terms](/terms/)`) drawn as links; a link to another site opens a new tab.
 * Underlined in the text colour, not the action colour: the form's card sits on a dark band, which sets that one for
 * a dark ground.
 */
function withLinks(text: string) {
  const parts = text.split(/\[([^\]]+)\]\(([^)\s]+)\)/g);
  if (parts.length === 1) return text;
  return parts.map((part, at) => {
    if (at % 3 === 0) return part;
    if (at % 3 === 2) return null;
    const to = parts[at + 1];
    const outside = /^https?:/.test(to);
    return (
      <a key={at} href={outside ? to : siteHref('', to)} {...(outside ? { target: '_blank', rel: 'nofollow noopener' } : {})} className="font-strong text-text-primary underline underline-offset-2">
        {part}
      </a>
    );
  });
}

export function EnquiryForm({
  form,
  businessName,
  phone,
  phoneHref,
  defaultValues = {},
}: {
  form: EnquiryFormSettings;
  businessName: string;
  phone: string;
  phoneHref: string;
  /** Answers the form starts with, by field name (a select's must be one of its options); absent: all blank. */
  defaultValues?: Record<string, string>;
}) {
  const id = useId();
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const [sent, setSent] = useState(false);
  const note = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sent) note.current?.focus();
  }, [sent]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    // The event carries nothing the visitor typed.
    sendEvent('generate_lead', { lead_source: 'enquiry form' });
    setSent(true);
  }

  if (sent) {
    return (
      <div ref={note} tabIndex={-1} role="status" className="grid gap-m outline-none">
        <p className="m-0 text-lead text-text-primary">
          {form.sentNote ?? (
            <>
              Thanks. This form can&rsquo;t send messages yet, so {businessName} has not received it. Call or email
              instead.
            </>
          )}
        </p>
        <div>
          <a href={phoneHref} className={BUTTON.primary}>
            <Icon.phone className="size-4" aria-hidden="true" />
            Call {phone}
          </a>
        </div>
      </div>
    );
  }

  const anyRequired = form.fields.some((f) => f.required);
  return (
    <form onSubmit={submit} className="grid gap-m sm:grid-cols-2">
      {anyRequired && (
        <p className="m-0 text-body-sm text-text-muted sm:col-span-2">
          <span aria-hidden="true">* </span>Required
        </p>
      )}
      {form.fields.map((field) => (
        <Field key={field.name} field={field} id={`${id}-${field.name}`} defaultValue={defaultValues[field.name]} />
      ))}
      <div className="sm:col-span-2">
        <button type="submit" disabled={!hydrated} className={cn(BUTTON.primary, 'cursor-pointer disabled:cursor-wait disabled:opacity-55')}>
          {form.submitLabel}
        </button>
      </div>
    </form>
  );
}

function Mark({ required }: { required?: boolean }) {
  return required ? <span aria-hidden="true" className="text-text-danger"> *</span> : null;
}

function Field({ field, id, defaultValue }: { field: EnquiryField; id: string; defaultValue?: string }) {
  if (field.type === 'radio' || field.type === 'checkboxes') return <ChoiceGroup field={field} id={id} />;
  if (field.type === 'checkbox') {
    return (
      <label htmlFor={id} className="flex min-h-[var(--tap-min)] cursor-pointer items-start gap-s text-body-sm text-text-secondary sm:col-span-2">
        <input
          id={id}
          name={field.name}
          type="checkbox"
          required={field.required}
          aria-describedby={field.hint ? `${id}-hint` : undefined}
          className="mt-3xs size-5 shrink-0 cursor-pointer accent-action-primary"
        />
        <span>
          {withLinks(field.label)}
          <Mark required={field.required} />
          {field.hint && (
            <span id={`${id}-hint`} className="mt-3xs block text-text-muted">
              {withLinks(field.hint)}
            </span>
          )}
        </span>
      </label>
    );
  }
  const common = {
    id,
    name: field.name,
    required: field.required,
    autoComplete: field.autoComplete,
    placeholder: field.placeholder,
    'aria-describedby': field.hint ? `${id}-hint` : undefined,
  };
  return (
    <div className={cn('grid content-start gap-2xs', !field.half && 'sm:col-span-2')}>
      <label htmlFor={id} className="text-body-sm font-strong text-text-primary">
        {field.label}
        <Mark required={field.required} />
      </label>
      {field.type === 'textarea' ? (
        <textarea {...common} defaultValue={defaultValue} rows={5} className={cn(FIELD, 'resize-y')} />
      ) : field.type === 'select' ? (
        // A blank first choice, so nothing is picked for the visitor and a required select can be left unanswered.
        <select {...common} defaultValue={defaultValue && field.options?.includes(defaultValue) ? defaultValue : ''} className={cn(FIELD, 'cursor-pointer')}>
          <option value="">Choose one</option>
          {(field.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : field.type === 'file' ? (
        // A native file picker (plans, photos); nothing is read or uploaded. No defaultValue: a file input takes none.
        <input
          {...common}
          type="file"
          accept={field.accept}
          multiple={(field.max ?? 1) > 1}
          onChange={(event) => {
            const input = event.currentTarget;
            const most = field.max ?? 1;
            input.setCustomValidity(most > 1 && (input.files?.length ?? 0) > most ? `Choose up to ${most} files.` : '');
          }}
          className={cn(FIELD, 'cursor-pointer file:mr-s file:cursor-pointer file:rounded-sm file:border-0 file:bg-surface-muted file:px-s file:py-2xs file:text-body-sm file:font-strong file:text-text-primary')}
        />
      ) : (
        <input {...common} defaultValue={defaultValue} type={field.type === 'datetime' ? 'datetime-local' : field.type} className={FIELD} />
      )}
      {field.hint && (
        <p id={`${id}-hint`} className="m-0 text-body-sm text-text-muted">
          {withLinks(field.hint)}
        </p>
      )}
    </div>
  );
}

/**
 * A radio group (one choice) or a checkbox group (any number; `required` means at least one), as a fieldset whose
 * legend is the field's label. A required checkbox group marks its first box invalid while none is ticked, so the
 * browser's own check stops the submit there, as it does for any required field.
 */
function ChoiceGroup({ field, id }: { field: EnquiryField; id: string }) {
  const multiple = field.type === 'checkboxes';
  const [ticked, setTicked] = useState(0);
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (multiple) first.current?.setCustomValidity(field.required && ticked === 0 ? 'Choose at least one.' : '');
  }, [multiple, field.required, ticked]);

  return (
    <fieldset className={cn('m-0 grid content-start gap-2xs border-0 p-0', !field.half && 'sm:col-span-2')}>
      <legend className="mb-2xs p-0 text-body-sm font-strong text-text-primary">
        {field.label}
        <Mark required={field.required} />
      </legend>
      <div className="flex flex-wrap gap-x-l gap-y-2xs">
        {(field.options ?? []).map((option, i) => (
          <label
            key={option}
            htmlFor={`${id}-${i}`}
            className="flex min-h-[var(--tap-min)] cursor-pointer items-center gap-s text-body text-text-secondary"
          >
            <input
              ref={i === 0 ? first : undefined}
              id={`${id}-${i}`}
              name={field.name}
              value={option}
              type={multiple ? 'checkbox' : 'radio'}
              required={!multiple && field.required}
              onChange={multiple ? (e) => setTicked((n) => n + (e.currentTarget.checked ? 1 : -1)) : undefined}
              className="size-5 shrink-0 cursor-pointer accent-action-primary"
            />
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
